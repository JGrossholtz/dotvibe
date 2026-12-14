import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Bot, Check, CheckCheck, Download, FileDiff, GitBranch, GitMerge,
  GitCommitHorizontal, Hand, History, MoreHorizontal, Network, NotebookPen, Play, RefreshCw, Send } from 'lucide-react';
import type { ViewerCard } from '../../packages/core/inbox.js';
import type { TestResult } from '../../packages/core/print/checks.js';
import type { PrintView } from '../../packages/core/print/worker.js';
import type { Descriptions } from '../../packages/core/print/documents.js';
import { request } from './api.js';
import { CandidateDiff } from './integration.js';
import { instant, number, text } from './language.js';
import { CopyButton, Dialog, EpicTag, label, TypeMark } from './shared.js';
import { DeploymentPlan, DeploymentReport } from './print-deployment.js';
import { CommitRow, TicketInfo, StageDivider, TicketPanes, TicketReference, TicketStage } from './ticket-panes.js';
import { EpicOutline, EpicPlanForm } from './epic-plan.js';
import { AbandonTicket } from './abandon-ticket.js';
import { Validation } from './print-validation.js';
import { useRead } from './use-read.js';

type Run = NonNullable<PrintView['run']>;
type SendCommand = (action: string, fields?: Record<string, unknown>) => Promise<boolean>;
type Props = {
  openAgents: () => void; ticket: ViewerCard; linked: ViewerCard[]; openTicket: (id: string) => void; showRoute?: boolean; access?: boolean; activity?: string; close: () => void; refresh: () => Promise<void>;
};
function Route({ view }: { view: PrintView }) {
  return <div className="print-stack">
    <p>{text['lab.readonly']} {text[view.live ? 'agents.details' : 'lab.localOnly']}</p>
    {view.plan && <DeploymentPlan plan={view.plan}/>}
    <div className="print-route">
      {view.stages.map(stage => {
        const profile = view.profiles.find(p => p.id === stage.agent_id);
        return <section key={stage.id}>
          <div className="print-line"><strong>{label('stage', stage.id)}</strong>
            <span className="print-tag">{label('mode', stage.mode)}</span>
            {(stage.gates.length > 0 || stage.mode === 'manual') && <small><Hand size={14}/>{text['lab.human']}</small>}</div>
          {profile && <div className="print-line"><Bot size={16}/>{profile.name}
            <small>{profile.model} · {label('policy', stage.session_policy)}</small></div>}
          {!!Object.keys(stage.transitions).length && <div className="print-line">{Object.entries(stage.transitions).map(([outcome, target]) =>
            <small key={outcome}>{outcome.replaceAll('_', ' ')} <ArrowRight size={12}/>{label('stage', target)}</small>)}</div>}
        </section>;
      })}
    </div>
  </div>;
}

function Commit({ route, hash }: { route: string; hash: string }) {
  const { data, error } = useRead<{ patch: string }>(route + '/commits/' + hash);
  return <div className="print-stack">
    <div className="print-line"><code>{hash}</code><CopyButton value={hash} name={text['lab.copySHA']}/></div>
    {error ? <p role="alert">{error}</p> : data ? <CandidateDiff patch={data.patch}/> : <p>{text['docs.load']}</p>}
  </div>;
}

function CommitLink({ route, stage, hash }: { route: string; stage: 'spec' | 'design'; hash: string }) {
  const [open, show] = useState(false);
  return <>
    <button type="button" className="print-revision" aria-haspopup="dialog"
      aria-label={text[stage === 'spec' ? 'lab.inspectSpec' : 'lab.inspectDesign']} onClick={() => show(true)}>
      <GitCommitHorizontal size={15}/>{label('stage', stage)} <code>{hash.slice(0, 10)}</code>
    </button>
    {open && <Dialog className="print-inspection" heading="commit-heading" close={() => show(false)}>
      <h2 id="commit-heading">{text[stage === 'spec' ? 'lab.specCommit' : 'lab.designCommit']}</h2>
      <Commit route={route} hash={hash}/>
    </Dialog>}
  </>;
}

function Checks({ result, open }: { result: TestResult; open?: boolean }) {
  const title = result.scope === 'global' ? text['lab.completeSuite'] : result.phase === 'baseline' ? text['lab.baselineCheck'] : text['lab.candidateCheck'];
  return <details className="print-results" open={open}>
    <summary><strong className={result.outcome}>{result.outcome}</strong> {title}
      <small>{number(result.passed)}/{number(result.cases.length)} · {number(result.duration_ms)} ms</small>
    </summary>
    <div className="print-stack">
      <code>{result.command}</code>
      {result.cases.map(item => <div key={item.name} className="print-line">
        <strong className={item.outcome}>{item.outcome}</strong><small>{label('lab', 'level' + item.level[0]!.toUpperCase() + item.level.slice(1))}</small>
        <span>{item.name}</span>
      </div>)}
      <small>{text['lab.checkTree']} <code title={result.tree}>{result.tree.slice(0, 12)}</code>
        · {result.commit?.slice(0, 12) ?? text['lab.noCandidateCommit']}</small>
      <small>{result.runtime} · {instant(result.at, 'UTC')}</small>
    </div>
  </details>;
}

function Proof({ run, id }: { run: Run; id: string }) {
  const result = run.checks.find(item => item.id === id);
  return result && <Checks result={result}/>;
}

function HistoryPanel({ view, route }: { view: PrintView; route: string }) {
  const [open, select] = useState('');
  return <div className="print-stack">
    <p className="hint">{view.run?.history.length ? text['lab.historyHint'] : text['lab.emptyHistory']}</p>
    {!!view.run?.deployments?.length && <details>
      <summary>{text['deploy.attempts']}</summary>
      {view.run.deployments.map(record => <DeploymentReport key={record.id} record={record}
        pending={view.pending === 'deploy' && record.status === 'running'}/>)}
    </details>}
    {view.run?.history.map(entry => <div key={entry.run_id} className="print-history">
      <div className="print-line"><strong>{label('stage', entry.stage)}</strong><ArrowRight size={14}/>{label('stage', entry.next)}
        <small>{instant(entry.at, Intl.DateTimeFormat().resolvedOptions().timeZone)}</small></div>
      <small>{entry.actor} · {entry.outcome}
        {entry.stage === 'design' && <> · {text['lab.roleDesigner']}</>}
        {entry.context && <> · {text[entry.resumed ? 'lab.resumed' : 'lab.newContext']} <code>{entry.context.slice(0, 12)}</code></>}
      </small>
      {['merged', 'verified'].includes(entry.outcome) && <div className="print-line"><GitBranch size={15}/>
        <span>{entry.stage === 'deploy' ? 'delivery.git · main' : text['lab.main']}</span>
        <code>{entry.head}</code></div>}
      {entry.feedback && <p className={['approved', 'passed'].includes(entry.outcome) ? 'PASS' : 'print-hint'}>{entry.feedback}</p>}
      {entry.review_sha256 && <small>{text['lab.reviewerScope']}
        <code title={entry.review_sha256}>{entry.review_sha256.slice(0, 10)}</code></small>}
      {entry.artifacts && entry.stage === 'human_validation' && <details>
        <summary>{text['validation.artifacts']}</summary>
        {entry.artifacts.map(item => <div key={item.id}><code>{item.id}</code> · SHA-256 · <code>{item.sha256}</code></div>)}
      </details>}
      {entry.stage !== 'human_validation' && entry.check && view.run && <Proof run={view.run} id={entry.check}/>}
      {!view.live && entry.stage === 'dev' && entry.files?.includes('test/print.test.mjs') && <p className="print-hint">{text['lab.devFix']}</p>}
      {entry.files && <><button type="button" className="subtle" aria-expanded={open === entry.run_id}
        onClick={() => select(open === entry.run_id ? '' : entry.run_id)}>
        <GitCommitHorizontal size={17}/><code>{entry.head.slice(0, 9)}</code> {entry.title}
      </button>
      {open === entry.run_id && <Commit route={route} hash={entry.head}/>}</>}
    </div>)}
  </div>;
}

function Delivery({ view, send, busy, refresh, close }: {
  view: PrintView; send: SendCommand; busy: boolean; refresh: () => void; close: () => void;
}) {
  const { run, delivery, pending } = view;
  if (!run || !delivery) return null;
  const blocked = 'blocked' in delivery;
  const merge = run.stage === 'merge';
  const done = run.stage === 'done';
  const plan = !merge && !done && view.plan;
  const latest = run.deployments?.at(-1);
  const running = latest?.status === 'running' && !pending;
  const delivered = pending === 'deploy' && !blocked && delivery.delivered === run.head;
  const restore = pending === 'deploy' && !delivered && plan && (!('digest' in plan) || latest?.plan !== plan.digest);
  const code = (value: string) => <span className="print-line"><code>{value}</code>
    <CopyButton name={text['lab.copySHA']} value={value}/></span>;
  return <section className="print-stack print-delivery"
    aria-label={text[done ? 'lab.delivered' : merge ? 'lab.reviewMerge' : plan ? 'deploy.review' : 'lab.reviewPush']}>
    <div className="print-line">
      <strong>{text[done ? 'lab.delivered' : blocked || pending ? 'lab.blocked'
        : merge ? 'lab.readyMerge' : 'lab.applied']}</strong>
      {delivery.svg && <a href={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(delivery.svg)}
        download={run.settings.size + '-' + run.settings.margin + 'mm.svg'}>
        <Download size={15}/>{text['lab.download']}
      </a>}
    </div>
    {blocked ? <div className="print-stack" role="alert">
      {delivery.blocked}
      <button className="subtle" disabled={busy} onClick={refresh}><RefreshCw size={15}/>{text['lab.recheck']}</button>
    </div> : <>
      <p className={pending ? 'print-hint' : ''}>{text[pending ? 'lab.pending' :
        done ? 'lab.finished' : merge ? 'lab.mergeSummary' : plan ? 'deploy.description' : 'lab.pushSummary']}</p>
      <div className="print-stack">
        {merge ? <small>{text['lab.main']}</small> : <small>{text['lab.pushTarget']} · main</small>}
        {merge ? code(run.base) : <div className="print-line">
          <code>{delivery.destination}</code><CopyButton name={text['lab.copyPath']} value={delivery.destination}/>
        </div>}
        {!merge && !done && <small>{text['lab.previous']} · {delivery.delivered?.slice(0, 12) ?? text['lab.noPush']}</small>}
        <small>{text[merge ? 'lab.to' : 'lab.main']}</small>{code(run.head)}
        {merge && <CandidateDiff patch={delivery.patch} name={text['lab.showPatch']}/>}
        {merge && !view.live && !pending && !run.simplified && <div className="print-revise">
          <small>{text['lab.simplifyHint']}</small>
          <button type="button" className="subtle" disabled={busy} onClick={() => send('revise')}>
            {text['lab.simplify']}
          </button>
        </div>}
      </div>
      {latest && <DeploymentReport record={latest} pending={pending === 'deploy'}/>}
      {plan && !running && !delivered && <DeploymentPlan plan={plan} reload={refresh} busy={busy}/>}
      {restore && <p role="alert">{text['deploy.restore']}</p>}
      {!done && !running && !restore && (delivered || !(plan && 'blocked' in plan)) && <div className="print-stack print-confirm">
        <small>{text[delivered ? 'deploy.confirmReceipt' : merge ? 'lab.afterMerge' : plan ? 'deploy.after' : 'lab.afterPush']}</small>
        <div className="print-line">
          {!pending && <button className="subtle" disabled={busy} onClick={close}>{text['board.cancel']}</button>}
          <button type="button" className="primary" disabled={busy}
            onClick={() => send(pending ? 'reconcile' : merge ? 'merge' : 'deploy')}>
            <CheckCheck size={17}/>{text[pending ? 'lab.reconcile' : merge ? 'lab.mergeNow' : plan ? 'deploy.run' : 'lab.pushNow']}
          </button>
        </div>
      </div>}
    </>}
  </section>;
}

function Design({ run, send, busy, onDirty }: {
  run: Run; send: SendCommand; busy: boolean; onDirty: (dirty: boolean) => void;
}) {
  const [field, select] = useState<keyof Descriptions>('contract');
  const [edit, set] = useState<{ value: string; previous: string }>();
  const current = run.descriptions[field];
  const dirty = edit !== undefined && edit.value !== current;
  const stale = dirty && edit.previous !== current;
  function change(value?: string) {
    set(value === undefined ? undefined : { value, previous: edit?.previous ?? current });
    onDirty(value !== undefined && value !== current);
  }
  const block = (name: keyof Descriptions, id: string) => <button type="button" disabled={dirty}
    aria-pressed={field === name} aria-label={id} onClick={() => { select(name); change(); }}>
    <small>{id}</small>{label('lab', name)}</button>;
  const [check, show] = useState(false);
  return <div className="print-stack">
    <div className="print-line"><Network size={18}/><h3>{text['lab.technical']}</h3>
      <small>{text['lab.impactSource']} · layout.mjs</small></div>
    <p>{text['lab.impact']} {run.settings.margin > run.original.margin ? text['lab.increased'] :
      run.settings.margin < run.original.margin ? text['lab.decreased'] : null}</p>
    <div className="print-diagram">
      {block('settings', 'BLK-SET')}{block('contract', 'IF-PAGE')}{block('renderer', 'BLK-OUT')}
      <button type="button" aria-expanded={check} aria-label="IF-CHECK" onClick={() => show(!check)}>
        <small>IF-CHECK</small><ArrowRight size={20}/></button>
      {block('validator', 'BLK-VAL')}
    </div>
    {check && <p className="hint">IF-CHECK · <code>validate(margin)</code> · {text['lab.errorBehavior']}</p>}
    <div className="print-edit">
      <label>{label('lab', field)}<textarea aria-label={text['lab.edit']} rows={2} maxLength={500}
        value={edit?.value ?? current} onChange={event => change(event.target.value)} disabled={busy}/></label>
      <div className="print-line">
        {stale && <span role="alert">{text['lab.staleInput']}</span>}
        {dirty ? <><button className="subtle" disabled={busy} onClick={() => change()}>{text['lab.dismiss']}</button>
          <button className="subtle" disabled={busy || stale || !edit.value.trim()} onClick={async () => {
            if (await send('editDesign', { field, value: edit.value })) change();
          }}><Check size={15}/>{text['lab.save']}</button></> : <small>{text['lab.archHint']}</small>}
      </div>
    </div>
  </div>;
}

function CodeWindow({ patch, head }: { patch: string; head: string }) {
  const [blocked, fallback] = useState(false);
  const changes = patch.split(/(?=^diff --git )/m).filter(part => /^diff --git a\/(layout\.mjs|test\/print\.test\.mjs) /m.test(part)).join('');
  function open() {
    const popup = window.open('about:blank', '_blank', 'popup,width=1000,height=780');
    if (!popup) return fallback(true);
    popup.opener = null;
    const doc = popup.document;
    doc.documentElement.lang = document.documentElement.lang;
    doc.title = text['agents.snapshot'] + ' · ' + head.slice(0, 10);
    for (const sheet of document.querySelectorAll('link[rel=stylesheet]')) doc.head.append(sheet.cloneNode(true));
    doc.body.className = 'code-window';
    const title = doc.createElement('h2');
    title.textContent = doc.title;
    const diff = doc.createElement('pre');
    for (const line of changes.split('\n')) {
      const row = doc.createElement('span');
      row.className = line.startsWith('+') ? 'addition' : line.startsWith('-') ? 'deletion' : '';
      row.textContent = line + '\n';
      diff.append(row);
    }
    doc.body.append(title, diff);
  }
  if (!changes) return null;
  return <>
    <button className="subtle" type="button" onClick={open}><FileDiff size={15}/>{text['agents.code']}</button>
    {blocked && <Dialog className="print-inspection" heading="code-heading" close={() => fallback(false)}>
      <h2 id="code-heading">{text['agents.snapshot']}</h2><CandidateDiff patch={changes}/>
    </Dialog>}
  </>;
}

function Activity({ view, busy, send }: { view: PrintView; busy: boolean; send: SendCommand }) {
  const attempt = view.run?.live?.attempts.at(-1);
  const current = view.activity;
  const phase = !current || current === 'connecting' ? text['agents.connecting']
    : current === 'checking' ? text['agents.checking'] : label('turn', current);
  if (!attempt || attempt.status !== 'running') return null;
  return <div className="print-next agent-activity" role="status">
    <Bot size={18}/><small><strong>{actors['agent:' + attempt.role]}</strong>{attempt.model} · {phase}</small>
    {current && current !== 'checking' && <button className="subtle" disabled={busy || current === 'cancelling'}
      onClick={() => send('stop')}>{text['agents.stop']}</button>}
  </div>;
}

function Attempts({ run }: { run: Run }) {
  const labels = {
    running: text['agents.active'], completed: text['agents.complete'], cancelled: text['agents.cancelled'],
    interrupted: text['agents.interrupted'], failed: text['agents.failed']
  };
  return run.live && <details>
    <summary>{text['agents.overview']} · {run.live.attempts.length}</summary>
    {run.live.attempts.map(a => <div className="print-line" key={a.id}>
      <strong>{actors['agent:' + a.role]}</strong><code>{a.model}</code>
      <small>{labels[a.status]} · {text[a.resumed ? 'lab.resumed' : 'lab.newContext']} · {instant(a.started, 'UTC')}</small>
    </div>)}
  </details>;
}

const actors: Record<string, string> = {
  'agent:analyst': text['lab.roleAnalyst'], 'agent:designer': text['lab.roleDesigner'],
  'agent:developer': text['lab.roleDeveloper'], 'agent:test-author': text['lab.roleTester'],
  'agent:reviewer': text['lab.roleReviewer'], 'local:owner': text['lab.roleUser'], 'worker:print': text['lab.roleWorker']
};

function DecisionCommit({ route, hash }: { route: string; hash: string }) {
  const [open, show] = useState(false);
  const title = useId();
  return <>
    <button type="button" className="subtle decision-commit" aria-haspopup="dialog"
      aria-label={text['ticket.viewApprovedCommit']} onClick={() => show(true)}>
      <GitCommitHorizontal size={15}/>{text['ticket.viewApprovedCommit']}<code>{hash.slice(0, 10)}</code>
    </button>
    {open && <Dialog className="print-inspection" heading={title} close={() => show(false)}>
      <h2 id={title}>{text['ticket.viewApprovedCommit']}</h2><Commit route={route} hash={hash}/>
    </Dialog>}
  </>;
}

function Discussion({ view, route, send, busy, saving, readError, onDirty, asking, permission, children }: {
  saving: boolean; readError: boolean; asking: number;
  view: PrintView; route: string; send: SendCommand; busy: boolean;
  onDirty: (dirty: boolean) => void; permission?: ReactNode; children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const follow = useRef(true);
  const extent = useRef({ width: 0, height: 0 });
  const [draft, set] = useState('');
  const [note, internal] = useState(false);
  const designer = view.live && view.stage === 'design';
  const validating = view.stage === 'human_validation';
  const developer = validating || (view.live && view.stage === 'merge');
  useLayoutEffect(() => {
    if (asking) {
      internal(false);
      // On phones, switching back from Ticket info first has to reveal the field.
      if (input.current?.getClientRects().length) return input.current.focus();
      const frame = requestAnimationFrame(() => input.current?.focus());
      return () => cancelAnimationFrame(frame);
    }
  }, [asking]);
  const live = view.run?.live;
  const epic = view.epic_proposal;
  const epicMessage = epic && view.messages.slice().reverse().find(message =>
    message.stage === view.stage && message.author.startsWith('agent:') && message.text === epic.summary);
  const chat = (view.stage === 'spec' || designer || developer) && (!!view.run?.discussion || !!permission);
  const toAgent = chat && !note;
  const running = live?.attempts.at(-1)?.status === 'running';
  const [waiting, queue] = useState('');
  const [changed, warn] = useState(false);
  const awaitingPermission = toAgent && !!permission;
  const disabled = saving || readError || !draft.trim() || awaitingPermission ||
    (toAgent && (!!live?.needsGrant || !!live?.queued || !!view.run?.blocked));
  // A note changes the record revision without changing the addressee or the question.
  const target = () => JSON.stringify([view.stage, toAgent, awaitingPermission, view.run?.head, view.run?.question, live?.needsGrant,
    live?.attempts.at(-1)?.id, running, view.changes.map(c => c.after)]);
  useLayoutEffect(() => {
    const current = box.current!;
    function latest() {
      extent.current = { width: current.clientWidth, height: current.clientHeight };
      if (follow.current) current.scrollTop = current.scrollHeight;
    }
    latest();
    const observer = new ResizeObserver(latest);
    observer.observe(current);
    return () => observer.disconnect();
  }, [view.messages.length, note]);
  function change(value: string) {
    queue('');
    warn(false);
    set(value);
    onDirty(!!value.trim());
  }
  function submit() {
    if (disabled || waiting) return;
    warn(false);
    if (busy) queue(target());
    else void post();
  }
  useLayoutEffect(() => {
    if (!waiting || (busy && !readError)) return;
    queue('');
    if (readError) return;
    if (disabled || waiting !== target()) warn(true);
    else void post();
  });
  async function post() {
    follow.current = true;
    if (await send(toAgent ? 'message' : 'note', { text: draft })) {
      change('');
      input.current?.focus();
    }
  }
  return <section className="print-discussion">
    <div ref={box} className="print-thread" role="log" tabIndex={0} aria-label={text['lab.activity']}
      onScroll={e => {
        const node = e.currentTarget;
        // Reflow can fire a scroll before ResizeObserver restores the reading position.
        if (node.clientWidth !== extent.current.width || node.clientHeight !== extent.current.height) return;
        follow.current = node.scrollHeight - node.clientHeight - node.scrollTop < 48;
      }}>
      {view.messages.map((m, index) => {
        if (m.kind === 'stage_entry') return <StageDivider key={m.id} stage={m.stage}/>;
        const boundary = view.messages[index - 1]?.stage !== m.stage;
        const commit = view.decisions[m.id];
        const decision = !!commit || m.kind === 'decision';
        return <Fragment key={m.id}>
          {boundary && <StageDivider stage={m.stage}/>}
          <article className={decision ? 'print-decision' : m.author === 'local:owner' ? 'by-owner' : ''}>
          <small>{decision && <Check size={16}/>}
            {m.author.startsWith('agent:') && <Bot size={16}/>}<strong>{decision ? text['ticket.decisionApproved'] : actors[m.author] ?? m.author}</strong>
            <span>{label('stage', m.stage)}</span>
            <time dateTime={m.at} title={instant(m.at, Intl.DateTimeFormat().resolvedOptions().timeZone)}>{'#' + m.sequence}</time></small>
          <p>{m.text}</p>
          {epic && m.id === epicMessage?.id && <EpicOutline>{epic.children}</EpicOutline>}
          {commit && <DecisionCommit route={route} hash={commit}/>}
          </article>
        </Fragment>;
      })}
      {view.run && !view.tracking && view.messages.at(-1)?.stage !== view.stage && <StageDivider stage={view.stage}/>}
      {view.tracking && <article className="print-decision">
        <small><Check size={16}/><strong>{text['ticket.decisionApproved']}</strong></small>
        <p>{text['epic.approved']}</p>
      </article>}
    </div>
    {children}
    {permission}
    {view.run && !view.tracking && !view.pending && !['done', 'abandoned'].includes(view.stage) && (chat || note || draft ? <div className="print-compose">
      <textarea ref={input} rows={2} maxLength={1000} value={draft} readOnly={saving || awaitingPermission}
        aria-describedby={awaitingPermission ? 'ticket-agent-permission' : undefined}
        aria-label={text[!toAgent ? 'lab.noteLabel' : developer ? 'agents.developer' : designer ? 'agents.designer' : 'lab.sendLabel']}
        placeholder={text[!toAgent ? 'lab.noteLabel' : validating ? 'validation.question' : developer ? 'agents.rework' : 'lab.sendTip']}
        onChange={event => change(event.target.value)} onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void submit(); }
        }}/>
      {waiting && <small role="status">{text['chat.waiting']}</small>}
      {changed && <small role="alert">{text['chat.changed']}</small>}
      {!toAgent && <small>{text['lab.notice']}</small>}
      {toAgent && running && <small>{text[live?.queued ? 'agents.queued' : 'agents.running']}</small>}
      <div className="print-line">
        <button type="button" disabled={busy || !!draft} onClick={() => internal(!note)}>
          {note && chat ? <Bot size={15}/> : <NotebookPen size={15}/>}
          {text[note ? chat ? developer ? 'lab.roleDeveloper' : designer ? 'lab.roleDesigner' : 'lab.roleAnalyst' : 'board.cancel' : 'lab.note']}
        </button>
        <button type="button" title={text['lab.sendKey']} className={toAgent ? 'primary' : 'subtle'} disabled={disabled || !!waiting} onClick={submit}>
          <Send size={15}/>{text[!toAgent ? 'lab.noteButton' : validating ? 'validation.askChat' : developer ? 'agents.feedback' : designer ? 'agents.sendDesign' : 'lab.send']}
        </button>
      </div>
    </div> : <button className="print-note" type="button" onClick={() => internal(true)}>
      <NotebookPen size={15}/>{text['lab.note']}</button>)}
  </section>;
}

function Details({ ticket, view, route, exercise, practice }: {
  ticket: ViewerCard; view: PrintView; route: string; exercise: Run['exercise']; practice: (exercise: Run['exercise']) => void;
}) {
  const { run } = view;
  const { size, margin } = run?.settings ?? view.baseline;
  const [width, height] = view.dimensions[size];
  const ruler = (x: number, y: number) => number(x) + ' × ' + number(y) + ' mm';
  return <div className="print-stack">
    <div className="print-line"><TypeMark type={ticket.type}/><code>{ticket.id}</code>
      <CopyButton name={text['board.copyId']} value={ticket.id}/></div>
    {view.workspace && <div className="print-stack">
      <strong>{text['lab.workspace']}</strong><code>{ticket.source.work_branch}</code>
      <div className="print-line"><code>{view.workspace}</code><CopyButton value={view.workspace} name={text['lab.copyPath']}/></div>
    </div>}
    <div className="print-line"><small>{text['lab.requirements']}</small><code>REQ-PAPER-001</code><code>REQ-MARGIN-001</code></div>
    {!view.live && <div className="print-line">
      <strong>{text[!run ? 'lab.initial' : view.delivery ? 'lab.localResult' : 'lab.proposal']}</strong>
      {size} · {number(margin)} mm
      <small>{text['lab.paper']} · {ruler(width, height)}</small>
      <small>{text['lab.area']} · {ruler(width - 2 * margin, height - 2 * margin)}</small>
    </div>}
    {!run ? !view.live && <>
      <label>{text['lab.cases']}<select aria-label={text['lab.cases']} value={exercise}
        onChange={event => practice(event.target.value as Run['exercise'])}>
        {view.exercises.map(option => <option key={option} value={option}>{label('lab', option)}</option>)}
      </select></label>
      <small>{label('lab', exercise + 'Hint')}</small>
    </> : <>
      {run.exercise !== 'standard' && <small>{text['lab.testChoice']} · {label('lab', run.exercise)}</small>}
      <div className="print-line">
        {run.spec && <CommitLink route={route} stage="spec" hash={run.spec}/>}
        {run.design && <CommitLink route={route} stage="design" hash={run.design}/>}
      </div>
      {view.validationPatch && <CodeWindow patch={view.validationPatch} head={run.head}/>}
      {(view.validationPatch || (view.delivery && !('blocked' in view.delivery))) && <div className="print-verified">
        <strong><Check size={15}/>{text['lab.checkPass']}</strong>
        <strong><Check size={15}/>{text['lab.newReview']}</strong>
        <strong><Check size={15}/>{text['lab.globalPass']}</strong>
      </div>}
      <Attempts run={run}/>
      <HistoryPanel view={view} route={route}/>
    </>}
  </div>;
}

function Proposal({ snapshot, view, send, busy, unsent }: {
  snapshot: PrintView; view: PrintView; send: SendCommand; busy: boolean; unsent: boolean;
}) {
  const [dirty, editing] = useState(false);
  const [full, expand] = useState(true);
  const spec = snapshot.stage === 'spec';
  const stale = snapshot.run?.live?.attempts.at(-1)?.id !== view.run?.live?.attempts.at(-1)?.id ||
    snapshot.stage !== view.stage || snapshot.run?.head !== view.run?.head ||
    JSON.stringify(snapshot.changes) !== JSON.stringify(view.changes);
  return <>
    {stale && <p role="alert">{text['lab.outdatedDiff']}</p>}
    {snapshot.changes.map(change => <section key={change.path} className="print-stack">
      <div className="print-line"><code>{change.path}</code>
        <button className="subtle" aria-expanded={full} onClick={() => expand(!full)}>{text[full ? 'lab.compact' : 'lab.full']}</button>
      </div>
      <CandidateDiff patch={full ? change.patch : change.patch.split('\n').filter(line => /^[+-]/.test(line)).join('\n')}
        name={text['lab.diff']}/>
    </section>)}
    {!spec && !view.live && snapshot.run && <Design run={snapshot.run} send={send} busy={busy || stale} onDirty={editing}/>}
    <div className="print-approval">
      <small>{unsent ? text['lab.unsent'] : view.live ? text[spec ? 'agents.nextDesign' : 'agents.automatic'] :
        text[spec ? 'lab.specNext' : 'lab.nextTests']}</small>
      <button className="primary" type="button" disabled={busy || stale || dirty || unsent}
        onClick={() => send(spec ? 'approveSpec' : 'approveDesign')}>
        <CheckCheck size={18}/>{text[spec ? 'lab.confirmSpec' : 'lab.confirmDesign']}
      </button>
    </div>
  </>;
}

function PrintInfo({ ticket, view, route, compare }: {
  ticket: ViewerCard; view: PrintView; route: string; compare: () => void;
}) {
  const [hash, inspect] = useState('');
  const [checks, results] = useState(false);
  const { run, architecture } = view;
  const commits = run?.history.filter(entry => entry.files) ?? [];
  const answers = view.messages.filter(m => run?.spec_answers?.includes(m.id));
  const evidence = (!!view.demonstration || !!run?.checks.length) && <div className="ticket-evidence">
    {view.demonstration && <button className="subtle" aria-haspopup="dialog" type="button" onClick={compare}>
      <Play size={15}/>{text['ticket.comparison']}</button>}
    {!!run?.checks.length && <button className="subtle" aria-haspopup="dialog" type="button" onClick={() => results(true)}>
      <CheckCheck size={16}/>{text['ticket.results']}</button>}
  </div>;
  return <TicketInfo ticket={ticket} version={view.version} answers={answers}
    page={view.document && { ...view.document, approved: !!run?.spec && run.spec === view.document.commit }}
    model={architecture && { ...architecture, proposed: !architecture.commit }} evidence={evidence}
    commits={!!commits.length && commits.map(entry => <CommitRow key={entry.run_id} hash={entry.head}
      title={entry.title ?? label('stage', entry.stage)} open={() => inspect(entry.head)}/>)}>
    {hash && <Dialog className="print-inspection" heading="commit-heading" close={() => inspect('')}>
      <h2 id="commit-heading">{text['trace.diff']}</h2><Commit route={route} hash={hash}/>
    </Dialog>}
    {checks && <Dialog className="print-inspection" heading="checks-heading" close={() => results(false)}>
      <h2 id="checks-heading">{text['ticket.results']}</h2>
      {run?.checks.slice().reverse().map((result, index) => <Checks key={result.id} result={result} open={!index}/>)}
    </Dialog>}
  </TicketInfo>;
}

export default function PrintTicket({ ticket, linked, openTicket, openAgents, access, showRoute, close, refresh, activity }: Props) {
  const [exercise, practice] = useState<Run['exercise']>('standard');
  const [panel, show] = useState<{ kind: 'details' | 'proposal' | 'delivery' | 'validation' | 'epic'; snapshot: PrintView }>();
  const dismiss = () => show(undefined);
  const review = useRef<HTMLButtonElement>(null);
  const history = useRef<HTMLButtonElement>(null);
  const inspecting = useRef(false);
  useLayoutEffect(() => {
    // A remote edit can replace the opener while the browser is showing the old diff.
    if (!panel && inspecting.current && document.activeElement === document.body) {
      const current = review.current;
      (current && !current.disabled ? current : history.current)?.focus();
    }
    inspecting.current = panel?.kind === 'proposal' || panel?.kind === 'validation';
  }, [panel]);
  const [error, fail] = useState('');
  const [saving, save] = useState(false);
  const [savedSequence, rememberSave] = useState(0);
  const [asking, ask] = useState(0);
  const [unsent, drafting] = useState(false);
  const [read, reload] = useState(0);
  const attempt = useRef({ key: '', value: '' });
  const route = 'tickets/' + ticket.id + '/workflow-run';
  const state = useRead<PrintView>(access ? route : undefined, ticket.revision + ':' + ticket.status + ':' + activity + ':' + read, true);
  const view = state.data;
  const run = view?.run;
  const busy = saving || state.loading || !!state.error || (!view?.pending && view?.stage !== ticket.stage);
  const send: SendCommand = async (action, fields = {}) => {
    if (busy || !view || !access) return false;
    const body = { action, ...fields };
    const value = JSON.stringify([view.revision, body]);
    if (value !== attempt.current.value) attempt.current = { value, key: crypto.randomUUID() };
    save(true);
    fail('');
    try {
      const saved = await request<{ sequence?: number }>(route, { body, revision: view.revision, id: attempt.current.key },
        action === 'deploy' ? 120000 : undefined);
      if (saved.sequence !== undefined) rememberSave(saved.sequence);
      await refresh();
      dismiss();
      if (action === 'approveEpic') close();
      return true;
    } catch (e) {
      fail((e as Error).message);
      reload(n => n + 1);
      void refresh().catch(() => {});
      return false;
    } finally { save(false); }
  };
  const problem = !access ? text['lab.noAccess'] : error || state.error;
  const warning = problem && <div role="alert" className="print-line">{problem}
    {access && <button className="subtle" onClick={() => { fail(''); reload(n => n + 1); void refresh(); }}><RefreshCw size={15}/>{text['lab.fresh']}</button>}
  </div>;
  const merge = view?.stage === 'merge';
  const deliveryTitle = text[view?.stage === 'done' ? 'lab.delivered' : merge ? 'lab.reviewMerge' : view?.plan ? 'deploy.review' : 'lab.reviewPush'];
  const refreshInspection = async () => {
    save(true);
    fail('');
    try {
      const snapshot = await request<PrintView>(route);
      show(current => current?.kind === 'delivery' ? { ...current, snapshot } : current);
      reload(n => n + 1);
    } catch (e) { fail((e as Error).message); }
    finally { save(false); }
  };
  const needsAttention = !view?.pending && (run?.blocked || view?.fault);
  const working = run?.live?.attempts.at(-1)?.status === 'running';
  const accessNeeded = run?.live && !view?.fault && !working && !run.exhausted && (run.live.needsGrant || !run.discussion);
  const autoStart = !!view && !showRoute && !view.tracking && view.stage !== 'abandoned' && !view.pending && !view.fault &&
    (!!(accessNeeded && view.project_access && (!run?.blocked || run.live?.needsGrant)) ||
      (!view.live && run?.stage === 'spec' && !run.discussion));
  const resumed = useRef('');
  useEffect(() => {
    if (!view || busy || !autoStart || resumed.current === view.revision) return;
    resumed.current = view.revision;
    void send('discuss');
  }, [view?.revision, busy, autoStart]);
  if (showRoute) return <Dialog className="print-inspection" close={close}>
    <h2 id="dialog-heading">{text['lab.workflow']}</h2>
    {warning}
    {view && <Route view={view}/>}
  </Dialog>;
  const permission = view?.stage !== 'abandoned' && !view?.pending && accessNeeded && !view?.project_access && run ?
    <section className="print-next print-permission" aria-label={text['ticket.agentPermissions']}>
      <small id="ticket-agent-permission">{text['projectAccess.missing']}</small>
      <button type="button" className="primary" onClick={openAgents}>
        <Bot size={16}/>{text['projectAccess.open']}
      </button>
    </section> : undefined;
  const validating = run?.stage === 'human_validation';
  const automatic = run && !['spec', 'design', 'merge', 'deploy', 'done'].includes(run.stage) && (!validating || run.live?.pending);
  const detailsTitle = text[run ? 'lab.history' : 'chat.details'];
  return <Dialog className="print-ticket ticket-window" close={close}>
    <div className="print-heading" data-epic-color={ticket.epic?.color}>
      <div className="print-line">
        <TypeMark type={ticket.kind === 'epic' ? 'epic' : ticket.type}/>
        <TicketStage stage={ticket.stage} stages={view?.stages.map(item => item.id)}/>
        <TicketReference id={ticket.id}/>
        <span className="print-tag">{ticket.priority}</span>
        <EpicTag epic={ticket.epic}/>
        {view && access && <AbandonTicket ticket={ticket} refresh={refresh} disabled={saving || working || !!view.pending}/>}
        {view && <button ref={history} className="icon" aria-label={detailsTitle} title={detailsTitle} aria-haspopup="dialog"
          onClick={() => show({ kind: 'details', snapshot: view })}>
          {run ? <History size={18}/> : <MoreHorizontal size={19}/>}
        </button>}
      </div>
      <h2 id="dialog-heading" title={ticket.title}>{ticket.title}</h2>
    </div>
    {!panel && warning}
    {!view && !problem && <p role="status">{text['docs.load']}</p>}
    {view && <TicketPanes status={ticket.status} asking={asking}
      agent={view.agent} context={<PrintInfo ticket={ticket} view={view} route={route}
        compare={() => show({ kind: 'validation', snapshot: view })}/>}>
      {!!linked.length && <section className="print-stack">
        <h3>{text['epic.children']}</h3>
        {linked.map(child => <button key={child.id} className="subtle" onClick={() => openTicket(child.id)}>{child.title}</button>)}
      </section>}
      <Discussion view={view} route={route} send={send} busy={busy} saving={saving} readError={!!state.error} onDirty={drafting} asking={asking} permission={permission}>
      {view.stage !== 'abandoned' && !view.tracking && <>
      {!run && !!view.entry.blockers.length && <div className="print-next">
        <strong>{text['epic.waiting']}</strong>
        <div className="print-stack">{view.entry.blockers.map(item =>
          <button key={item.id} className="subtle" onClick={() => openTicket(item.id)}>{item.title}</button>)}</div>
      </div>}
      {!run && !view.entry.blockers.length && <div className="print-next">
        <small>{text[view.entry.direct ? 'epic.startHint' : view.live ? 'agents.initialBranch' : 'lab.startInfo']}</small>
        <button type="button" className="primary" disabled={busy} onClick={() => send('start', { exercise, auto_discuss: true })}>
          {text[view.entry.direct ? 'epic.startArchitecture' : 'clarify.start']}<ArrowRight size={17}/>
        </button>
      </div>}
      {needsAttention && <div role="alert" className="print-next">
        <strong>{text['lab.blocked']}</strong>{needsAttention}
        {run?.exhausted ? <p>{text['lab.newTicket']}</p> : !accessNeeded &&
          <button className="subtle" disabled={busy} onClick={() => send('retry')}>
            {text[view.live && run?.live?.pending ? 'agents.retry' : 'lab.retryWorker']}
          </button>}
      </div>}
      {view.live && <Activity view={view} busy={busy} send={send}/>}
      {autoStart && <div className="print-next" role="status">{text[view.live ? 'ticket.autoDiscussion' : 'ticket.autoOffline']}</div>}
      {view.epic_proposal && <div className="print-next">
        <small>{text[run?.epic_architecture ? 'epic.architectureHint' : 'epic.reviewHint']}</small>
        <button type="button" className="subtle" disabled={busy} aria-haspopup="dialog"
          onClick={() => show({ kind: 'epic', snapshot: view })}>{text['epic.review']}</button>
      </div>}
      {view.stage === ticket.stage && !!view.changes.length && <div className="print-next">
        <small>{text[view.stage === 'spec' ? 'lab.proposedSpec' : 'lab.proposedDesign']}</small>
        {/* Keep focus during background reads, but never reopen a snapshot older than our own save. */}
        <button ref={review} type="button" className="subtle" disabled={saving || (run?.sequence ?? 0) < savedSequence}
          aria-haspopup="dialog" onClick={() => show({ kind: 'proposal', snapshot: view })}>
          <FileDiff size={16}/>{text['lab.reviewDiff']}
        </button>
      </div>}
      {automatic && !working && !accessNeeded && !needsAttention && <div className="print-next" role="status">
        <Bot size={16}/><small>{text[view.stage === 'global_test' ? 'agents.runningTests' : 'lab.awaitingWorker']}</small></div>}
      {validating && !!run.showcase?.steps.length && !needsAttention && !accessNeeded && !run.live?.pending &&
        view.stage === ticket.stage && <div className="print-next">
          <small>{view.demonstration && 'blocked' in view.demonstration ? view.demonstration.blocked : text['validation.teaser']}</small>
          <button ref={review} className="primary" type="button" aria-haspopup="dialog"
            disabled={saving || run.sequence < savedSequence} onClick={() => show({ kind: 'validation', snapshot: view })}>
            <Play size={16}/>{text['validation.review']}</button>
        </div>}
      {view.delivery && <div className="print-next">
        <small>{text['blocked' in view.delivery ? 'lab.blocked' : view.pending ? 'lab.pending' :
          merge ? 'lab.readyMerge' : run?.stage === 'deploy' ? view.plan ? 'deploy.open' : 'lab.applied' : 'lab.finished']}</small>
        {run && <CodeWindow patch={view.delivery.patch} head={run.head}/>}
        <button className="subtle" type="button" disabled={busy} aria-haspopup="dialog" onClick={() => show({ kind: 'delivery', snapshot: view })}>
          {merge ? <GitMerge size={17}/> : <GitBranch size={17}/>}{deliveryTitle}
        </button>
      </div>}
      </>}
      </Discussion>
    </TicketPanes>}
    {view && panel && <Dialog className="print-inspection" heading="inspection-heading" close={dismiss}>
      <h2 id="inspection-heading">{panel.kind === 'epic' ? text['epic.review'] : panel.kind === 'validation' ? text['stage.human_validation'] : panel.kind === 'details' ? detailsTitle : panel.kind === 'delivery' ? deliveryTitle :
        text[panel.snapshot.stage === 'spec' ? 'lab.proposedSpec' : 'lab.proposedDesign']}</h2>
      {warning}
      {panel.kind === 'details' && view.demonstration && view.stage !== 'human_validation' &&
        <button className="subtle" onClick={() => show({ kind: 'validation', snapshot: view })}>{text['validation.proof']}</button>}
      {panel.kind === 'validation' && (panel.snapshot.revision !== view.revision ?
        <p role="alert">{text['validation.changed']}</p> :
        <Validation view={view} route={route} busy={busy} unsent={unsent} send={send}
          ask={() => { dismiss(); ask(n => n + 1); }}/>)}
      {panel.kind === 'details' && <Details ticket={ticket} view={view} route={route} exercise={exercise} practice={practice}/>}
      {panel.kind === 'epic' && (panel.snapshot.revision !== view.revision || !panel.snapshot.epic_proposal ?
        <p role="alert">{text['lab.outdatedDiff']}</p> : <EpicPlanForm id={ticket.id} proposal={panel.snapshot.epic_proposal}
          architecture={run?.epic_architecture?.color} target={ticket.target_version} busy={busy || unsent} cancel={dismiss}
          approve={(children, color) => send(run?.epic_architecture ? 'approveEpic' : 'reviewEpic', { children, color })}/>)}
      {panel.kind === 'proposal' && <Proposal snapshot={panel.snapshot} view={view} send={send} busy={busy || !!accessNeeded} unsent={unsent}/>}
      {panel.kind === 'delivery' && (panel.snapshot.revision !== view.revision &&
        run?.deployments?.at(-1)?.status !== 'running' ? <div className="print-stack">
          <p role="alert">{text[view.plan && view.stage === 'deploy' ? 'error.printPlanChanged' : 'lab.outdatedDiff']}</p>
          {view.plan && <button className="subtle" disabled={busy} onClick={refreshInspection}>{text['deploy.reload']}</button>}
        </div> : <Delivery view={view} send={send} busy={busy || unsent} refresh={refreshInspection} close={dismiss}/>)}
    </Dialog>}
  </Dialog>;
}
