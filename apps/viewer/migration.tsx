import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, FlaskConical, GitBranch, Pause, RefreshCw, RotateCcw } from 'lucide-react';
import type { migrationView } from '../../packages/core/migration.js';
import { request, subscribe } from './api.js';
import { text } from './language.js';
import { Dialog, label, shortId } from './shared.js';
import { useRead } from './use-read.js';
import './migration.css';

type Plan = ReturnType<typeof migrationView>;
type Props = { id: string; restore: boolean; refresh: () => Promise<void> };

export function MigrationButton(props: Props) {
  const [open, show] = useState(false);
  const title = text[props.restore ? 'migration.exit' : 'migration.enter'];
  return <><button className="subtle" onClick={() => show(true)}>
    {props.restore ? <RotateCcw size={16}/> : <FlaskConical size={16}/>}{title}
  </button>
    {open && createPortal(<Migration {...props} title={title} close={() => show(false)}/>, document.body)}</>;
}

function Assignment({ name, step }: { name: string; step: Plan['from'] }) {
  return <div className="migration-step">
    <span>{name}</span>
    <strong>{label('stage', step.stage)}</strong>
    <code title={step.digest}>{step.revision}</code>
    <p>{step.agent ?? text['settings.noAgent']}</p>
    {step.agent && <p>{text['workflow.session']} · {label('policy', step.session_policy)}</p>}
    <span>{text['migration.registry']} · {step.registry}</span>
  </div>;
}

function Summary({ plan }: { plan: Plan }) {
  const restore = plan.action === 'restore';
  return <>
    <p>{text[restore ? 'migration.revisit' : 'migration.manual']}</p>
    <div className="migration-steps">
      <Assignment name={text['migration.current']} step={plan.from}/>
      <ArrowRight size={17} aria-hidden="true"/>
      <Assignment name={text['migration.next']} step={plan.to}/>
    </div>
    {plan.from.agent && <p>{text['migration.fresh']}</p>}
    <div className="migration-tree">
      <p><GitBranch size={15}/><code>{plan.branch}</code></p>
      <p>{label('handoff', plan.workspace_state)} · <code title={plan.candidate}>{plan.candidate.slice(0, 12)}</code></p>
      {plan.automation_run && <code>{plan.automation_run}</code>}
      {!!plan.changed_files.length && <ul aria-label={text['control.files']}>
        {plan.changed_files.map(path => <li key={path}><code>{path}</code></li>)}
      </ul>}
    </div>
    {restore && <p>{text['migration.previous']} · {label('stage', plan.original_stage)}</p>}
    <section>
      <h3>{text['migration.repeat']}</h3>
      <ul className="migration-gates">{plan.recheck.map(key =>
        <li key={key}>{key === 'changes' ? text['migration.changes'] : label('trial', key)}</li>)}</ul>
      <p>{text['migration.recheck']}</p>
      <details><summary>{text['migration.route']}</summary>
        <p>{plan.stages.map(stage => label('stage', stage)).join(' → ')}</p>
        <code>{plan.from.digest}</code><code>{plan.to.digest}</code>
      </details>
    </section>
    {(plan.pending_question || !!plan.queued.length) && <div>
      <p>{text['migration.archive']}</p>
      {plan.pending_question && <code>{plan.pending_question}</code>}
      {plan.queued.map(id => <code key={id}>{id}</code>)}
    </div>}
  </>;
}

function Migration({ id, restore, title, close, refresh }: Props & { title: string; close: () => void }) {
  const route = 'tickets/' + id;
  const [version, reload] = useState(0);
  const [notice, setNotice] = useState('');
  const [error, fail] = useState('');
  const [busy, setBusy] = useState(false);
  const { data: plan, error: loadError, loading } = useRead<Plan>(route + '/migration', version);
  const waiting = plan && !plan.ready && !plan.blocker;
  // Follow the stop, then keep the exact preview on screen until the viewer acts.
  useEffect(() => {
    if (!waiting) return;
    return subscribe(() => route + '/events?after=0', update => {
      if (update.type !== 'turn' || update.turn.finished_at) reload(n => n + 1);
    }, setNotice);
  }, [route, waiting]);

  async function send(action: 'pause' | 'resume' | 'switch' | 'restore') {
    if (!plan || busy) return;
    setBusy(true);
    const control = action === 'pause' || action === 'resume';
    try {
      await request(route + (control ? '/takeover' : '/migration'), {
        body: { action }, revision: control ? plan.control_revision : plan.revision, id: crypto.randomUUID()
      });
      if (action === 'pause') reload(n => n + 1);
      else {
        await refresh();
        close();
      }
    } catch (e) { fail((e as Error).message); }
    finally { setBusy(false); }
  }

  const held = plan && ['paused', 'review'].includes(plan.phase);
  const waitingForExit = plan && ['stopping', 'uncertain'].includes(plan.phase);
  const pause = plan && !restore && ['automatic', 'busy'].includes(plan.phase);
  const changed = plan && (plan.action === 'restore') !== restore;
  const problem = error || loadError || (changed && text['migration.changed']);
  const reading = loading && !waiting;
  return <Dialog heading="migration-heading" className="migration" close={close}>
    <div className="eyebrow"><FlaskConical size={16}/>{shortId(id)}{plan && ' · ' + label('type', plan.type)}</div>
    <h2 id="migration-heading">{title}</h2>
    <div className="migration-state">
      {plan && <strong role="status">{plan.phase === 'manual' ? text['status.manual'] : label('control', plan.phase)}</strong>}
      <button className="subtle" disabled={busy} onClick={() => { fail(''); reload(n => n + 1); }}>
        <RefreshCw size={14}/>{text['migration.refresh']}
      </button>
    </div>
    {notice && waiting && <p role="status">{notice}</p>}
    {reading && <p role="status">{text['transition.loading']}</p>}
    {!reading && problem && <p role="alert">{problem}</p>}
    {!reading && plan && !problem && <>
      <Summary plan={plan}/>
      {plan.blocker ? <p role="alert">{plan.blocker === 'pendingExports'
        ? text['discussion.export'] : label('transition', plan.blocker)}</p>
        : pause ? <p>{text['control.pauseHelp']}</p>
        : held ? <p>{text['migration.hold']}</p>
        : waiting && <p>{text[restore ? 'migration.active' : waitingForExit ? 'control.wait' : 'migration.native']}</p>}
      <footer>
        {held ? <button className="subtle" disabled={busy} onClick={() => send('resume')}>{text['migration.decline']}</button>
          : <button className="subtle" onClick={close}>{text['board.cancel']}</button>}
        {!plan.blocker && pause && <button className="primary" disabled={busy} onClick={() => send('pause')}>
          <Pause size={15}/>{text['control.doPause']}
        </button>}
        {plan.ready && <button className="primary" disabled={busy} onClick={() => send(plan.action)}>
          {text[restore ? 'migration.back' : 'migration.confirm']}<ArrowRight size={15}/>
        </button>}
      </footer>
    </>}
  </Dialog>;
}
