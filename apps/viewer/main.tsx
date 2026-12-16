import { Fragment, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BookOpen, Bot, Settings as Gear, ListOrdered, Cable, Check, ChevronRight, CircleDashed, CircleDot, CircleDotDashed, Columns3,
  FlaskConical, FolderGit2, GitBranch, List, MessageCircleQuestion, Monitor, PanelsTopLeft, Plus, RefreshCw, Search, Settings2, Tag, X
} from 'lucide-react';
import type { Card } from '../../packages/core/board.js';
import type { Decision, ViewerBoard } from '../../packages/core/inbox.js';
import { CoverageButton } from './coverage.js';
import { TraceButton } from './trace.js';
import { ReleasePlan } from './backlog.js';
import { decisionLink, Inbox } from './inbox.js';
import { text, format, number } from './language.js';
import { connect, request, subscribe, type WorkerStatus } from './api.js';
import { Dialog, EpicTag, label, shortId, targetName, TypeMark } from './shared.js';
import { guidedBoard, guidedLane } from './ticket-panes.js';
import type { ConfigurationTab } from './discovery.js';
import { Settings } from './settings.js';
import { CreateTask, priorities, TicketDetail } from './task.js';
import { standardTypes, taskTypes } from '../../packages/core/ticket-types.js';
import '@fontsource-variable/inter';
import './style.css';
import './print.css';

const PrintTicket = lazy(() => import('./print.js'));
const Discovery = lazy(() => import('./discovery.js'));
const Agents = lazy(() => import('./agents.js'));
const Technical = lazy(() => import('./technical.js'));
const Specs = lazy(() => import('./specs.js'));
const views = { kanban: Columns3, backlog: ListOrdered, list: List, decisions: MessageCircleQuestion, prototypes: FlaskConical, configuration: Gear, specs: BookOpen, technical: GitBranch };
type View = keyof typeof views;
const empty = { search: '', type: '', priority: '', target: '', version: '', status: '' };
const typeOf = (card: Card) => card.kind === 'epic' ? 'epic' : card.type;
const versionOf = (card: Card) => card.target_version ?? text['plan.unscheduled'];

function Brand() {
  return <div className="brand">
    <svg aria-hidden="true" width="31" height="31" viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="9" fill="currentColor"/>
      <path d="M8 11 15 22 24 9" stroke="#9ce5c8" strokeWidth="2.6"/>
      <circle cx="8" cy="11" r="3" fill="white"/><circle cx="24" cy="9" r="3" fill="white"/>
      <circle cx="15" cy="22" r="3.5" fill="#9ce5c8"/>
    </svg>
    dotvibe
  </div>;
}

function TicketCard({ card, open, row }: { card: Card; open: () => void; row: boolean }) {
  return <button className={'card' + (row ? ' row' : '')} onClick={open} data-ticket-id={card.id} data-epic-color={card.epic?.color} data-question-id={card.pending_question?.id}>
    <span className="card-meta">
      <TypeMark type={typeOf(card)}/><code title={card.id}>{shortId(card.id)}</code>
      {card.immediate && <span className="urgent-badge">{text['label.immediate']}</span>}
      <span className={'priority ' + card.priority}>{card.priority}</span>
    </span>
    <strong>{card.title}</strong>
    <EpicTag epic={card.epic}/>
    {card.pending_question && <span className="pending"><MessageCircleQuestion size={15}/>{card.pending_question.text}</span>}
    {row && <span className="stage">{label('stage', card.stage)}</span>}
    <span className="branch" title={targetName(card)}><GitBranch size={14}/><span>{targetName(card)}</span></span>
    <span className="card-base">
      <span className="version"><Tag size={13}/>{versionOf(card)}</span>
      {card.status !== 'planned' && <span className="status">{label('status', card.status)}</span>}
    </span>
  </button>;
}

function AnalysisLink({ initial, open }: { initial: NonNullable<ViewerBoard['analysis']>; open: () => void }) {
  const [last, update] = useState(initial);
  useEffect(() => {
    update(initial);
    if (initial.state !== 'running') return;
    let closed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const { job } = await request<{ job: typeof initial }>('discovery/status');
        if (closed) return;
        update(job);
        if (job.state !== 'running') return;
      } catch { /* The main connection provides the retry warning. */ }
      if (!closed) timer = setTimeout(read, 1500);
    }
    void read();
    return () => { closed = true; clearTimeout(timer); };
  }, [initial]);
  const running = last.state === 'running';
  const progress = last.phase === 'functional' && last.consolidation?.total ? last.consolidation : last.phase === 'synthesis' && last.comparisons?.total ? last.comparisons : last;
  return <button className="analysis-link" onClick={open} aria-label={text[running ? 'audit.go' :
    last.state === 'paused' ? 'audit.returnPaused' : 'audit.finished']}>
    <strong><Bot size={16}/>{last.state === 'completed' ? text['audit.finished'] : label('audit', running ? last.phase : 'paused')}</strong>
    {running && <progress max={progress.total} value={progress.done}/>}
    <span>{text[last.outline ? last.phase === 'reading' ? 'audit.overview' : last.phase === 'functional' ? 'audit.children' : 'audit.requirements' : progress === last ? 'audit.readCount' : progress === last.consolidation ? 'audit.groups' : 'audit.comparisons']} · {progress.done} / {progress.total}</span>
  </button>;
}

function Workspace() {
  const [data, setData] = useState<{ board: ViewerBoard; worker: WorkerStatus }>();
  const [error, setError] = useState('');
  const [view, setView] = useState<View>('kanban');
  const [readerRefresh, refreshReader] = useState(0);
  const [filter, setFilter] = useState(empty);
  const [showEmpty, setShowEmpty] = useState(false);
  const [dialog, setDialog] = useState('');
  const [savedAgent, showAgentSave] = useState<{ draft: boolean }>();
  useEffect(() => {
    if (!savedAgent) return;
    const timeout = setTimeout(() => showAgentSave(undefined), 5500);
    return () => clearTimeout(timeout);
  }, [savedAgent]);
  const [showRoute, setRoute] = useState(false);
  const [configurationTab, setConfigurationTab] = useState<ConfigurationTab>('general');
  const [accessTicket, setAccessTicket] = useState<string>();
  const [lastTicket, remember] = useState('');
  const newCard = useRef('');
  const [selection, select] = useState<Decision>();
  const close = () => {
    if (selection || location.hash.startsWith('#decision=')) history.replaceState(null, '', location.pathname);
    if (data?.board.print_lab && dialog.startsWith('DV-')) remember(dialog);
    select(undefined);
    setRoute(false);
    setDialog('');
  };
  const firstView = useRef(true);
  const boardRead = useRef(Promise.resolve());
  function refresh(): Promise<void> {
    // A save must wait for the newer event refresh if that read supersedes its own.
    const current: Promise<void> = Promise.all([request<ViewerBoard>('board'), request<WorkerStatus>('status')])
      .then(([board, worker]) => {
        if (current !== boardRead.current) return boardRead.current;
        if (firstView.current && board.allow_spec && !board.print_lab && !board.sandbox_ready &&
            !board.discovery_ready && !board.tickets.length && !location.hash) {
          setConfigurationTab('initialization');
          setView('configuration');
        }
        firstView.current = false;
        setData({ board, worker });
        setError('');
      }, error => {
        if (current !== boardRead.current) return boardRead.current;
        throw error;
      });
    boardRead.current = current;
    return current;
  }
  const failed = (e: Error) => setError(e.message);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let stop: (() => void) | undefined;
    connect().then(() => {
      stop = subscribe(() => 'events', () => { void refresh().catch(failed); }, setNotice);
    }).catch(failed);
    return () => stop?.();
  }, []);

  useEffect(() => {
    const next = data?.board.inbox.next_change;
    if (!next) return;
    const delay = Math.min(2147483647, Math.max(100, Date.parse(next) - Date.now() + 1));
    const timer = setTimeout(() => { void refresh().catch(failed); }, delay);
    return () => clearTimeout(timer);
  }, [data]);

  useEffect(() => {
    if (!data) return;
    const open = () => {
      if (location.hash.startsWith('#spec=')) {
        setView('specs');
        return;
      }
      if (!location.hash.startsWith('#decision=')) {
        if (!location.hash && selection) close();
        return;
      }
      const item = data.board.inbox.items.find(item => decisionLink(item) === location.hash);
      setView('decisions');
      if (!item) {
        close();
        setError(text['inbox.changed']);
        return;
      }
      setError('');
      select(item);
      setDialog(item.ticket);
    };
    if (!selection) open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, [data, selection]);

  useEffect(() => {
    if (!data?.board.print_lab || dialog) return;
    if (newCard.current) {
      const row = document.querySelector<HTMLElement>('.card[data-ticket-id="' + CSS.escape(newCard.current) + '"]');
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      newCard.current = '';
    }
    if (view !== 'kanban' || document.activeElement?.classList.contains('stage-gear')) return;
    const card = data.board.tickets.find(t => t.id === lastTicket) ?? data.board.tickets.find(t => t.stage === 'backlog')
      ?? data.board.tickets.find(t => t.stage !== 'done') ?? data.board.tickets[0];
    if (card) document.querySelector('.stage-' + CSS.escape(guidedBoard(data.board.stages) ? guidedLane(card.stage) : card.stage))?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [data?.board.revision, dialog, lastTicket, view]);
  if (!data) return <div className="splash"><Brand/>{error || notice ? <p role="alert">{error || notice}</p> : text['board.loading']}</div>;
  const { board, worker: { sync, worker } } = data;
  const { tickets, project } = board;
  const selected = tickets.find(t => t.id === dialog);
  const versions = board.version_order.map(id => id ?? text['plan.unscheduled']);
  const branches = Array.from(new Set(tickets.map(targetName))).sort();
  const statuses = Array.from(new Set(tickets.map(card => card.status))).sort();
  const prototype = view === 'prototypes';
  const printBacklog = !!board.print_lab && view === 'backlog';
  const rows = view === 'list' || printBacklog;
  const canCreate = !board.print_lab || board.print_access;
  const decisions = board.inbox.items;
  const create = () => setDialog(prototype ? 'prototype' : 'feature');
  const filtered = Object.values(filter).some(Boolean);
  const query = filter.search.trim().toLowerCase();
  const contains = (card: Card, extra: (string | undefined)[] = []) => !query ||
    [card.id, card.title, targetName(card), card.epic?.id,
      card.epic && format('epic.tag', { name: card.epic.title }), ...extra].join(' ').toLowerCase().includes(query);
  const matches = tickets.filter(card => {
    return ((view !== 'kanban' && view !== 'backlog') || !card.epic_plan)
      && (!printBacklog || card.stage === 'backlog')
      && (!prototype || card.type === 'prototype' || card.workflow === 'prototype')
      && (!filter.status || card.status === filter.status)
      && (!filter.type || typeOf(card) === filter.type)
      && (!filter.priority || card.priority === filter.priority)
      && (!filter.target || targetName(card) === filter.target)
      && (!filter.version || versionOf(card) === filter.version)
      && (view === 'decisions' || contains(card));
  });
  const visible = new Map(matches.map(card => [card.id, card]));
  const pending = decisions.filter(d => {
    const card = visible.get(d.ticket);
    return card && contains(card, [label('inbox', d.kind), d.owner, d.revision,
      d.kind === 'evidence' ? d.artifact : d.kind === 'question' ? card.pending_question?.text : undefined]);
  });
  const count = view === 'decisions' ? pending.length : matches.length;
  const guided = !prototype && !board.print_lab && guidedBoard(board.stages);
  const lane = (id: string) => guided ? guidedLane(id) : id;
  const stages = prototype ? ['backlog', 'trial', 'prepare', 'handoff', 'abandoned'] : [...new Set([...board.stages.map(lane), 'abandoned'])];
  const columns = stages.filter((stage, i) => stage === 'abandoned' || guided || board.print_lab || showEmpty || i < 4 || matches.some(t => t.stage === stage));
  const card = (t: Card) => <TicketCard key={t.id} card={t} open={() => setDialog(t.id)} row={rows}/>;
  const syncLabel = board.print_agents ? text['agents.worker'] : sync.offline ? text['board.offline'] : text['board.stale'];
  const version = (value: string) => setFilter({ ...filter, version: value });
  const newLabel = prototype ? text['board.prototype'] : text['board.new'];
  return <div className={board.print_lab ? "shell print-shell" : "shell"}>
    <aside>
      <Brand/>
      <button className="project" onClick={() => setDialog('project')} aria-label={text['board.project']}>
        <FolderGit2 size={18}/><span>{project.name || text['board.untitled']}</span><ChevronRight size={15}/>
      </button>
      <h3>{text['board.workspace']}</h3>
      <nav>
        {(Object.keys(views) as View[]).filter(k => !board.print_lab || k !== 'prototypes').map(k => {
          const Icon = views[k];
          return <Fragment key={k}>{k === 'specs' && <h3>{text['board.documentation']}</h3>}<button aria-label={label('board', k)} aria-pressed={k === view} onClick={() => {
            if (k !== 'specs' && location.hash.startsWith('#spec=')) history.replaceState(null, '', location.pathname);
            setAccessTicket(undefined);
            setConfigurationTab('general');
            setView(k);
            if (![view, k].every(tab => tab === 'kanban' || tab === 'backlog')) setFilter(empty);
          }}><Icon size={17}/>{label('board', k)}
            {k === 'decisions' && <small>{number(decisions.length)}</small>}
          </button></Fragment>;
        })}
      </nav>
      {board.analysis && <AnalysisLink initial={board.analysis} open={() => { setConfigurationTab('initialization'); setView('configuration'); refreshReader(n => n + 1); }}/>}
      {view !== 'specs' && view !== 'technical' && view !== 'configuration' && !!versions.length && <section className="versions">
        <h3>{text['board.versions']}</h3>
        <button aria-pressed={!filter.version} onClick={() => version('')}><Tag size={15}/>
          {text['board.allVersions']}<small>{number(tickets.length)}</small></button>
        {versions.map(v => <button key={v} aria-pressed={filter.version === v} onClick={() => version(v)}>
          <span className="dot"/>{v}<small>{number(tickets.filter(t => versionOf(t) === v).length)}</small>
        </button>)}
      </section>}
      {board.print_lab ? <button className="settings-button" disabled={!tickets.length} onClick={() => {
        setRoute(true); setDialog(tickets.find(t => t.id === lastTicket)?.id ?? tickets[0]!.id);
      }}><Settings2 size={18}/><span>{text['lab.workflow']}</span></button> :
      <button className="settings-button" aria-label={text['settings.title']} onClick={() => setDialog('settings')}>
        <Settings2 size={18}/><span>{text['settings.title']}</span>
      </button>}
      <button className="worker" onClick={() => setDialog('worker')} aria-label={text['board.worker']}>
        <Monitor size={18}/><span>{text['board.worker']}<small>{syncLabel}</small></span><ChevronRight size={15}/>
      </button>
    </aside>
    <main>
      <header>
        <h1>{label('board', view)}</h1>
        {view !== 'specs' && view !== 'technical' && view !== 'configuration' && <span className="count">{format(view === 'decisions' ? 'count.decisions' : 'count.tickets', { count })}</span>}
        <button className="icon" aria-label={text['board.refresh']} title={text['board.refresh']}
          onClick={() => { refreshReader(n => n + 1); void refresh().catch(failed); }}><RefreshCw size={17}/></button>
        {view !== 'configuration' && <button className="primary" onClick={create} disabled={!canCreate}><Plus size={18}/>{newLabel}</button>}
      </header>
      {(error || notice) && <p role="alert"><span>{error || notice}</span></p>}
      {view === 'kanban' && !board.print_lab && !board.discovery_ready && <div className="discovery-welcome">
        <BookOpen size={18}/><span>{text['audit.inventoryOnly']}</span>
        {!worker.declared_models.some(m => m.runner === 'codex') && <button className="primary" onClick={() => { setConfigurationTab('initialization'); setView('configuration'); }}>{text['audit.setup']}</button>}
        <button onClick={() => { setConfigurationTab('initialization'); setView('configuration'); }}>{text['audit.open']}<ChevronRight size={16}/></button>
      </div>}
      {view === 'configuration' ? <Suspense fallback={<p role="status">{text['board.loading']}</p>}>
        <Discovery tab={configurationTab} switchTab={setConfigurationTab} key={readerRefresh} detected={worker.detected} offline={sync.offline} sample={!!board.print_lab} models={worker.declared_models.filter(m => m.runner === 'codex').map(m => m.model)}>
          <Agents models={worker.declared_models} refresh={readerRefresh} ticket={accessTicket}
            back={accessTicket ? () => { setView('kanban'); setDialog(accessTicket); setAccessTicket(undefined); } : undefined}/>
        </Discovery>
      </Suspense> : view === 'technical' ? <Suspense fallback={<p role="status">{text['docs.load']}</p>}>
        <Technical key={readerRefresh} refresh={readerRefresh} setup={()=>{setConfigurationTab('initialization');setView('configuration');}}/>
      </Suspense> : view === 'specs' ? <Suspense fallback={<p role="status">{text['docs.load']}</p>}>
        <Specs refresh={readerRefresh} liveRevision={board.print_lab ? board.revision : undefined} open={setDialog}
          setup={board.analysis ? () => { setConfigurationTab('initialization'); setView('configuration'); } : undefined}/>
      </Suspense> : <>
      {view === 'decisions' && board.inbox.incomplete && <p role="alert">{text['inbox.incomplete']}</p>}
      {board.print_lab && view === 'kanban' && <section className="print-banner">
        <div><strong>{text['lab.name']}</strong><span>{text[board.print_agents ? 'agents.name' : 'lab.offline']}</span></div>
        <p>{text[!board.print_access ? 'lab.noAccess' : board.print_agents ? 'agents.start' : 'lab.instructions']}</p>
      </section>}
      <section className="toolbar">
        <div className="search"><Search size={16}/>
          <input type="search" aria-label={text['board.filter']} placeholder={text['board.filter']} value={filter.search}
            onChange={e => setFilter({ ...filter, search: e.target.value })}/>
        </div>
        <select className="mobile-version" aria-label={text['board.allVersions']} value={filter.version}
          onChange={event => version(event.target.value)}>
          <option value="">{text['board.allVersions']}</option>
          {versions.map(v => <option key={v}>{v}</option>)}
        </select>
        {!prototype && <select aria-label={text['board.allTypes']} value={filter.type} onChange={e => setFilter({ ...filter, type: e.target.value })}>
          <option value="">{text['board.allTypes']}</option>
          {(board.print_lab ? [...standardTypes, ...(view === 'list' ? ['epic'] : [])] : [...taskTypes, 'epic']).map(type => <option key={type} value={type}>{label('type', type)}</option>)}
        </select>}
        <select aria-label={text['board.allPriorities']} value={filter.priority} onChange={e => setFilter({ ...filter, priority: e.target.value })}>
          <option value="">{text['board.allPriorities']}</option>
          {priorities.map(p => <option key={p}>{p}</option>)}
        </select>
        <select aria-label={text['filter.status']} value={filter.status} onChange={e => setFilter({ ...filter, status: e.target.value })}>
          <option value="">{text['filter.status']}</option>
          {statuses.map(status => <option key={status} value={status}>{label('status', status)}</option>)}
        </select>
        {!board.print_lab && <select aria-label={text['board.allBranches']} value={filter.target} onChange={e => setFilter({ ...filter, target: e.target.value })}>
          <option value="">{text['board.allBranches']}</option>
          {branches.map(b => <option key={b}>{b}</option>)}
        </select>}
        {(count > 0 || view === 'backlog') && filtered && <button className="icon" aria-label={text['board.clear']} title={text['board.clear']}
          onClick={() => setFilter(empty)}><X size={16}/></button>}
        {!guided && !board.print_lab && view !== 'list' && view !== 'decisions' && view !== 'backlog' && <button className="layout" aria-pressed={showEmpty} onClick={() => setShowEmpty(!showEmpty)}>
          {showEmpty ? <Check size={16}/> : <PanelsTopLeft size={16}/>}{text['board.emptyColumns']}
        </button>}
      </section>
      {view === 'backlog' && !board.print_lab ? <ReleasePlan board={board} visible={visible} filtered={filtered} open={setDialog} refresh={refresh}/>
        : !count && !(guided && !filtered && view === 'kanban') ? <div className="empty">
        <div className="symbol">{filtered ? <Search size={32}/> : <Columns3 size={32}/>}</div>
        <h2>{filtered ? text['board.noResults'] : view === 'decisions' ? text['board.noDecisions'] :
          printBacklog ? text['lab.emptyBacklog'] : text['board.empty']}</h2>
        {!filtered && view !== 'decisions' && <p>{text[printBacklog ? 'lab.startAnother' : 'board.emptyNote']}</p>}
        {filtered ? <button className="subtle" onClick={() => setFilter(empty)}>{text['board.clear']}</button>
          : view !== 'decisions' && <button className="subtle" disabled={!canCreate} onClick={create}><Plus size={16}/>
            {text[printBacklog ? 'board.new' : 'board.first']}</button>}
      </div> : view === 'decisions' ? <Inbox items={pending} tickets={visible}/>
        : rows ? <section className="rows">{matches.map(card)}</section>
        : <section className="columns" aria-label={text['board.columns']}>
          {columns.map(stage => {
            const stageCards = matches.filter(t => lane(t.stage) === stage);
            const gear = format('agent.gear', { stage: label('stage', stage) });
            const Badge = stage === 'backlog' ? CircleDashed : stage === 'spec' ? CircleDotDashed : CircleDot;
            return <section className={'lane stage-' + stage} key={stage}>
              <h2><Badge size={16}/>{label('stage', stage)}<span>{number(stageCards.length)}</span>
                {stage !== 'abandoned' && <button className="icon stage-gear" title={gear} aria-label={gear}
                  onClick={() => setDialog('agent:' + (guided && stage === 'human_validation' ? 'validation' : stage))}><Gear size={16}/></button>}
                {stage === 'backlog' && <button className="icon" disabled={!canCreate} aria-label={text[board.print_lab ? 'board.new' : 'board.first']} onClick={create}><Plus size={17}/></button>}
              </h2>
              {board.print_lab && !['backlog', 'done', 'abandoned'].includes(stage) &&
                <small className="print-lane-mode">{['spec', 'design', 'human_validation', 'merge', 'deploy'].includes(stage) ? text['lab.human'] : text['lab.auto']}</small>}
              <div>{stageCards.map(card)}</div>
            </section>;
          })}
        </section>}
      </>}
    </main>
    {['feature', 'prototype'].includes(dialog) && <CreateTask board={board} reload={refresh} print={board.print_lab} initial={dialog} close={close} refresh={async id => {
      await refresh();
      setFilter(empty);
      if (board.print_lab) {
        newCard.current = id;
        remember(id);
        if (view === 'specs') {
          history.replaceState(null, '', location.pathname);
          setView('backlog');
        }
      }
      if (view === 'decisions') setView('kanban');
    }}/>}
    {savedAgent && view === 'kanban' && !dialog && <div className="agent-toast" role="status">
      <Check size={16}/>{text[savedAgent.draft ? 'settings.saved' : 'agent.saved']}
      {savedAgent.draft && <button className="subtle" onClick={() => { showAgentSave(undefined); setConfigurationTab('agents'); setView('configuration'); }}>
        {text['version.review']}</button>}
    </div>}
    {dialog.startsWith('agent:') && <Suspense fallback={null}><Agents column={dialog.slice(6)}
      models={worker.declared_models} close={close} saved={draft => showAgentSave({ draft })}/></Suspense>}
    {dialog === 'settings' && <Settings models={worker.declared_models} close={close}/>}
    {selected && board.print_lab && <Suspense fallback={null}><PrintTicket openAgents={() => { close(); setAccessTicket(selected.id); setConfigurationTab('agents'); setView('configuration'); }} ticket={selected} key={selected.id} close={close}
      refresh={refresh} linked={tickets.filter(t => t.parent === selected.id)} openTicket={setDialog} access={board.print_access} showRoute={showRoute} activity={board.print_activity?.[selected.id]}/></Suspense>}
    {selected && !board.print_lab && <TicketDetail allowSpec={board.allow_spec} offline={sync.offline} key={selected.id} ticket={selected} decision={selection} close={close} refresh={refresh}/>}
    {(dialog === 'worker' || dialog === 'project') && <Dialog close={close}>
      <div className="eyebrow"><Cable size={16}/>{syncLabel}</div>
      <h2 id="dialog-heading">{dialog === 'worker' ? text['board.worker'] : text['board.project']}</h2>
      <dl className="info">
        {dialog === 'worker' ? <>
          <dt>{text['board.workerId']}</dt><dd>{worker.id}</dd>
          <dt>{text['board.detected']}</dt><dd>{worker.detected.join(', ') || text['board.none']}</dd>
          <dt>{text['board.declared']}</dt><dd>{worker.declared.join(', ') || text['board.none']}</dd>
          <dt>{text['board.workerLimit']}</dt><dd>{worker.max_concurrent_runs}</dd>
        </> : <>
          <dt>{text['board.repository']}</dt><dd>{project.repository}</dd>
          <dt>{text['board.storage']}</dt><dd>{project.storage}</dd>
        </>}
        <dt>{text['board.repoPath']}</dt><dd>{worker.paths.repository}</dd>
        <dt>{text['board.knowledgePath']}</dt><dd>{worker.paths.knowledge}</dd>
      </dl>
      {dialog === 'project' && !board.print_lab && <footer>
        <TraceButton/>
        <CoverageButton versions={board.version_order}/>
        <button className="subtle" onClick={() => {
        close();
        setFilter(empty);
        setView('backlog');
      }}><ListOrdered size={16}/>{text['release.versions']}</button></footer>}
    </Dialog>}
  </div>;
}

createRoot(document.getElementById('root')!).render(<Workspace/>);
