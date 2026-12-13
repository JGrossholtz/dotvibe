import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GitPullRequest, ListChecks, RefreshCw, ShieldCheck } from 'lucide-react';
import type { PullReview } from '../../packages/core/pr-review.js';
import { request } from './api.js';
import { instant, text } from './language.js';
import { Dialog, label } from './shared.js';
import './pr-review.css';

export function ReviewButton({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  return <><button className="subtle" onClick={() => setOpen(true)}><ListChecks size={16}/>{text['review.title']}</button>
    {open && createPortal(<ReviewDialog id={id} close={() => setOpen(false)}/>, document.body)}</>;
}

function Evidence({ item }: { item: PullReview['history'][number] }) {
  return <div className="pr-evidence">
    <div className="pr-time"><strong>{text['review.observed']}</strong><time dateTime={item.checked_at}>
      {instant(item.checked_at, 'UTC')}</time></div>
    <p>{item.host.draft ? text['review.draft'] : item.host.state} · {item.host.merge_state} · {item.account}</p>
    <code>{item.head}</code>
    <p className="hint">{text['review.observedBase']} · <code>{item.base}</code></p>
    <h3>{text['review.opinions']}</h3>
    {item.policy && <p className="hint">{text['review.rule']} · {item.policy.minimum_reviews}</p>}
    {item.reviews.map(r => <div key={r.id} className="pr-item">
      <strong>{r.actor ?? text['review.unknown']}</strong><span>{r.decision}</span>
      <code>{r.candidate}</code>
    </div>)}
    <h3>{text['review.checks']}</h3>
    {item.policy?.requires_checks && <p className="hint">{text['review.required']} · {item.policy.contexts.map(c =>
      c.name + (c.app ? ' (' + c.app + ')' : '')).join(', ')}</p>}
    {item.checks.map(c => <div key={c.id} className="pr-item">
      <strong>{c.name}</strong><span>{c.result ?? c.status}</span>
      <small>{c.origin ?? text['review.unknown']}{c.required && ' · ' + text['review.required']}</small>
      <code>{c.candidate}</code>
    </div>)}
  </div>;
}

function ReviewDialog({ id, close }: { id: string; close: () => void }) {
  const route = 'tickets/' + id + '/pr-review';
  const [view, setView] = useState<PullReview>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  async function load(revision?: string) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      setView(revision ? await request<PullReview>(route + '/refresh', { revision, body: {}, id: crypto.randomUUID() })
        : await request<PullReview>(route));
    } catch (e) {
      setView(undefined);
      setError((e as Error).message);
    } finally { pending.current = false; setBusy(false); }
  }
  useEffect(() => {
    const read = () => { void load(); };
    read();
    window.addEventListener('focus', read);
    return () => window.removeEventListener('focus', read);
  }, [id]);
  return <Dialog className="pr-review" heading="pr-heading" close={close}>
    <h2 id="pr-heading">{text['review.title']}</h2>
    {error && <><p role="alert">{error}</p><button className="subtle" onClick={() => void load()}>
      {text['review.reload']}</button></>}
    {busy && <p role="status">{text['review.loading']}</p>}
    {view && <>
      <div className="pr-actions">
        <strong><GitPullRequest size={16}/>{view.repository}#{view.pull_request}</strong>
        <button className="subtle" disabled={view.offline || busy || view.tracking_oid !== view.base_oid} onClick={() => void load(view.revision)}>
          <RefreshCw size={14}/>{text['review.refresh']}</button>
      </div>
      <section className="pr-candidate">
        <h3>{text['review.local']} · {view.work_branch}</h3>
        <code>{view.candidate}</code>
        <p className="hint">{text['review.target']} · {view.target_branch} · <code>{view.base_oid}</code></p>
        {view.tracking_oid !== view.base_oid && <p className="hint">{text['review.tracking']} · <code>{view.tracking_oid}</code></p>}
      </section>
      {!busy && <div role="status" className={'pr-status ' + (view.eligible ? 'ready' : view.stale ? 'saved' : 'blocked')}>
        <strong>{view.eligible && <ShieldCheck size={18}/>}
          {text[view.eligible ? 'review.ready' : view.stale ? 'review.saved' : 'review.blocked']}</strong>
        {view.blockers.map(reason => reason === 'refreshRequired' && !view.offline
          && view.tracking_oid !== view.base_oid ? null : <p key={reason}>{view.offline && reason === 'refreshRequired'
          ? text['review.offline'] : label('review', reason)}</p>)}
      </div>}
      {view.latest && <Evidence item={view.latest}/>}
      {view.history.length > 1 && <section aria-label={text['review.history']} className="pr-history">
        <h3>{text['review.history']}</h3>
        {view.history.slice(0, -1).reverse().map(item => <details key={item.id}>
          <summary><code>{item.head.slice(0, 12)}</code> · {instant(item.checked_at, 'UTC')}</summary>
          <Evidence item={item}/>
        </details>)}
      </section>}
    </>}
  </Dialog>;
}
