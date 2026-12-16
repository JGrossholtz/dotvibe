import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bot, Play, RefreshCw } from 'lucide-react';
import type { Thread } from '../../packages/core/thread.js';
import type { localTurns, Turn } from '../../packages/core/turns.js';
import { request, RequestError } from './api.js';
import { format, text } from './language.js';
import { Dialog } from './shared.js';
import './discussion-start.css';

type Preview = Exclude<ReturnType<ReturnType<typeof localTurns>['ask']>, Turn>;
export type SpecAccess = { visit: string; pinned: boolean; allowed: boolean; open: boolean; show: (open: boolean) => void };

export function DiscussionStart({ id, access, thread, turns }: {
  id: string; access: SpecAccess; thread: Thread; turns: Turn[]
}) {
  const started = turns.some(turn => turn.discussion?.visit === access.visit);
  const first = !started && thread.status === 'awaiting_review';
  const legacy = thread.status === 'queued' && thread.continuation_error === 'discussionReview';
  if (!first && !legacy) return null;
  if (!access.pinned) return <p className="spec-access">{text['clarify.unpinned']}</p>;
  if (!access.allowed) return <p className="spec-access">{text['clarify.access']} <code>dotvibe view --allow-spec</code></p>;
  return <section aria-label={text['ticket.agentPermissions']}>
    <button className="subtle review-discussion" onClick={() => access.show(true)}>
      <Bot size={16}/>{text['clarify.review']}
    </button>
    {access.open && createPortal(<Review id={id} thread={thread} close={() => access.show(false)}/>, document.body)}
  </section>;
}

function explanation(error: unknown) {
  if (error instanceof RequestError && error.code === 'reviewChanged') return text['clarify.changed'];
  return (error as Error).message;
}

function Review({ id, thread, close }: { id: string; thread: Thread; close: () => void }) {
  const route = 'tickets/' + id + '/turns';
  const [preview, setPreview] = useState<Preview>();
  const [retry, refresh] = useState(0);
  const [error, fail] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true);
    fail('');
    request<Preview>(route + '/preview', { body: { discussion: 'start' }, revision: thread.revision, id: crypto.randomUUID() })
      .then(plan => {
        if (!active) return;
        if (!plan.sharing || plan.discussion?.authorization !== 'visit' || plan.discussion.visit !== thread.visit_id) throw new Error(text['clarify.changed']);
        setPreview(plan);
      })
      .catch(e => { if (active) { fail(explanation(e)); setPreview(undefined); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
    // Only the owner can replace an open review. A new message must invalidate its digest.
  }, [route, retry]);

  async function confirm() {
    if (!preview || loading || busy) return;
    setBusy(true);
    try {
      const { revision } = preview;
      await request<Turn>(route, { body: { discussion: 'start' }, revision, id: revision });
      close();
    } catch (e) { fail(explanation(e)); }
    finally { setBusy(false); }
  }

  return <Dialog heading="discussion-review-heading" className="discussion-review" close={() => { if (!busy) close(); }}>
    <div className="eyebrow"><Bot size={16}/><code>{id}</code></div>
    <h2 id="discussion-review-heading">{text['clarify.title']}</h2>
    {preview && <Context plan={preview}/>}
    {loading && <p role="status">{text['clarify.loading']}</p>}
    {error && <p role="alert">{error}</p>}
    <footer>
      <button className="subtle" disabled={busy} onClick={close}>{text['clarify.defer']}</button>
      {error ? <button className="subtle" disabled={loading} onClick={() => refresh(n => n + 1)}>
        <RefreshCw size={15}/>{text['clarify.refresh']}</button>
      : preview && <button className="primary" disabled={busy || loading} onClick={confirm}>
        <Play size={15}/>{text[busy ? 'clarify.sending' : preview.discussion?.mode === 'resume' ? 'clarify.resume' : 'clarify.confirm']}
      </button>}
    </footer>
  </Dialog>;
}

function Context({ plan }: { plan: Preview }) {
  const sharing = plan.sharing!;
  return <>
    <dl className="review-model">
      <div><dt>{text['settings.profile']}</dt><dd>{plan.profile} · {plan.runner} {plan.version}</dd></div>
      <div><dt>{text['clarify.model']}</dt><dd>{plan.provider} · {plan.model}</dd></div>
      <div><dt>{text['clarify.worker']}</dt><dd><code>{plan.worker}</code></dd></div>
      <div><dt>{text['clarify.instructions']}</dt><dd>{plan.files.join(' · ')}</dd></div>
    </dl>
    <section className="discussion-scope">
      <h3>{text['clarify.requirements']}</h3>
      {plan.requirements?.length ? plan.requirements.map(rule =>
        <div key={rule.id}><strong>{rule.id}</strong> · {rule.spec} · {text['spec.revision']} {rule.revision}</div>
      ) : <p>{text['clarify.none']}</p>}
      <details>
        <summary>{text['clarify.content']} · {format('turn.new', { count: sharing.changes.length })}</summary>
        <div className="discussion-input">
          {sharing.request && <><strong>{sharing.request.title}</strong><p>{sharing.request.description}</p></>}
          {sharing.requirements?.map(r => <p key={r.id}>{r.text}</p>)}
          {sharing.changes.map(m => <div key={m.id}><strong>#{m.sequence} · {m.author}</strong><p>{m.text}</p></div>)}
          <code>{plan.input_digest}</code>
        </div>
      </details>
    </section>
    <div className="discussion-policy">
      <strong>{text[plan.login === 'local_read_only' ? 'control.localAccount' : 'control.workerAccount']}</strong>
      <p>{text[plan.network ? 'clarify.online' : 'clarify.offline']}</p>
      <p>{text[plan.sandbox_digest ? 'sandbox.scope' : 'clarify.readOnly']}</p>
      {plan.project_sources && <p><code>{plan.project_sources.revision.slice(0, 12)}</code>
        {' · '}{format('count.projectFiles', { count: plan.project_sources.files })}
        {!!plan.project_sources.unavailable.length && <span> · {text['clarify.unavailable']} {plan.project_sources.unavailable.join(', ')}</span>}</p>}
      {plan.access === 'project_read_spec_edit' && <p>{text['clarify.edits']}</p>}
      <p>{text['clarify.scope']}</p>
    </div>
  </>;
}
