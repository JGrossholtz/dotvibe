import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Bot, CornerUpLeft, MessageSquare, RefreshCw, Send, User } from 'lucide-react';
import type { Decision } from '../../packages/core/inbox.js';
import type { Message, Thread } from '../../packages/core/thread.js';
import { text, format, locale } from './language.js';
import { request, subscribe } from './api.js';
import { label } from './shared.js';
import { Attach, FileLink, useInventory } from './attachments.js';
import { SessionPanel } from './sessions.js';
import { SpecReview } from './specification.js';
import { EpicOutline } from './epic-plan.js';
import { StageDivider } from './ticket-panes.js';
import { AskAdvisor } from './advice.js';
import { DiscussionStart, type SpecAccess } from './discussion-start.js';
import type { Turn } from '../../packages/core/turns.js';
import './discussion.css';

const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'long' });

export function Discussion({ id, revision, decision, trial, spec, advisor, version, children }: {
  advisor?: { visit: string; allowed: boolean };
  id: string; revision: string; decision?: Decision; trial: boolean; spec?: SpecAccess; version?: string | null;
  children: (parts: { discussion: ReactNode; answers: Message[]; files: ReactNode }) => ReactNode;
}) {
  const route = 'tickets/' + id + '/messages';
  const [thread, setThread] = useState<Thread>();
  const [turns, setTurns] = useState<Turn[]>([]);
  const turnRead = useRef(0);
  const [draft, setDraft] = useState('');
  const [original, setOriginal] = useState<Message>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [reply, setReply] = useState({ id: '', text: '' });
  const [answerError, setAnswerError] = useState('');
  const [sending, setSending] = useState(false);
  const answerKey = useRef({ fingerprint: '', id: '' });
  const cursor = useRef(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const attempt = useRef({ fingerprint: '', id: '' });
  const reader = useRef(0);
  const messages = thread?.messages ?? [];
  const inventory = useInventory(id, messages);
  const question = thread?.pending_question;
  const source = question && messages.find(m => m.id === question.id);
  const current = turns.find(t => t.discussion && t.discussion.visit === thread?.visit_id &&
    t.discussion.context === thread?.context_id &&
    (question ? t.discussion.response === question.id || (t.status === 'completed' && t.discussion.open_question === question.id)
      : thread?.status === 'working' && t.status === 'running'));
  const awaitingAccess = source?.author === 'agent:codex' && !current;
  const [wrongTarget, setWrongTarget] = useState(false);
  const opened = useRef(false);
  const stale = !!reply.text && reply.id !== question?.id;

  async function refresh() {
    const current = ++reader.current;
    try {
      const result = await request<Thread>(route);
      if (reader.current === current) {
        cursor.current = result.messages.at(-1)?.sequence ?? 0;
        setThread(result);
        setError('');
      }
    } catch (e) {
      if (reader.current === current) setError((e as Error).message);
    }
  }
  useEffect(() => subscribe(() => 'tickets/' + id + '/events?after=' + cursor.current, update => {
    if (update.type === 'ownership') return;
    if (update.type === 'turn') {
      turnRead.current++;
      setTurns(items => [update.turn, ...items.filter(item => item.run_id !== update.turn.run_id)]);
      return;
    }
    reader.current++;
    if (update.type === 'snapshot') {
      const current = ++turnRead.current;
      void request<Turn[]>('tickets/' + id + '/turns').then(records => {
        if (turnRead.current === current) setTurns(records);
      }, e => setNotice(e.message));
      if (!opened.current && decision?.kind === 'question') {
        setWrongTarget(update.thread.pending_question?.id !== decision.message
          || update.thread.visit_id !== decision.visit || update.thread.revision !== decision.revision);
      }
      opened.current = true;
      cursor.current = update.thread.messages.at(-1)?.sequence ?? 0;
      setThread(update.thread);
    } else if (update.type === 'message') {
      const m = update.message;
      if (m.sequence <= cursor.current) return;
      if (m.sequence !== cursor.current + 1) { void refresh(); return; }
      cursor.current = m.sequence;
      setThread(previous => {
        if (!previous) return previous;
        return { ...update.state, messages: previous.messages.some(item => item.id === m.id)
          ? previous.messages : [...previous.messages, m] };
      });
    }
  }, setNotice), [id]);
  useEffect(() => { if (thread && revision !== thread.revision) void refresh(); }, [revision]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages.length, turns[0]?.finished_at]);

  useEffect(() => {
    const timeline = log.current!;
    let atEnd = true;
    const scrolled = () => { atEnd = timeline.scrollHeight - timeline.scrollTop - timeline.clientHeight < 2; };
    const observer = new ResizeObserver(() => {
      if (atEnd) timeline.scrollTop = timeline.scrollHeight;
    });
    observer.observe(timeline);
    timeline.addEventListener('scroll', scrolled);
    return () => {
      observer.disconnect();
      timeline.removeEventListener('scroll', scrolled);
    };
  }, []);

  function correct(message?: Message) {
    setOriginal(message);
    setDraft(message?.text ?? '');
    input.current?.focus();
  }

  async function post(event: FormEvent, finding = false) {
    event.preventDefault();
    if (!thread || busy || !draft.trim()) return;
    const body = finding ? { text: draft, finding: true } : { text: draft, corrects: original?.id };
    const fingerprint = JSON.stringify(body);
    if (attempt.current.fingerprint !== fingerprint) attempt.current = { fingerprint, id: crypto.randomUUID() };
    setBusy(true);
    setError('');
    try {
      const revision = (!original && thread.comment_revision) || thread.revision;
      const saved = await request<Message>(route, { body, revision, id: attempt.current.id });
      attempt.current.fingerprint = '';
      setThread(previous => {
        if (!previous || previous.messages.some(m => m.id === saved.id)) return previous;
        return { ...previous, messages: [...previous.messages, saved] };
      });
      correct();
      if (saved.sequence > cursor.current + 1) await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally { setBusy(false); }
  }

  async function answer(event: FormEvent) {
    event.preventDefault();
    if (!thread || !question || !reply.text.trim() || sending || stale) return;
    const body = {
      kind: 'answer', reply_to: question.id, text: reply.text, question_revision: question.question_revision,
      visit_id: question.visit_id, context_id: question.context_id
    };
    const fingerprint = JSON.stringify(body);
    if (answerKey.current.fingerprint !== fingerprint) answerKey.current = { fingerprint, id: crypto.randomUUID() };
    setSending(true);
    setAnswerError('');
    try {
      await request<Message>(route, { body, revision: thread.revision, id: answerKey.current.id });
      setReply({ id: '', text: '' });
      await refresh();
    } catch (e) {
      setAnswerError((e as Error).message);
    } finally { setSending(false); }
  }

  const draftReview = turns.find(t => t.discussion?.checkpoint && t.discussion.visit === thread?.visit_id)?.discussion;
  const replaced = new Set(messages.map(m => m.corrects));
  const conversation = <section className="discussion">
    <h3><MessageSquare size={17}/>{text['discussion.title']}<span className="count">{format('count.messages', { count: messages.length })}</span>
      <Attach ticket={id} thread={thread} refresh={refresh}/>
      <button className="icon" aria-label={text['discussion.refresh']} onClick={refresh}><RefreshCw size={15}/></button>
    </h3>
    {notice && <p role="alert">{notice}</p>}
    <div role="log" aria-label={text['discussion.title']} ref={log}>
      {thread && !messages.length && <p className="hint">{text['discussion.none']}</p>}
      {messages.map(m => {
        const facts = m.kind === 'handoff' && m.checkpoint;
        if (facts && turns.some(t => t.run_id === m.run_id && t.discussion?.checkpoint?.id === m.id)) {
          return <details className="handoff" id={m.id} key={m.id} data-sequence={m.sequence}
            onToggle={event => {
              const section = event.currentTarget;
              if (section.open) section.scrollIntoView({ block: 'nearest' });
            }}>
            <summary><strong>{text['discussion.handoff']}</strong> · <code title={facts.candidate_revision}>
              {facts.candidate_revision.slice(0, 10)}</code> · {label('handoff', facts.workspace_state)}
            </summary>
            <p>{m.text}</p>
            <div>{text['handoff.base']} <code title={facts.base_revision}>{facts.base_revision.slice(0, 10)}</code>
              {' · '}{format('handoff.decisions', { count: facts.accepted_decisions.length })}</div>
            {facts.changed_files.length > 0 && <ul>{facts.changed_files.map(path => <li key={path}>{path}</li>)}</ul>}
            {facts.results.map(r => <div key={r.run}>{r.test} · {r.verdict}
              {!r.current && <> · {text['cli.staleCheck']}</>}</div>)}
            <small>{m.author} · #{m.sequence} · {date.format(new Date(m.at))}</small>
          </details>;
        }
        const human = m.author === 'local:owner';
        const agent = m.author.startsWith('agent:');
        const epic = m.kind === 'proposal' ? turns.find(t => t.discussion?.response === m.id)?.epic : undefined;
        const moved = m.transition?.outcome === 'applied' ? m.transition.to : undefined;
        return <Fragment key={m.id}><article id={m.id} data-sequence={m.sequence} className={m.kind === 'decision' ? 'approved-decision' : undefined}>
          <div className={'byline' + (agent ? ' agent' : '')}>
            {agent ? <Bot size={16}/> : <User size={16}/>}
            <strong>{m.author}</strong>
            <time dateTime={m.at} title={m.at}>{date.format(new Date(m.at))}</time>
          </div>
          <div className="message">
            {m.kind !== 'message' && <strong>{m.kind === 'proposal' && draftReview && draftReview.response !== m.id
              ? text['spec.superseded'] : label('discussion', m.kind)}</strong>}
            {m.reply_to && <a href={'#' + m.reply_to}><CornerUpLeft size={12}/>{text['discussion.original']}</a>}
            {typeof m.finding?.candidate === 'string' && <div className="finding-summary">
              <strong>{text['finding.observed']}</strong>
              <code title={m.finding.candidate}>{m.finding.candidate.slice(0, 10)}</code>
              {' · '}{text[m.finding.workspace_state === 'clean' ? 'handoff.clean' : 'handoff.dirty']}
            </div>}
            {m.kind === 'attachment' ? <FileLink message={m} inventory={inventory}/> :
              <p>{m.kind === 'proposal' && m.text.startsWith('EPIC PLAN\n') ? epic?.summary ?? text['epic.review'] : m.text}</p>}
            {epic && <EpicOutline>{epic.children}</EpicOutline>}
            {m.kind === 'decision' && draftReview && <a href="#specification-review">{text['spec.check']}</a>}
          </div>
          <div className="message-info">
            <span>#{m.sequence} · {label('stage', m.stage)}</span>
            {replaced.has(m.id) && <span>{text['discussion.corrected']}</span>}
            {human && ['message', 'answer', 'correction'].includes(m.kind) && !replaced.has(m.id) &&
              <button disabled={busy || !!draft} onClick={() => correct(m)}>{text['discussion.correct']}</button>}
          </div>
        </article>{moved && moved !== m.stage && <StageDivider stage={moved}/>}</Fragment>;
      })}
      {turns.filter(t => t.advice && t.advice.visit === thread?.visit_id && t.finished_at).reverse().map(t =>
        <article key={t.run_id}>
          <div className="byline agent"><Bot size={16}/><strong>{text['agent.adviceOnly']} · {t.profile}</strong>
            <code>{t.advice!.candidate.slice(0, 10)}</code><time>{date.format(new Date(t.finished_at!))}</time>
          </div>
          <div className="message"><p>{t.output?.text ?? (t.reason ? label('error', t.reason) : label('turn', t.status))}</p></div>
        </article>)}
    </div>
    {current?.discussion && <div className="provider-access" role="note" aria-label={text['discussion.access']}>
      <strong>{current.provider} · {current.model}</strong>
      <p>{text[current.discussion.authorization === 'visit' ? 'discussion.disclosure' : 'discussion.legacy']}</p>
    </div>}
    {awaitingAccess && <p className="hint">{text['discussion.checking']}</p>}
    {stale && !sending && <div role="alert">
      {text['error.staleAnswer']}<p>{reply.text}</p>
      <button onClick={() => setReply({ id: '', text: '' })}>{text['discussion.discard']}</button>
    </div>}
    {wrongTarget && <p role="alert">{text['inbox.changed']}</p>}
    {question && !stale && !wrongTarget && <form className="question" onSubmit={answer} data-question-id={question.id}>
      <strong>{text['discussion.waiting']}</strong>
      <p>{question.text}</p>
      <span className="hint">{text['discussion.recipient']} {question.recipient}</span>
      {question.suggestions.length > 0 && <div className="suggestions">
        {question.suggestions.map((value, i) => <button className="subtle" type="button" key={i} disabled={sending}
          onClick={() => setReply({ id: question.id, text: value })}>{value}</button>)}
      </div>}
      <textarea rows={2} aria-label={text['discussion.reply']} placeholder={text['discussion.choose']} readOnly={sending}
        value={reply.text} onChange={event => setReply({ id: question.id, text: event.target.value })}/>
      <button className="primary" type="submit" disabled={awaitingAccess || sending || !reply.text.trim()}>
        <Send size={14}/>{text['discussion.sendAnswer']}
      </button>
    </form>}
    {answerError && <p role="alert">{answerError}</p>}
    {thread?.continuation_error ? <div role="alert">
      {thread.continuation_error === 'discussionReview' && spec?.allowed
        ? text['clarify.recheck'] : label('error', thread.continuation_error)}
      {thread.continuation_error === 'sessionConflict' && <p>{text['handoff.retry']}
        {' '}<code>ticket recover {id}</code></p>}
    </div> :
      thread && thread.queued.length > 0 && <p className="queued">{text['discussion.queued']}</p>}
    {spec && thread?.visit_id === spec.visit && <DiscussionStart key={spec.visit} id={id} access={spec} thread={thread} turns={turns}/>}
    {advisor && !original && <AskAdvisor key={advisor.visit} id={id} {...advisor} draft={draft}
      sent={() => setDraft(value => value === draft ? '' : value)}
      running={turns.some(t => t.advice?.visit === advisor.visit && !t.finished_at)}/>}
    <form className="composer" onSubmit={post}>
      {original && <div className="reply-bar">{text['discussion.correcting']} #{original.sequence}
        <button type="button" disabled={busy} onClick={() => correct()}>{text['board.cancel']}</button>
      </div>}
      <textarea rows={3} ref={input} aria-label={text['discussion.comment']} placeholder={text['discussion.placeholder']}
        value={draft} onChange={event => setDraft(event.target.value)} readOnly={busy}/>
      {error && <p role="alert">{draft && <strong>{text['discussion.unsent']} </strong>}{error}</p>}
      <div className="submit">
        {thread && <span className="hint">{thread.pending_exports ? text['discussion.export'] :
          messages.length ? text['discussion.local'] : ''}</span>}
        {trial && !original && <button className="subtle" type="button" disabled={!draft.trim() || !thread || busy || sending}
          onClick={event => post(event, true)}>{text['finding.record']}</button>}
        <button className="primary" type="submit" disabled={!draft.trim() || !thread || busy || sending}>
          <Send size={14}/>{busy ? text['board.saving'] : original ? text['discussion.save'] : text['discussion.send']}
        </button>
      </div>
    </form>
  </section>;
  const latest = turns[0];
  const attachments = messages.filter(message => message.kind === 'attachment');
  const files = !!attachments.length && <details className="ticket-files">
    <summary>{text['ticket.attachments']} <span className="count">{attachments.length}</span></summary>
    {attachments.map(message => <FileLink key={message.id} message={message} inventory={inventory}/>)}
  </details>;
  // Corrections point to the preceding message, which can itself be a correction.
  const answers = new Map<string, Message>();
  for (const m of messages) {
    if (m.stage !== 'spec' || m.author !== 'local:owner') continue;
    if (m.kind === 'answer' || (m.kind === 'correction' && m.corrects && answers.delete(m.corrects))) {
      answers.set(m.id, m);
    }
  }
  const discussion = <>{latest && <div className={spec && latest.discussion?.visit === spec.visit ? 'session-stack spec-session' : 'session-stack'}>
    {draftReview && thread && <SpecReview id={id} thread={thread} version={version} target={decision?.kind === 'review' ? decision.revision : undefined} run={latest.run_id + latest.status}/>}
    <SessionPanel turns={turns}/>
  </div>}{conversation}</>;
  return children({ discussion, answers: [...answers.values()], files });
}
