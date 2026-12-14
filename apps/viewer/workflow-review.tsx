import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, GitBranch, GitCompare, RefreshCw } from 'lucide-react';
import type { previewPublication } from '../../packages/core/publication.js';
import type { migrationPlan } from '../../packages/core/workflow-migration.js';
import { request } from './api.js';
import { text } from './language.js';
import { Dialog, label, shortId } from './shared.js';
import { useRead } from './use-read.js';
import './workflow-review.css';

type Publication = ReturnType<typeof previewPublication>;
type Migration = ReturnType<typeof migrationPlan>;
type Version = Publication['from'];
type Profile = Publication['profiles'][number]['before'];
type Props = { id?: string; draft?: string; close: () => void; refresh: () => Promise<void> };

function Reference({ title, item }: { title: string; item: Version }) {
  return <section><span>{title}</span><strong>{item.revision}</strong>
    <p>{text['migration.registry']} · {item.registry}</p></section>;
}

function ProfileRef({ item }: { item: Profile }) {
  return item ? <section>
    <strong>{item.name}</strong>
    <code>{item.instructions}</code>
    <p>{item.configured ? [item.runner, item.provider, item.model, item.effort].filter(Boolean).join(' · ') : text['settings.unset']}</p>
    <code title={item.instruction_digest}>{item.instruction_digest.slice(0, 12)}</code>
  </section> : <section>{text['board.none']}</section>;
}

function Compare({ plan }: { plan: Publication | Migration }) {
  return <>
    <div className="version-pair">
      <Reference title={text['version.old']} item={plan.from}/><ArrowRight size={16}/>
      <Reference title={text['version.new']} item={plan.to}/>
    </div>
    {!!plan.stages.length && <div className="affected">
      <strong>{text['version.affected']}</strong>
      {plan.stages.map(stage => <span key={stage}>{label('stage', stage)}</span>)}
    </div>}
    {plan.policies.filter(p => p.before?.policy !== p.after?.policy).map(({ id, before, after }) => <p key={id} className="version-policy">
      <strong>{label('stage', id)}</strong>
      {before ? label('policy', before.policy) : text['board.none']} → {after ? label('policy', after.policy) : text['board.none']}
    </p>)}
    {plan.profiles.map(change => <section key={change.id}>
      <h3>{text['version.profiles']} · {change.id}</h3>
      <div className="version-pair version-profile">
        <ProfileRef item={change.before}/><ArrowRight size={16}/><ProfileRef item={change.after}/>
      </div>
    </section>)}
    <details><summary>{text['version.more']}</summary>
      {[plan.from, plan.to].map(item => <p key={item.snapshot}>{item.revision} · <code>{item.snapshot}</code></p>)}
      {plan.profiles.flatMap(p => [p.before, p.after].map((profile, i) => profile && <p key={p.id + i}>
        {profile.instructions} · <code>{profile.instruction_digest}</code>
      </p>))}
    </details>
  </>;
}

function Publish({ plan }: { plan: Publication }) {
  return <><p>{text['version.scope']}</p>
    <Compare plan={plan}/>
    {plan.prototype && <p className="hint">{text['version.registry']}</p>}
    {plan.instruction_patches.map(({ id, file, patch }) => <details className="version-patch" key={id}>
      <summary>{id} · {file}</summary><pre>{patch}</pre>
    </details>)}
    {[['workflow', plan.workflow_patch], ['registry', plan.registry_patch]].map(([key, patch]) =>
      patch && <details className="version-patch" key={key}>
        <summary>{key === 'workflow' ? plan.paths.workflow : plan.paths.registry}</summary>
        <pre>{patch}</pre>
      </details>)}
  </>;
}

function Records({ title, ids }: { title: string; ids: string[] }) {
  if (!ids.length) return null;
  return <section><h3>{title}</h3>
    {ids.map(id => <code className="version-id" key={id}>{id}</code>)}
  </section>;
}

function Impact({ plan }: { plan: Migration }) {
  if (plan.blocker === 'workflowCurrent') return <p role="status">{text['version.current']}</p>;
  return <>
    <p>{text['version.revisit']}</p>
    <Compare plan={plan}/>
    <div className="version-files">
      <p><GitBranch size={14}/>{plan.branch} · <code>{plan.candidate.slice(0, 12)}</code></p>
      {plan.changed_files.map(path => <code className="version-id" key={path}>{path}</code>)}
    </div>
    <section><h3>{text['version.visits']}</h3>
      {plan.visits.map(({ id, stage }) => <p key={id}>{label('stage', stage)} · <code>{id}</code></p>)}
    </section>
    {!!plan.sessions.length && <section><h3>{text['version.sessions']}</h3>
      {plan.sessions.map(s => <p key={s.binding_digest}>{s.profile} · {s.role} · {s.group} · <code>{s.visit}</code></p>)}
    </section>}
    <Records title={text['version.decisions']} ids={plan.decisions}/>
    <Records title={text['version.checks']} ids={plan.checks}/>
    <Records title={text['migration.archive']} ids={[...(plan.pending_question ? [plan.pending_question] : []), ...plan.queued]}/>
    <section><h3>{text['migration.repeat']}</h3>
      <p>{plan.recheck.map(key => key === 'changes' ? text['migration.changes'] : label('trial', key)).join(' · ')}</p>
    </section>
    {plan.blocker && <p role="alert">{plan.blocker === 'transitionBusy' ? text['version.restart']
      : plan.blocker === 'pendingExports' ? text['version.pending'] : label('transition', plan.blocker)}</p>}
  </>;
}

export function WorkflowReview({ id, draft, close, refresh }: Props) {
  const route = id ? 'tickets/' + id + '/workflow-migration' : 'workflow/publish';
  const [attempt, reload] = useState(0);
  const { data: plan, error, loading } = useRead<Publication | Migration>(route, attempt);
  const [busy, working] = useState(false);
  const [failed, fail] = useState('');
  const changed = draft && plan && draft !== plan.to.digest;
  const blocked = plan && 'ready' in plan && !plan.ready;
  async function confirm() {
    if (!plan || busy || failed || blocked || changed || loading) return;
    working(true);
    try {
      await request(route, { revision: plan.revision, id: crypto.randomUUID(), body: { action: id ? 'migrate' : 'publish' } });
      await refresh();
      close();
    } catch (e) { fail((e as Error).message); }
    finally { working(false); }
  }
  return createPortal(<Dialog className="workflow-review" heading="version-heading" close={() => { if (!busy) close(); }}>
    <div className="eyebrow"><GitCompare size={16}/>{id ? shortId(id) : text['settings.title']}</div>
    <h2 id="version-heading" tabIndex={-1} data-focus>{id ? text['version.update'] : text['version.publish']}</h2>
    {loading && <p role="status">{text['board.loading']}</p>}
    {changed ? <p role="alert">{text['version.changed']}</p> : plan && !loading &&
      ('ready' in plan ? <Impact plan={plan}/> : <Publish plan={plan}/>)}
    {(failed || error) && <p role="alert">{failed || error}</p>}
    <footer>
      <button className="subtle" disabled={busy} onClick={close}>{text['board.cancel']}</button>
      {id && <button className="subtle" disabled={busy || loading} onClick={() => { fail(''); reload(attempt + 1); }}>
        <RefreshCw size={15}/>{text['migration.refresh']}</button>}
      {plan && !changed && !blocked && <button className="primary" disabled={busy || loading || !!failed} onClick={confirm}>
        {id ? text['version.confirm'] : text['version.apply']}</button>}
    </footer>
  </Dialog>, document.body);
}

export function RevisionButton({ id, refresh }: { id: string; refresh: () => Promise<void> }) {
  const [open, show] = useState(false);
  return <><button className="subtle" onClick={() => show(true)}>
    <GitCompare size={16}/>{text['version.migrate']}
  </button>
    {open && <WorkflowReview id={id} refresh={refresh} close={() => show(false)}/>}</>;
}
