import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Bot, CornerUpLeft, MessageSquare, RefreshCw, Send, User } from 'lucide-react';
import type { Message, Thread } from '../../packages/core/thread.js';
import text from '../../locales/en-US.json';
import { request } from './api.js';
import { label } from './shared.js';
import './discussion.css';

export function Discussion({ id, revision }: { id: string; revision: string }) {
  const route = 'tickets/' + id + '/messages';
  const [thread, setThread] = useState<Thread>();
  const [draft, setDraft] = useState('');
  const [original, setOriginal] = useState<Message>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const attempt = useRef({ fingerprint: '', id: '' });
  const reader = useRef(0);
  const messages = thread?.messages ?? [];

  async function refresh() {
    const current = ++reader.current;
    try {
      const result = await request<Thread>(route);
      if (reader.current === current) {
        setThread(result);
        setError('');
      }
    } catch (e) {
      if (reader.current === current) setError((e as Error).message);
    }
  }
  useEffect(() => { void refresh(); }, [route, revision]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages.length]);

  function correct(message?: Message) {
    setOriginal(message);
    setDraft(message?.text ?? '');
    input.current?.focus();
  }

  async function post(event: FormEvent) {
    event.preventDefault();
    if (!thread || busy || !draft.trim()) return;
    const body = { text: draft, corrects: original?.id };
    const fingerprint = JSON.stringify([body, revision]);
    if (attempt.current.fingerprint !== fingerprint) attempt.current = { fingerprint, id: crypto.randomUUID() };
    setBusy(true);
    setError('');
    try {
      const saved = await request<Message>(route, { body, revision, id: attempt.current.id });
      attempt.current.fingerprint = '';
      setThread(previous => {
        if (!previous || previous.messages.some(m => m.id === saved.id)) return previous;
        return { ...previous, messages: [...previous.messages, saved] };
      });
      correct();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally { setBusy(false); }
  }

  const replaced = new Set(messages.map(m => m.corrects));
  return <section className="discussion">
    <h3><MessageSquare size={17}/>{text['discussion.title']}<span className="count">{messages.length}</span>
      <button className="icon" aria-label={text['discussion.refresh']} onClick={refresh}><RefreshCw size={15}/></button>
    </h3>
    <div role="log" aria-label={text['discussion.title']} ref={log}>
      {thread && !messages.length && <p className="hint">{text['discussion.none']}</p>}
      {messages.map(m => {
        const human = m.author === 'local:owner';
        const agent = m.author.startsWith('agent:');
        return <article id={m.id} key={m.id} data-sequence={m.sequence}>
          <div className={'byline' + (agent ? ' agent' : '')}>
            {agent ? <Bot size={16}/> : <User size={16}/>}
            <strong>{m.author}</strong>
            <time dateTime={m.at} title={m.at}>{new Date(m.at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</time>
          </div>
          <div className="message">
            {m.kind !== 'message' && <strong>{label('discussion', m.kind)}</strong>}
            {m.reply_to && <a href={'#' + m.reply_to}><CornerUpLeft size={12}/>{text['discussion.original']}</a>}
            <p>{m.text}</p>
          </div>
          <div className="message-info">
            <span>#{m.sequence} · {label('stage', m.stage)}</span>
            {human && ['message', 'correction'].includes(m.kind) && !replaced.has(m.id) &&
              <button disabled={busy || !!draft} onClick={() => correct(m)}>{text['discussion.correct']}</button>}
          </div>
        </article>;
      })}
    </div>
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
        <button className="primary" type="submit" disabled={!draft.trim() || !thread || busy}>
          <Send size={14}/>{busy ? text['board.saving'] : original ? text['discussion.save'] : text['discussion.send']}
        </button>
      </div>
    </form>
  </section>;
}
