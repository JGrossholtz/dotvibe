import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Milestone, Pause, Play, RefreshCw } from 'lucide-react';
import type { transitionView } from '../../packages/core/transitions.js';
import type { Message } from '../../packages/core/thread.js';
import { request } from './api.js';
import { Integration, Integrated } from './integration.js';
import { instant, text } from './language.js';
import { Dialog, label, shortId } from './shared.js';
import './stage-actions.css';

type View = ReturnType<typeof transitionView>;
type Props = { id: string; refresh: () => Promise<void> };

export function StageButton({ abandon = false, ...props }: Props & { abandon?: boolean }) {
  const [open, setOpen] = useState(false);
  return <><button className="subtle" onClick={() => setOpen(true)}><Milestone size={16}/>{text[abandon ? 'transition.abandon' : 'transition.title']}</button>
    {open && createPortal(<StageActions initialAbandon={abandon} {...props} close={() => setOpen(false)}/>, document.body)}</>;
}

function AppliedChecks({ attempts }: Pick<View, 'attempts'>) {
  const checks = attempts.flatMap(({ transition: a }) =>
    a.outcome === 'applied' && a.check ? [{ ...a.check, from: a.from, to: a.to }] : []);
  if (!checks.length) return null;
  return <section className="stage-history" aria-label={text['transition.appliedChecks']}>
    <h3>{text['transition.appliedChecks']}</h3>
    {checks.map(check => <details key={check.run_id}>
      <summary><strong className={check.result === 'PASS' ? 'check-pass' : 'check-fail'}>
        {check.result} · {text['transition.exit']} {check.exit_code}</strong>
        {' · '}{label('stage', check.from)}{check.to && ' → ' + label('stage', check.to)}
        <small><code>{check.source_commit.slice(0, 12)}</code> · {instant(check.finished_at, 'UTC')}</small></summary>
      <div className="stage-check applied-check">
        <p>{text['board.repository']} · {check.source_repository}</p>
        <p>{text['coverage.source']}<code>{check.source_commit}</code></p>
        <p>{text['transition.command']}<code>{check.command.join(' ')}</code></p>
        <p>{text['transition.worker']} · {check.worker}</p>
        <p>{text['transition.runtime']} · {check.environment.os}/{check.environment.arch}
          {' · '}Node {check.environment.node} · {check.environment.isolation}</p>
        <p>{text['transition.visit']} · {check.visit_id}</p>
        <p>{text['transition.run']} · {check.run_id}</p>
        {check.target_version && <p>{text['board.version']} · {check.target_version}</p>}
        <p>{text['transition.started']} · {instant(check.started_at, 'UTC')}</p>
        <p>{text['coverage.finished']} · {instant(check.finished_at, 'UTC')}</p>
        <p>{text['transition.testRevision']} · {check.test}<code>{check.test_revision}</code></p>
        <p>{text['coverage.knowledge']}<code>{check.knowledge_revision}</code></p>
        <p>{text['transition.workspace']}<code>{check.workspace_digest}</code></p>
        <strong>{text['transition.inputs']}</strong>
        {check.inputs.map(file => <p key={file.path}>{file.path}<code>{file.sha256}</code></p>)}
      </div>
    </details>)}
  </section>;
}

function History({ attempts }: Pick<View, 'attempts'>) {
  if (!attempts.length) return null;
  return <section className="stage-history"><h3>{text['transition.history']}</h3>
    {[...attempts].reverse().map(({ id, at, author, visit_id, run_id, transition: a }) =>
      <details key={id}>
        <summary><strong>{a.outcome === 'applied' ? a.operation === 'pause' ? text['transition.paused']
          : a.operation === 'resume' ? text['transition.resumed'] : text['transition.applied']
          : a.outcome === 'blocked' ? text['transition.blocked'] : text['transition.duplicate']}</strong>
          {' · '}{label('stage', a.from)}{a.to && a.from !== a.to && ' → ' + label('stage', a.to)}
          <small>{author} · {instant(at, 'UTC')}</small></summary>
        {a.code && <p>{label('transition', a.code)}</p>}
        {a.reason && <p>{a.reason}</p>}
        <dl>
          <dt>{text['transition.run']}</dt><dd><code>{run_id}</code><br/>{text['transition.requested']} · <span>{a.result}</span></dd>
          <dt>{text['transition.visit']}</dt><dd><code>{visit_id}</code></dd>
          <dt>{text['transition.worker']}</dt><dd>{a.worker}</dd>
          <dt>{text['board.workflow']}</dt><dd>{a.workflow_revision} · <code>{a.workflow_digest}</code></dd>
          <dt>{text['coverage.candidate']}</dt><dd><code>{a.candidate_revision}</code></dd>
          <dt>{text['transition.workspace']}</dt><dd><code>{a.workspace_digest}</code></dd>
          <dt>{text['coverage.knowledge']}</dt><dd><code>{a.knowledge_revision}</code></dd>
          {a.review && <><dt>{text['integration.patch']}</dt><dd><code>{a.review.patch_digest}</code></dd></>}
          {a.approval && <><dt>{text['integration.decision']}</dt><dd><code>{a.approval.digest}</code></dd></>}
          {a.integration && <><dt>{text['integration.receipt']}</dt><dd><code>{a.integration.operation}</code></dd></>}
          {a.original && <><dt>{text['transition.reference']}</dt><dd>{a.original}</dd></>}
          {!!a.evidence.length && <dt>{text['checks.evidence']}</dt>}
          {a.evidence.map(e => <dd key={e.id}>{e.kind === 'workflow' && text['board.workflow'] + ' · '}
            {e.id} · <code>{e.sha256}</code>
            {e.exit_code != null && ' · ' + text['transition.exit'] + ' ' + e.exit_code}</dd>)}
        </dl>
      </details>)}
  </section>;
}

function StageActions({ id, close, refresh, initialAbandon }: Props & { close: () => void; initialAbandon: boolean }) {
  const route = 'tickets/' + id + '/transition-requests';
  const [view, setView] = useState<View>();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [abandon, explain] = useState<string | undefined>(initialAbandon ? '' : undefined);
  async function load(body?: object) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (view && body) {
        const saved = await request<Message>(route, { body, revision: view.revision, id: crypto.randomUUID() });
        if (saved.transition?.outcome === 'blocked') setError(saved.text);
        else { setReason(''); setNotice(saved.text); }
        await refresh();
      }
      setView(await request<View>(route));
      if (body) explain(undefined);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  useEffect(() => { void load(); }, [route]);

  function controls(v: View) {
    const canAbandon = !v.busy && !v.intervention && ['manual', 'awaiting_review'].includes(v.status)
      && ['fix', 'validation'].includes(v.stage) && v.transitions.abandon === 'abandoned';
    if (!canAbandon) return choices(v);
    if (abandon === undefined) return <>
      {choices(v)}
      <button type="button" className="danger" disabled={busy} onClick={() => explain('')}>{text['transition.abandon']}</button>
    </>;
    return <>
      <p>{text['transition.keepWork']}</p>
      <label>{text['transition.stopReason']}<input autoFocus value={abandon} maxLength={1000}
        onChange={e => explain(e.target.value)}/></label>
      <footer>
        <button type="button" className="subtle" disabled={busy} onClick={() => explain(undefined)}>{text['transition.keep']}</button>
        <button type="button" className="danger" disabled={busy || !abandon.trim()}
          onClick={() => load({ result: 'abandon', reason: abandon.trim() })}>{text['transition.confirmStop']}</button>
      </footer>
    </>;
  }
  function choices(v: View) {
    const { check, stage, transitions, intervention } = v;
    if (v.mode === 'terminal') return v.status === 'abandoned'
      ? <p>{text['transition.preserved']}</p> : <Integrated attempts={v.attempts}/>;
    if (v.busy) return <p>{text['transition.transitionBusy']}</p>;
    if (v.status === 'blocked' && !intervention) return <p>{text['transition.transitionLimit']}</p>;
    if (v.integration && !intervention) return <Integration key={v.revision} packet={v.integration}
      transitions={transitions} busy={busy} send={load}/>;
    const disabled = busy || !reason.trim();
    const result = check?.verdict === 'PASS' ? 'passed' : check?.verdict === 'FAIL' ? 'failed' : '';
    function primary() {
      if (intervention) return <button className="primary" disabled={disabled}
        onClick={() => load({ action: 'resume', reason })}><Play size={15}/>{text['transition.resume']}</button>;
      if (stage === 'test' && result && check?.current && transitions[result]) return <button className="primary"
        disabled={busy} onClick={() => load({ result, run_id: check.run, reason: reason.trim() || undefined })}>{text['transition.apply']}<ArrowRight size={15}/></button>;
      if (stage === 'spec' && v.approval && transitions.approved) return <button className="primary" disabled={busy}
        onClick={() => load({ result: 'approved', reason: reason.trim() || undefined })}>{text['transition.continue']} {label('stage', transitions.approved)}</button>;
      if ((v.mode === 'manual' && stage !== 'merge' || ['dev', 'fix'].includes(stage)) && transitions.completed) return <button className="primary" disabled={disabled}
        onClick={() => load({ result: 'completed', reason })}>{transitions.completed === 'test'
          ? text['transition.queue'] : text['transition.continue'] + ' ' + label('stage', transitions.completed)}</button>;
      return null;
    }
    const action = primary();
    return <>
      {intervention ? <p>{intervention.transition.reason}</p>
        : stage === 'test' && check ? <div className="stage-check">
          <strong>{check.verdict}{check.exit_code != null && ' · ' + text['transition.exit'] + ' ' + check.exit_code}</strong>
          <code>{check.run}</code>
          {action && transitions[result] ? <span>{label('stage', stage)} → {label('stage', transitions[result])}</span>
            : <span>{text['transition.checkStale']}</span>}
        </div> : !action && <p className="hint">{text[stage === 'spec' ? 'transition.pending' :
          stage === 'test' ? 'transition.noCheck' : 'transition.unavailable']}</p>}
      {!intervention && ['test_definition', 'global_test', 'deploy'].includes(stage) &&
        <p>{text[stage === 'global_test' && transitions.completed === 'deploy' ? 'guided.globalMerged'
          : stage === 'global_test' ? 'guided.global' : stage === 'deploy' ? 'guided.deploy' : 'guided.tests']}</p>}
      <label>{text['transition.reason']}<input value={reason} onChange={e => setReason(e.target.value)}
        maxLength={1000} placeholder={text['transition.reasonHint']}/></label>
      <footer>
        {!intervention && <button className="subtle" disabled={disabled}
          onClick={() => load({ action: 'pause', reason })}><Pause size={15}/>{text['transition.pause']}</button>}
        {!intervention && stage === 'global_test' && transitions.failed === 'dev' &&
          <button disabled={disabled} onClick={() => load({ result: 'failed', reason })}>{text['guided.failure']}</button>}
        {action}
      </footer>
    </>;
  }
  return <Dialog close={close} className={view?.integration ? 'stage-actions candidate-dialog' : 'stage-actions'} heading="stage-heading">
    <div className="eyebrow"><Milestone size={16}/><code title={id}>{shortId(id)}</code></div>
    <h2 id="stage-heading">{text['transition.title']}</h2>
    <div className="stage-row">{view && <><strong>{label('stage', view.stage)}</strong>
      {view.status !== view.stage && <span>{label('status', view.status)}</span>}</>}
      <button className="subtle" disabled={busy} onClick={() => load()}><RefreshCw size={14}/>{text['transition.refresh']}</button>
    </div>
    {error && <div role="alert"><p>{error}</p></div>}
    {notice && <p role="status">{notice}</p>}
    {view ? <>{(!view.integration || view.integration.state === 'blocked') && view.mode !== 'terminal' &&
      <div className="hint">{text['coverage.candidate']} · <code>{view.candidate_revision}</code></div>}
      {!error && controls(view)}<AppliedChecks attempts={view.attempts}/><History attempts={view.attempts}/></> : busy && <p>{text['transition.loading']}</p>}
  </Dialog>;
}
