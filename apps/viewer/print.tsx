import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Bot, Check, CheckCheck, Download, FileDiff, FileText, GitBranch, GitMerge,
  GitCommitHorizontal, Hand, History, MessagesSquare, Network, NotebookPen, Play, RefreshCw, Send, Workflow } from 'lucide-react';
import type { ViewerCard } from '../../packages/core/inbox.js';
import type { TestResult } from '../../packages/core/print/checks.js';
import type { PrintView } from '../../packages/core/print/worker.js';
import type { Descriptions, Settings } from '../../packages/core/print/documents.js';
import { request } from './api.js';
import { CandidateDiff } from './integration.js';
import { instant, number, text } from './language.js';
import { CopyButton, Dialog, label, shortId, TypeMark } from './shared.js';
import { useRead } from './use-read.js';

type Run = NonNullable<PrintView['run']>;
type SendCommand = (action: string, fields?: Record<string, unknown>) => Promise<boolean>;
type Props = {
  ticket: ViewerCard; showRoute?: boolean; access?: boolean; close: () => void; refresh: () => Promise<void>;
};
type Tab = 'stage' | 'history' | 'workflow';

function PagePreview({ view, settings, title }: { view: PrintView; settings: Settings; title: string }) {
  const { size, margin } = settings;
  const [width, height] = view.dimensions[size];
  const innerWidth = width - 2 * margin, innerHeight = height - 2 * margin;
  const ruler = (x: number, y: number) => number(x) + ' × ' + number(y) + ' mm';
  return <section className="print-preview" aria-label={text['lab.preview']}>
    <div className="paper">
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <rect width={width} height={height} fill="white"/>
        <rect x={margin} y={margin} width={innerWidth} height={innerHeight} fill="#e1f3eb"
          stroke="#238568" strokeWidth="1.6" strokeDasharray="5 4"/>
        <path d={`M0 ${height / 2}h${margin} M${margin} ${height / 2 - 5}v10`} stroke="#af6520" strokeWidth="2"/>
        <text x="50%" y="52%" textAnchor="middle" fill="#086c57" fontSize="18" fontWeight="650">{size}</text>
      </svg>
    </div>
    <div><small>{title}</small>
      <strong>{size} <span>·</span> {number(margin)} mm</strong>
      <dl><dt>{text['lab.paper']}</dt><dd>{ruler(width, height)}</dd>
        <dt>{text['lab.area']}</dt><dd>{ruler(innerWidth, innerHeight)}</dd></dl>
    </div>
  </section>;
}

function StageStrip({ view }: { view: PrintView }) {
  const here = useRef<HTMLLIElement>(null);
  useEffect(() => { here.current?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [view.stage]);
  const active = view.stages.findIndex(s => s.id === view.stage);
  return <ol className="print-progress" aria-label={text['lab.summary']}>
    {view.stages.map((s, i) => <li key={s.id} ref={i === active ? here : null} aria-current={i === active ? 'step' : undefined}
      className={i < active ? 'past' : ''}>
      {i < active ? <Check size={13}/> : <span>{i + 1}</span>}{label('stage', s.id)}
    </li>)}
  </ol>;
}

function Route({ view }: { view: PrintView }) {
  return <div className="print-stack">
    <p>{text['lab.readonly']} {text['lab.localOnly']}</p>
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

function ProposalLink({ view }: { view: PrintView }) {
  const [snapshot, show] = useState<Pick<PrintView, 'stage' | 'changes'>>();
  return <>
    <button type="button" className="subtle" aria-haspopup="dialog" onClick={() => show({ stage: view.stage, changes: view.changes })}>
      <FileDiff size={16}/>{text['lab.reviewDiff']}
    </button>
    {snapshot && <Dialog className="print-inspection" heading="proposal-heading" close={() => show(undefined)}>
      <h2 id="proposal-heading">{text[snapshot.stage === 'spec' ? 'lab.proposedSpec' : 'lab.proposedDesign']}</h2>
      {JSON.stringify(snapshot.changes) !== JSON.stringify(view.changes) && <p role="alert">{text['lab.outdatedDiff']}</p>}
      {snapshot.changes.map(change => <section key={change.path} className="print-stack">
        <code>{change.path}</code>
        <CandidateDiff patch={change.patch} name={text['lab.diff']}/>
      </section>)}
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
      {entry.check && view.run && <Proof run={view.run} id={entry.check}/>}
      {entry.stage === 'dev' && entry.files?.includes('test/print.test.mjs') && <p className="print-hint">{text['lab.devFix']}</p>}
      {entry.files && <><button type="button" className="subtle" aria-expanded={open === entry.run_id}
        onClick={() => select(open === entry.run_id ? '' : entry.run_id)}>
        <GitCommitHorizontal size={17}/><code>{entry.head.slice(0, 9)}</code> {entry.title}
      </button>
      {open === entry.run_id && <Commit route={route} hash={entry.head}/>}</>}
    </div>)}
  </div>;
}

function Delivery({ view, send, busy, refresh }: {
  view: PrintView; send: SendCommand; busy: boolean; refresh: () => void;
}) {
  const [expanded, expand] = useState(false);
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (expanded) {
      panel.current?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
  }, [expanded]);
  const { run, delivery, pending } = view;
  if (!run || !delivery) return null;
  const blocked = 'blocked' in delivery;
  const merge = run.stage === 'merge';
  const done = run.stage === 'done';
  const code = (value: string) => <span className="print-line"><code>{value}</code>
    <CopyButton name={text['lab.copySHA']} value={value}/></span>;
  return <section className="print-stack print-delivery" ref={panel} tabIndex={-1}
    aria-label={text[done ? 'lab.delivered' : merge ? 'lab.reviewMerge' : 'lab.reviewPush']}>
    <div className="print-line">
      <strong>{text[done ? 'lab.delivered' : blocked || pending ? 'lab.blocked'
        : merge ? 'lab.readyMerge' : 'lab.applied']}</strong>
      <a href={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(delivery.svg)}
        download={run.settings.size + '-' + run.settings.margin + 'mm.svg'}>
        <Download size={15}/>{text['lab.download']}
      </a>
    </div>
    {blocked ? <div className="print-stack" role="alert">
      {delivery.blocked}
      <button className="subtle" disabled={busy} onClick={refresh}><RefreshCw size={15}/>{text['lab.recheck']}</button>
    </div> : <>
      <p className={pending ? 'print-hint' : ''}>{text[pending ? 'lab.pending' :
        done ? 'lab.finished' : merge ? 'lab.mergeSummary' : 'lab.pushSummary']}</p>
      {(expanded || done || pending) && <div className="print-stack">
        {merge ? <small>{text['lab.main']}</small> : <small>{text['lab.pushTarget']} · main</small>}
        {merge ? code(run.base) : <div className="print-line">
          <code>{delivery.destination}</code><CopyButton name={text['lab.copyPath']} value={delivery.destination}/>
        </div>}
        {!merge && !done && <small>{text['lab.previous']} · {delivery.delivered?.slice(0, 12) ?? text['lab.noPush']}</small>}
        <small>{text[merge ? 'lab.to' : 'lab.main']}</small>{code(run.head)}
        {merge && <CandidateDiff patch={delivery.patch} name={text['lab.showPatch']}/>}
        {merge && !pending && !run.simplified && <div className="print-revise">
          <small>{text['lab.simplifyHint']}</small>
          <button type="button" className="subtle" disabled={busy} onClick={() => send('revise')}>
            {text['lab.simplify']}
          </button>
        </div>}
      </div>}
      {!done && (expanded || pending ? <div className="print-stack print-confirm">
        <small>{text[merge ? 'lab.afterMerge' : 'lab.afterPush']}</small>
        <div className="print-line">
          {!pending && <button className="subtle" disabled={busy} onClick={() => expand(false)}>{text['board.cancel']}</button>}
          <button type="button" className="primary" disabled={busy}
            onClick={() => send(pending ? 'reconcile' : merge ? 'merge' : 'deploy')}>
            <CheckCheck size={17}/>{text[pending ? 'lab.reconcile' : merge ? 'lab.mergeNow' : 'lab.pushNow']}
          </button>
        </div>
      </div> : <button type="button" className="primary" disabled={busy} onClick={() => expand(true)}>
        {merge ? <GitMerge size={17}/> : <GitBranch size={17}/>}{text[merge ? 'lab.reviewMerge' : 'lab.reviewPush']}
      </button>)}
    </>}
  </section>;
}

function Changes({ view }: { view: PrintView }) {
  const [full, expand] = useState(false);
  return <>{view.changes.map(change => <section key={change.path} className="print-stack">
    <div className="print-line"><FileDiff size={17}/><strong>{text['lab.diff']}</strong><code>{change.path}</code>
      <button className="print-hash" aria-expanded={full} onClick={() => expand(!full)}>{text[full ? 'lab.compact' : 'lab.full']}</button>
    </div>
    <CandidateDiff patch={full ? change.patch : change.patch.split('\n').filter(line => /^[+-]/.test(line)).join('\n')} name={text['lab.diff']}/>
  </section>)}</>;
}

function Design({ run, route, send, busy, onDirty }: {
  run: Run; route: string; send: SendCommand; busy: boolean; onDirty: (dirty: boolean) => void;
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
      <small>{text['lab.impactSource']} · layout.mjs</small>
      {run.spec && <CommitLink route={route} stage="spec" hash={run.spec}/>}</div>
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

function Grant({ send, busy, more }: { send: SendCommand; busy: boolean; more: boolean }) {
  const [count, set] = useState('10');
  return <div className="print-stack">
    <div className="print-line"><Bot size={17}/><strong>{text['lab.roleAnalyst']}</strong>
      <small>print-rules-v1 · {text['lab.localAgent']}</small></div>
    <p>{text['lab.discussInfo']}</p>
    <div className="print-line"><label>{text['clarify.limit']}<input type="number" min="1" max="50" value={count}
      onChange={event => set(event.target.value)}/></label>
      <button type="button" className="primary" disabled={busy || !Number.isInteger(+count) || +count < 1 || +count > 50}
        onClick={() => send('discuss', { turns: +count })}><Play size={16}/>{text[more ? 'lab.extend' : 'clarify.confirm']}</button>
    </div>
  </div>;
}

const actors: Record<string, string> = {
  'agent:analyst': text['lab.roleAnalyst'], 'agent:designer': text['lab.roleDesigner'],
  'agent:developer': text['lab.roleDeveloper'], 'agent:test-author': text['lab.roleTester'],
  'agent:reviewer': text['lab.roleReviewer'], 'local:owner': text['lab.roleUser'], 'worker:print': text['lab.roleWorker']
};

function Discussion({ view, send, busy, onDirty }: {
  view: PrintView; send: SendCommand; busy: boolean; onDirty: (dirty: boolean) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [draft, set] = useState('');
  const [note, internal] = useState(false);
  const turns = view.run?.turns;
  const chat = view.stage === 'spec' && !!turns?.total;
  const analyst = chat && !note;
  const disabled = busy || !draft.trim() || (analyst && !turns?.remaining);
  useEffect(() => {
    const current = box.current;
    if (current) current.scrollTop = current.scrollHeight;
  }, [view.messages.length]);
  function change(value: string) { set(value); onDirty(!!value.trim() && analyst); }
  async function submit() {
    if (disabled) return;
    if (await send(analyst ? 'message' : 'note', { text: draft })) {
      change('');
      input.current?.focus();
    }
  }
  return <section className="print-discussion">
    <div className="print-line"><MessagesSquare size={17}/><h3>{text['lab.activity']}</h3>
      {chat && turns && <span className="print-tag">{text['lab.turns']} · {turns.remaining}/{turns.total}</span>}</div>
    <div ref={box} className="print-thread" role="log" aria-label={text['lab.activity']}>
      {view.messages.map(m => <article key={m.id} className={m.author === 'local:owner' ? 'by-owner' : ''}>
        <small><strong>{actors[m.author] ?? m.author}</strong> · {label('stage', m.stage)}
          <time dateTime={m.at} title={instant(m.at, Intl.DateTimeFormat().resolvedOptions().timeZone)}>{'#' + m.sequence}</time></small>
        <p>{m.text}</p>
      </article>)}
    </div>
    {view.run && !view.pending && view.stage !== 'done' && <div className="print-compose">
      {chat && <div className="print-line">
        <button aria-pressed={analyst} disabled={busy || !!draft} onClick={() => internal(false)}><Bot size={15}/>{text['lab.roleAnalyst']}</button>
        <button aria-pressed={!analyst} disabled={busy || !!draft} onClick={() => internal(true)}><NotebookPen size={15}/>{text['lab.note']}</button>
      </div>}
      <textarea ref={input} rows={2} maxLength={1000} value={draft} readOnly={busy}
        aria-label={text[analyst ? 'lab.sendLabel' : 'lab.noteLabel']} placeholder={text[analyst ? 'lab.sendTip' : 'lab.noteLabel']}
        onChange={event => change(event.target.value)} onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void submit(); }
        }}/>
      {!analyst && <small>{text['lab.notice']}</small>}
      {analyst && !turns?.remaining && <small>{text['error.labTurns']}</small>}
      <div className="print-line"><small>{text['lab.sendKey']}</small>
        <button type="button" className={analyst ? 'primary' : 'subtle'} disabled={disabled} onClick={submit}>
          <Send size={15}/>{text[analyst ? 'lab.send' : 'lab.noteButton']}
        </button>
      </div>
    </div>}
  </section>;
}

export default function PrintTicket({ ticket, access, showRoute, close, refresh }: Props) {
  const [exercise, practice] = useState<Run['exercise']>('standard');
  const [tab, select] = useState<Tab>(showRoute ? 'workflow' : 'stage');
  const [error, fail] = useState('');
  const [saving, save] = useState(false);
  const [dirty, editing] = useState(false);
  const [unsent, drafting] = useState(false);
  const [read, reload] = useState(0);
  const attempt = useRef({ key: '', value: '' });
  const route = 'tickets/' + ticket.id + '/workflow-run';
  const state = useRead<PrintView>(access ? route : undefined, ticket.revision + ':' + ticket.status + ':' + read);
  const view = state.data;
  const run = view?.run;
  const busy = saving || state.loading || (!view?.pending && view?.stage !== ticket.stage);
  const send: SendCommand = async (action, fields = {}) => {
    if (busy || !view || !access) return false;
    const body = { action, ...fields };
    const value = JSON.stringify([view.revision, body]);
    if (value !== attempt.current.value) attempt.current = { value, key: crypto.randomUUID() };
    save(true);
    fail('');
    try {
      await request(route, { body, revision: view.revision, id: attempt.current.key });
      await refresh();
      return true;
    } catch (e) {
      fail((e as Error).message);
      reload(n => n + 1);
      void refresh().catch(() => {});
      return false;
    } finally { save(false); }
  };
  useEffect(() => { editing(false); drafting(false); }, [view?.stage]);
  const spec = view?.stage === 'spec';
  const design = view?.stage === 'design';
  return <Dialog className="print-ticket" close={close}>
    <div className="print-heading">
      <div className="eyebrow"><TypeMark type={ticket.type}/><code title={ticket.id}>{shortId(ticket.id)}</code>
        <CopyButton name={text['board.copyId']} value={ticket.id}/><span className="print-tag"><Bot size={14}/>{text['lab.offline']}</span></div>
      <h2 id="dialog-heading">{ticket.title}</h2>
    </div>
    {!access ? <p role="alert">{text['lab.noAccess']}</p> : (error || state.error) &&
      <div role="alert" className="print-line">{error || state.error}
        <button className="subtle" onClick={() => { fail(''); reload(n => n + 1); void refresh(); }}><RefreshCw size={15}/>{text['lab.fresh']}</button>
      </div>}
    {!view && access && !state.error && <p role="status">{text['docs.load']}</p>}
    {view && <>
      <StageStrip view={view}/>
      <div className="print-tabs">
        <button aria-pressed={tab === 'stage'} onClick={() => select('stage')}><FileText size={16}/>{text['lab.stage']}</button>
        <button aria-pressed={tab === 'history'} onClick={() => select('history')}><History size={16}/>{text['lab.history']}
          {!!run?.history.length && <span>{run.history.length}</span>}</button>
        <button aria-pressed={tab === 'workflow'} onClick={() => select('workflow')}><Workflow size={16}/>{text['lab.workflow']}</button>
        {view.workspace && <details><summary><GitBranch size={15}/>{text['lab.workspace']}</summary>
          <div className="print-stack"><code>{ticket.source.work_branch}</code><code>{view.workspace}</code>
            <CopyButton value={view.workspace} name={text['lab.copyPath']}/></div>
        </details>}
      </div>
      <div className="print-body" hidden={tab !== 'stage'}>
        <section className="print-stack print-current">
          <div className="print-line"><strong className="print-phase">{label('stage', view.stage)}</strong>
            <span className="print-tag">{label('status', ticket.status)}</span>
            {run && run.head !== run.base && <button className="print-hash" title={run.head} onClick={() => select('history')}>
              <GitCommitHorizontal size={15}/><code>{run.head.slice(0, 10)}</code></button>}
          </div>
          {(!run || spec) && <>
            <PagePreview view={view} settings={run?.settings ?? view.baseline} title={text[run && run.turns.total ? 'lab.proposal' : 'lab.initial']}/>
            <div className="print-line"><small>{text['lab.requirements']}</small><code>REQ-PAPER-001</code><code>REQ-MARGIN-001</code></div>
          </>}
          {!run && <>
            <p className="description">{ticket.description}</p>
            <p>{text['lab.startInfo']}</p>
            <label>{text['lab.cases']}<select aria-label={text['lab.cases']} value={exercise}
              onChange={event => practice(event.target.value as Run['exercise'])}>
              {view.exercises.map(option => <option key={option} value={option}>{label('lab', option)}</option>)}
            </select></label>
            <small>{label('lab', exercise + 'Hint')}</small>
            <button type="button" className="primary" data-focus disabled={busy} onClick={() => send('start', { exercise })}>
              {text['clarify.start']}<ArrowRight size={17}/>
            </button>
          </>}
          {run && run.exercise !== 'standard' && <small>{text['lab.testChoice']} · {label('lab', run.exercise)}</small>}
          {!view.pending && (run?.blocked || view.fault) && <div role="alert" className="print-stack">
            <strong>{text['lab.blocked']}</strong>{run?.blocked || view.fault}
            {run?.exhausted ? <p>{text['lab.newTicket']}</p> :
              <button className="subtle" disabled={busy} onClick={() => send('retry')}>{text['lab.retryWorker']}</button>}
          </div>}
          {run && spec && !run.turns.remaining && <Grant send={send} busy={busy} more={!!run.turns.total}/>}
          {run && spec && run.question && !!run.turns.total && <p className="print-hint">{run.question}</p>}
          {run && design && run.history.at(-1)?.stage === 'review' && <p className="print-hint">{run.history.at(-1)?.feedback}</p>}
          {run && design && <Design run={run} route={route} send={send} busy={busy} onDirty={editing}/>}
          <Changes view={view}/>
          {run && !!view.changes.length && <div className="print-approval">
            <small>{unsent ? text['lab.unsent'] : text[spec ? 'lab.specNext' : 'lab.nextTests']}</small>
            <ProposalLink view={view}/>
            <button className="primary" type="button" disabled={busy || dirty || unsent}
              onClick={() => send(spec ? 'approveSpec' : 'approveDesign')}>
              <CheckCheck size={18}/>{text[spec ? 'lab.confirmSpec' : 'lab.confirmDesign']}
            </button>
          </div>}
          {run && !spec && !design && <>
            <PagePreview view={view} settings={run.settings} title={text[view.delivery ? 'lab.localResult' : 'lab.candidate']}/>
            <div className="print-line">
              {run.spec && <CommitLink route={route} stage="spec" hash={run.spec}/>}
              {run.design && <CommitLink route={route} stage="design" hash={run.design}/>}
            </div>
            {['merge', 'deploy', 'done'].includes(run.stage) ? <section className="print-verified">
              <strong><Check size={15}/>{text['lab.checkPass']}</strong>
              <strong><Check size={15}/>{text['lab.newReview']}</strong>
              <strong><Check size={15}/>{text['lab.globalPass']}</strong>
            </section> : !run.blocked && !view.fault && <p role="status">{text['lab.awaitingWorker']}</p>}
            {view.delivery && <Delivery key={view.revision} view={view} send={send} busy={busy} refresh={() => reload(i => i + 1)}/>}
            {run.history.some(e => e.stage === 'dev' && e.files?.includes('test/print.test.mjs')) &&
              <p className="print-hint">{text['lab.devFix']}</p>}
            {!!run.checks.length && <h3>{text['lab.results']}</h3>}
            {[...run.checks].reverse().map(check => <Checks key={check.id} result={check}/>)}
            <button className="subtle" onClick={() => select('history')}><History size={16}/>{text['lab.inspectChecks']}</button>
          </>}
        </section>
        {run ? <Discussion view={view} send={send} busy={busy} onDirty={drafting}/> :
          <section className="print-stack print-intro"><div className="print-line"><Workflow size={18}/><h3>{text['lab.board']}</h3></div>
            <p>{text['lab.localOnly']}</p>
            {view.stages.slice(1, -1).map(s => <div key={s.id} className="print-line">
              {s.gates.length ? <Hand size={15}/> : <Bot size={15}/>}{label('stage', s.id)}
              <small>{text[s.gates.length ? 'lab.human' : 'lab.auto']}</small>
            </div>)}
          </section>}
      </div>
      {tab === 'history' && <HistoryPanel view={view} route={route}/>}
      {tab === 'workflow' && <Route view={view}/>}
    </>}
  </Dialog>;
}
