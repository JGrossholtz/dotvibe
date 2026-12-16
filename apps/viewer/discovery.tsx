import { SandboxPanel } from './sandbox.js';
import './discovery.css';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Bot, CheckCircle, FolderSearch, Languages, Pause, Play, Save } from 'lucide-react';
import { analysisBrief, outlinePrompts, auditPrompts, defaultParts } from '../../packages/core/audit-prompt.js';
import type { analystConnection } from '../../packages/core/analyst-connection.js';
import type { discovery } from '../../packages/core/discovery.js';
import type { Category } from '../../packages/core/inventory.js';
import { guidedBoard, guidedLane } from './ticket-panes.js';
import type { Editor } from '../../packages/core/drafts.js';
import { efforts } from '../../packages/core/agent-options.js';
import { WorkflowReview } from './workflow-review.js';
import { request } from './api.js';
import { format, text } from './language.js';
import { Dialog, label } from './shared.js';

type State = ReturnType<ReturnType<typeof discovery>['view']> & { canRun: boolean };
const kinds: Category[] = ['specs', 'architecture', 'tests', 'docs', 'source'];
const name = (key: string) => label('audit', key);

function Location({ plan }: { plan: State['plan'] }) {
  return <dl className="audit-location">
    <dt>{text['audit.branch']}</dt><dd><code>{plan.branch}</code></dd>
    <dt>{text['audit.path']}</dt><dd><code>{plan.path}</code></dd>
  </dl>;
}

type Connection = ReturnType<ReturnType<typeof analystConnection>['view']> & { models?: string[] };
function Connect({ offline, onEnabled }: { offline: boolean; onEnabled: (model: string) => void }) {
  const [info, set] = useState<Connection>();
  const [model, select] = useState('');
  const [busy, wait] = useState(false);
  const [error, fail] = useState('');
  const route = 'discovery/connection';
  useEffect(() => { request<Connection>(route).then(set, e => fail(e.message)); }, []);
  async function send(action: 'inspect' | 'enable') {
    wait(true); fail('');
    try {
      const result = await request<Connection>(route, { body: { action, model }, revision: info!.revision, id: crypto.randomUUID() }, 60000);
      if (action === 'enable') return onEnabled(model);
      set(result); select(result.models?.[0] ?? '');
    } catch (e) { fail((e as Error).message); }
    finally { wait(false); }
  }
  return <div className="audit-connect">
    {info?.path && <code>{info.path}</code>}
    {info && !info.enabled && <p>{text[offline ? 'audit.offlineTool' : info.path ? 'audit.disabledTool' : 'audit.missingTool']}</p>}
    {info?.enabled && (info.models ? <>
      <label>{text['audit.enableChoice']} <select value={model} onChange={e => select(e.target.value)}>
        {info.models.map(m => <option key={m}>{m}</option>)}</select></label>
      <p>{text['audit.enableHint']}</p>
      <button className="primary" disabled={busy || !model} onClick={() => send('enable')}>{text['audit.enable']}</button>
    </> : <>
      <p>{text[info.local && info.network ? 'audit.account' : 'audit.existing']}</p>
      <button className="primary" disabled={busy} onClick={() => send('inspect')}>{text[busy ? 'audit.checking' : 'audit.connect']}</button>
    </>)}
    {error && <p role="alert">{error}</p>}
  </div>;
}

function AnalystInstructions({ data, history, sources, pinned, close, saved }: {
  data: State; history: boolean; sources: boolean; pinned: boolean; close: () => void; saved: (next: State) => void;
}) {
  const defaults = { brief: data.defaultBrief, ...defaultParts };
  const initial = { brief: data.brief, ...data.parts };
  const [draft, edit] = useState(initial);
  const [preview, showPreview] = useState(false);
  const [busy, wait] = useState(false);
  const [error, fail] = useState('');
  const [section, select] = useState<keyof typeof defaults>(pinned
    ? data.job?.sourceAudit ? 'functional' : 'reading' : 'brief');
  const brief = draft.brief.trimEnd();
  const effectiveBrief = analysisBrief(brief, data.documentationGuide);
  const parts = { role: draft.role.trimEnd(), reading: draft.reading.trimEnd(),
    synthesis: draft.synthesis.trimEnd(), functional: draft.functional.trimEnd() };
  const topDown = pinned ? data.job?.outline : data.outlineReady && sources;
  const prompts: Partial<ReturnType<typeof auditPrompts>> = pinned ? data.pinned! :
    topDown ? outlinePrompts(data, effectiveBrief, parts.role, data.commitGuide) : auditPrompts(data, history, effectiveBrief, parts, sources);
  const phase = section !== 'brief' && section !== 'role' ? section : undefined;
  const sections = { brief: text['audit.brief'], role: text['audit.role'], reading: name('preview_reading'),
    synthesis: name('preview_synthesis'), functional: name('preview_functional') };
  const keys = Object.keys(sections) as (keyof typeof sections)[];
  const changed = keys.some(key => draft[key].trimEnd() !== initial[key]);
  const update = (value: string) => edit({ ...draft, [section]: value });
  async function save() {
    wait(true);
    try {
      saved(await request<State>('discovery', { body: { action: 'save_prompt', brief, parts }, revision: data.revision, id: crypto.randomUUID() }));
    } catch (e) { fail((e as Error).message); }
    finally { wait(false); }
  }
  return <Dialog close={() => { if (!busy) close(); }} className="audit-review analyst-prompt">
    <h2 id="dialog-heading">{text[pinned ? 'audit.pinnedPrompt' : 'audit.instructions']}</h2>
    <p>{text[pinned ? 'audit.pinnedHint' : data.canRun ? 'audit.instructionsHint' : 'audit.ownerHint']}</p>
    <div className="audit-line">
      {keys.map(key => {
        if (topDown && key === 'synthesis') return null;
        if (pinned && (key === 'brief' || key === 'role' || !prompts[key] || (data.job?.sourceAudit && key !== 'functional'))) return null;
        return <button key={key} aria-pressed={section === key} onClick={() => { select(key); showPreview(false); }}>
          {topDown && key === 'reading' ? text['audit.overview'] : topDown && key === 'functional' ? text['audit.children'] : sections[key]}{draft[key].trimEnd() !== initial[key] && <span aria-hidden="true"> •</span>}
        </button>;
      })}
    </div>
    {!pinned && !topDown && phase && <div className="audit-line">
      <button onClick={() => showPreview(!preview)}>{text[preview ? data.canRun ? 'audit.editPrompt' : 'audit.backPrompt' : 'audit.fullPrompt']}</button>
      {preview && <small>{text['audit.readOnlyPreview']}</small>}
    </div>}
    {phase && (pinned || topDown || preview) ? <pre tabIndex={0}>{prompts[phase]}</pre> :
      <textarea key={section} data-focus aria-label={sections[section]} value={draft[section]}
        readOnly={!data.canRun || busy} maxLength={12000} onChange={e => update(e.target.value)}/>}
    {!pinned && <code>.vibe/agents/project_init.agent.md</code>}
    {error && <p role="alert">{error}</p>}
    <div className="audit-line">
      {!pinned && data.canRun && <button disabled={busy || draft[section] === defaults[section]}
        onClick={() => { update(defaults[section]); showPreview(false); }}>{text['audit.restore']}</button>}
      <button disabled={busy} onClick={close}>{text[pinned || !data.canRun ? 'board.closeDialog' : 'audit.cancel']}</button>
      {!pinned && data.canRun && <button className="primary" disabled={busy || !changed || keys.some(key => !draft[key].trim())}
        onClick={save}><Save size={16}/>{text['audit.savePrompt']}</button>}
    </div>
  </Dialog>;
}

function GuidedStages() {
  const [state, set] = useState<Editor>();
  const [review, show] = useState(false);
  const [busy, wait] = useState(false);
  const [error, fail] = useState('');
  async function reload() { set(await request<Editor>('workflow')); }
  useEffect(() => { reload().catch(e => fail(e.message)); }, []);
  const guided = state && guidedBoard(state.workflow.stages.map(s => s.id));
  if (state && state.workflow.stages.map(s => s.id).join() !== 'backlog,spec,design,dev,test,fix,review,validation,merge,done,abandoned' && !guided) return null;
  async function prepare() {
    wait(true); fail('');
    try {
      if (!state!.has_draft) set(await request<Editor>('workflow/drafts', {
        revision: state!.revision, id: crypto.randomUUID(), body: { kind: 'guided_stages' }
      }));
      show(true);
    } catch (e) { fail((e as Error).message); }
    finally { wait(false); }
  }
  const stages = guided ? [...new Set(state.workflow.stages.map(s => guidedLane(s.id)))].filter(id => id !== 'abandoned')
    : ['backlog', 'spec', 'design', 'test_definition', 'dev', 'review', 'global_test', 'human_validation', 'merge', 'deploy', 'done'];
  return <section>
    <h2>{text['guided.title']}</h2>
    <p>{stages.map(id => label('stage', id)).join(' → ')}</p>
    <p>{text['guided.note']}</p>
    {state && (state.conflict || state.has_draft && !guided ? <p>{text['guided.conflict']}</p>
      : guided && !state.has_draft ? <strong>{text['guided.active']}</strong>
      : <div><button className="primary" disabled={busy} onClick={prepare}>{text['guided.review']}</button></div>)}
    {error && <p role="alert">{error}</p>}
    {review && state && <WorkflowReview draft={state.workflow.digest} close={() => show(false)} refresh={reload}/>}
  </section>;
}

const configurationTabs = [
  { id: 'general', label: 'configuration.general', Icon: Languages },
  { id: 'agents', label: 'board.agents', Icon: Bot },
  { id: 'initialization', label: 'audit.initialization', Icon: FolderSearch }
] as const;
export type ConfigurationTab = typeof configurationTabs[number]['id'];

export default function Discovery({ models: declared, detected, offline, sample, children, tab, switchTab }: {
  children: ReactNode; tab: ConfigurationTab; switchTab: (tab: ConfigurationTab) => void;
  models: string[]; detected: string[]; offline: boolean; sample: boolean;
}) {
  const tabs = useRef<HTMLDivElement>(null);
  const [enabled, remember] = useState('');
  const models = [...new Set([...declared, ...(enabled ? [enabled] : [])])];
  const scroll = useRef<HTMLDivElement>(null);
  const [data, set] = useState<State>();
  const [editedEffort, setEffort] = useState<string>();
  const [reopen, setReopen] = useState<string[]>([]);
  const [extra, allowExtra] = useState(false);
  const [app, chooseApp] = useState('');
  const [sources, allowSources] = useState(true);
  const [history, includeHistory] = useState(true);
  const [editedModel, choose] = useState<string>();
  const [instructions, showInstructions] = useState<'pinned' | 'next'>();
  const [promptSaved, confirmPrompt] = useState(false);
  const [analystSaved, confirmAnalyst] = useState(false);
  const [busy, wait] = useState(false);
  const [dirty, edit] = useState(false);
  const [saved, confirm] = useState(false);
  const [error, fail] = useState('');
  const [review, show] = useState<false | 'run' | 'consolidate'>(false);
  const [resume, showResume] = useState<{ model: string; effort: string }>();
  const [search, find] = useState('');
  const [limit, more] = useState(60);
  const [filter, select] = useState('');
  const [feedback,writeFeedback] = useState('');
  const thread = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [data?.job?.discussion?.length, tab]);
  const running = data?.job?.state === 'running' || !!data?.job?.reviewing;
  useEffect(() => {
    let closed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        if (running) {
          const { job } = await request<Pick<State, 'job'>>('discovery/status');
          if (closed) return;
          if (job?.state === 'running' || job?.reviewing) {
            set(old => old && { ...old, job });
            timer = setTimeout(read, 1000);
            return;
          }
        }
        const result = await request<State>('discovery');
        if (!closed) {
          if (running && !result.job?.reviewError) writeFeedback('');
          set(result);
        }
      } catch (e) { if (!closed) fail((e as Error).message); }
    }
    void read();
    return () => { closed = true; clearTimeout(timer); };
  }, [running]);
  if (!data) return <p role="status">{error || text['board.loading']}</p>;
  const { inventory, job, modules, links, omit, canRun, analyst } = data;
  let reason = job?.reason;
  if (job?.lastToolCalls === 0 && reason === text['error.outlineEmpty']) reason = text['audit.noTools'];
  if (data.upgradeOverview && reason === text['error.outlineInvalid']) reason = text['audit.upgradeOverview'];
  if (job?.structuredOutline && reason?.startsWith(text['error.outlineLocation'])) reason = text['audit.previousLocation'];
  if (data.outlineCounts && reason?.startsWith(text['error.outlineName'])) {
    reason = reason.replace(text['error.outlineName'],text['audit.previousName']);
  }
  const model = editedModel ?? analyst?.model ?? models[0] ?? '';
  const effort = editedEffort ?? analyst?.effort ?? '';
  const modelSelected = models.includes(model);
  const paths = new Set(inventory.files.map(f => f.path));
  const types = new Map(links.map(l => [l.path, l.kind]));
  const omitted = new Set(omit);
  const eligible = inventory.files.filter(f => !f.excluded && !omitted.has(f.path));
  const apps = review === 'consolidate' ? data.savedApps : data.apps.filter(path => !omitted.has(path));
  async function refreshScope() {
    const {revision,outlineReady} = await request<State>('discovery');
    set(old=>old && {...old,revision,outlineReady});
  }
  const reviewBrief = analysisBrief(data.brief, data.documentationGuide);
  const outline = data.outlineReady && sources && review === 'run';
  const selectedApp = sources && apps.includes(app) ? app : undefined;
  const matches = inventory.files.filter(f => (!filter || f.kind === filter) && f.path.toLowerCase().includes(search.toLowerCase()));
  function change(patch: Partial<State>) {
    set(old => old && { ...old, ...patch });
    confirm(false);
    edit(true);
  }
  async function send(action: string, extra = {}) {
    wait(true); fail(''); confirm(false); confirmAnalyst(false); show(false); showResume(undefined);
    try {
      const result = await request<State>('discovery', { body: { action, ...extra }, revision: data!.revision, id: crypto.randomUUID() });
      if (action === 'save_analyst') {
        set({ ...data!, revision: result.revision, analyst: result.analyst });
        choose(undefined);
        setEffort(undefined);
        confirmAnalyst(true);
      } else if (action === 'select') {
        set({ ...result, links, omit, chat: data!.chat, code: data!.code });
        edit(true);
      } else {
        set(result);
        if (action === 'run') writeFeedback('');
        if (!['save','review_docs','validate_docs'].includes(action)) scroll.current?.scrollTo(0, 0);
        edit(false);
        confirm(action === 'save');
      }
    } catch (e) { fail((e as Error).message); }
    finally { wait(false); }
  }
  const progress = job?.phase === 'functional' && job.consolidation?.total ? job.consolidation : job?.phase === 'synthesis' && job.comparisons?.total ? job.comparisons : job;
  const run = !!(modelSelected && canRun && eligible.length && inventory.head && data.plan.target && !busy && !dirty);
  function activate(next: ConfigurationTab) {
    switchTab(next);
    tabs.current?.querySelector<HTMLButtonElement>('#config-' + next)?.focus();
  }
  function saveConfiguration() {
    void send('save', { links: links.filter(l => paths.has(l.path)),
      omit: omit.filter(p => paths.has(p)), chat: data!.chat, code: data!.code });
  }
  const saveButton = <div className="audit-line">
    <button className="primary" onClick={saveConfiguration}><Save size={16}/>{text['audit.save']}</button>
    {saved && <strong role="status">{text['audit.saved']}</strong>}
  </div>;
  return <div className="configuration">
    <div role="tablist" aria-label={text['board.configuration']} ref={tabs} onKeyDown={event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const index = configurationTabs.findIndex(item => item.id === tab);
      const count = configurationTabs.length;
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? count - 1
        : (index + (event.key === 'ArrowRight' ? 1 : -1) + count) % count;
      activate(configurationTabs[next]!.id);
    }}>
      {configurationTabs.map(({ id, label, Icon }) => <button key={id} role="tab" id={'config-' + id}
        aria-controls={'panel-' + id} aria-selected={tab === id} tabIndex={tab === id ? 0 : -1}
        onClick={() => activate(id)}>
        <Icon size={17}/>{text[label]}
      </button>)}
    </div>
    {error && <p role="alert">{error}</p>}
    <div id="panel-general" role="tabpanel" aria-labelledby="config-general" hidden={tab !== 'general'} className="audit">
      <fieldset disabled={busy || running}>
        <section>
          <h2><Languages/>{text['audit.languages']}</h2>
          <div className="audit-line">{(['chat', 'code'] as const).map(key => <label key={key}>{name(key)}
            <select value={data[key]} onChange={e => change({ [key]: e.target.value })}>
              <option value="en">{text['audit.en']}</option><option value="fr">{text['audit.fr']}</option>
            </select></label>)}</div>
          <p>{text['audit.scope']}</p>
          {saveButton}
        </section>
      </fieldset>
    </div>
    <div id="panel-agents" role="tabpanel" aria-labelledby="config-agents" hidden={tab !== 'agents'}>
      {tab === 'agents' && canRun && <SandboxPanel onSaved={refreshScope}/>}
      {tab === 'agents' && children}
    </div>
    <div id="panel-initialization" role="tabpanel" aria-labelledby="config-initialization" hidden={tab !== 'initialization'} className="audit" ref={scroll}>
    {tab === 'initialization' && canRun && <SandboxPanel setup onSaved={refreshScope}/>}
    <section>
      <h2><Bot/>{text['audit.agent']}</h2>
      <p>{text['audit.info']}</p>
      <div className="audit-line">
        <button onClick={() => { confirmPrompt(false); showInstructions('next'); }}>{text['audit.instructions']}</button>
        {data.pinned && <button onClick={() => showInstructions('pinned')}>{text['audit.pinnedPrompt']}</button>}
        {promptSaved && <strong role="status">{text['audit.promptSaved']}</strong>}
      </div>
    </section>
    {instructions && <AnalystInstructions data={data} pinned={instructions === 'pinned'} history={history}
      close={() => showInstructions(undefined)} sources={sources} saved={next => {
        set(old => old && { ...old, brief: next.brief, parts: next.parts, revision: next.revision });
        confirmPrompt(true);
        showInstructions(undefined);
      }}/>}
    <section>
      <h2><Bot/>{text['audit.pick']}</h2>
      <p>{text['audit.connected']} · {detected.filter(r => ['codex', 'claude'].includes(r)).join(', ') || text['audit.noCLI']}</p>
      {!models.length && !sample && canRun && <Connect offline={offline} onEnabled={m => { remember(m); choose(m); }}/>}
      {!!models.length && !sample && canRun && <details>
        <summary>{text['audit.manageModels']}</summary>
        <Connect offline={offline} onEnabled={m => { remember(m); choose(m); confirmAnalyst(false); }}/>
      </details>}
      {!canRun && <p>{text['audit.permission']}</p>}
      <fieldset disabled={busy || running} className="audit-line">
        {!!models.length && <>
          <label>{text['audit.model']}<select aria-label={text['audit.model']} value={model}
            onChange={e => { choose(e.target.value); setEffort(''); confirmAnalyst(false); }}>
            {!modelSelected && <option value={model} disabled>{model}</option>}
            {models.map(m => <option key={m}>{m}</option>)}
          </select></label>
          <label>{text['audit.analystEffort']}<select aria-label={text['audit.analystEffort']} value={effort}
            onChange={e => { setEffort(e.target.value); confirmAnalyst(false); }}>
            <option value="">{text['agent.modelDefault']}</option>
            {efforts.codex.map(level => <option key={level} value={level}>{label('effort', level)}</option>)}
          </select></label>
          <button disabled={!canRun || !modelSelected || busy}
            onClick={() => send('save_analyst', { model, effort: effort || null })}>{text['audit.saveAnalyst']}</button>
          {analystSaved && <strong role="status">{text['audit.analystSaved']}</strong>}
        </>}
      </fieldset>
      <small>{text[running ? 'audit.activeModel' : 'audit.nextModel']}</small>
    </section>
    {job && <section aria-live="polite">
      <h2>{running ? <Bot/> : job.state === 'paused' ? <Pause className="audit-paused"/> : <CheckCircle/>}{name(job.reviewing ? 'writing' : job.state === 'completed' ? 'complete' : running ? job.phase : 'paused')}</h2>
      <Location plan={job}/>
      <div className="audit-line"><code title={job.head}>{text['reviewDocs.source']} · {job.head.slice(0, 12)}</code><span>{job.model}</span>
        {job.outline ? <span>{text[job.phase === 'reading' ? 'audit.overview' : 'audit.children']}</span> : <><span>{job.done} / {job.total}</span><span>{text['audit.skipped']} {job.skipped}</span></>}
        {progress && progress !== job && <span>{text[progress === job.consolidation ? 'audit.groups' : 'audit.comparisons']} · {progress.done} / {progress.total}</span>}
        {running && progress && <>{job.reviewing ? <progress/> : <progress value={progress.done} max={progress.total}/>}<button disabled={busy} onClick={() => send('stop')}><Pause size={16}/>{text['audit.stop']}</button></>}
        {job.state === 'paused' && <button className="primary" disabled={!canRun || dirty || busy}
          onClick={() => showResume({ model: analyst?.model ?? job.model, effort: analyst ? analyst.effort ?? '' : job.effort ?? '' })}><Play size={16}/>{text['audit.resume']}</button>}
      </div>
      {job.state==='completed' && job.outline && job.outputDigest && <div className="review-docs">
        <h3>{text['reviewDocs.title']}</h3>
        {job.reviewError && <p role="alert">{job.reviewError}</p>}
        {job.review && <>
          <div className="audit-line"><span>{text['reviewDocs.candidate']}</span>
            <code title={job.review.candidate}>{job.review.candidate.slice(0,12)}</code>
            {job.review.validated && <strong role="status">{text['reviewDocs.validated']}</strong>}
          </div>
          {job.review.history.length>1 && <details><summary>{text['reviewDocs.previous']}</summary>
            {job.review.history.slice(0,-1).map(entry=><div key={entry.candidate}>
              <code>{entry.candidate.slice(0,12)}</code> {entry.validatedAt && text['reviewDocs.validated']}
              <p>{entry.feedback}</p><p>{entry.summary}</p></div>)}</details>}
          {!job.discussion?.some(turn=>!turn.question && turn.candidate===job.review?.candidate) &&
            <p className="audit-text">{job.review.history.at(-1)?.summary}</p>}
        </>}
        {!job.review?.validated && canRun && !job.reviewing && <div className="audit-line">
          <button className="primary" disabled={busy || dirty || !!feedback.trim()}
            onClick={()=>send('validate_docs',{candidate:job.review?.candidate ?? null,draft:job.outputDigest})}>
            {text['reviewDocs.validate']}</button>
          <small>{text[job.review ? 'reviewDocs.note' : 'reviewDocs.exact']}</small>
        </div>}
        {!!job.discussion?.length && <div ref={thread} role="log" className="docs-thread">
          {job.discussion.map((turn,i)=><div key={i}>
            <div className="docs-owner"><strong>{text[turn.question?'reviewDocs.question':'reviewDocs.request']}</strong>
              <p className="audit-text">{turn.feedback}</p></div>
            <div><strong>{text['audit.agent']}</strong>
              <p className="audit-text">{turn.reply}</p></div>
          </div>)}
        </div>}
        {job.reviewing ? <>
          {feedback && <p className="audit-text">{feedback}</p>}
          <strong role="status">{text['reviewDocs.running']}</strong>
        </> : canRun && <>
          <label>{text['reviewDocs.feedback']}<textarea rows={3} maxLength={6000} value={feedback}
            placeholder={text['reviewDocs.example']} onChange={event=>writeFeedback(event.target.value)}/></label>
          <div className="audit-line">
            <button disabled={busy || dirty || !feedback.trim()}
              onClick={()=>send('review_docs',{candidate:job.review?.candidate ?? null,feedback:feedback.trim(),question:true})}>
              {text['reviewDocs.ask']}</button>
            <button disabled={busy || dirty || !feedback.trim()}
              onClick={()=>send('review_docs',{candidate:job.review?.candidate ?? null,feedback:feedback.trim(),question:false})}>
              {text['reviewDocs.change']}</button>
          </div>
          <small>{text['reviewDocs.scope']}</small>
        </>}
      </div>}
      {running && job.phase === 'synthesis' && <small>{text['audit.progressHint']}</small>}
      {job.measurements && <>
        <div className="audit-line">
          {job.effort && <span>{text['agent.effort']} · {label('effort', job.effort)}</span>}
          {data.outlineCounts ? <>
            <span>{text['audit.mainCount']} · {data.outlineCounts.main}</span>
            <span>{text['audit.childCount']} · {data.outlineCounts.children}</span>
          </> : <>
            <span>{text['audit.measures']} · {job.measurements.candidates}</span>
            <span>{text['audit.located']} · {job.measurements.located}</span>
            {job.consolidation && <strong>{text['audit.requirements']} · {job.consolidation.requirements}</strong>}
          </>}
          {!!job.consolidation?.rejected && <span>{text['audit.rejected']} · {job.consolidation.rejected}</span>}
          <span>{text['audit.calls']} · {job.measurements.calls}</span>
          {job.lastToolCalls !== undefined && <span>{text['audit.lastTools']} · {job.lastToolCalls}</span>}
          <span>{text['audit.providerTime']} · {Math.round(job.measurements.providerMs / 1000)}</span>
        </div>
        <small>{text['audit.rangeHint']}</small>
      </>}
      {job.histories?.map(h => <div className="audit-line" key={h.repository}>
        <code>{h.repository}</code>
        <span>{text['audit.historyCount']} · {h.touched} / {h.total}</span>
        <span>{text['audit.attributed']} · {h.attributed}</span>
        {h.partial && <strong>{text['audit.historyPartial']}</strong>}
      </div>)}
      {reason && <p role="alert">{reason}</p>}
      {job.state === 'paused' && <p>{text['audit.resuming']}</p>}
      {job.state !== 'completed' && <>
        {!job.outline && <strong>{text['audit.processed']} · {job.batches ?? 0}</strong>}
        {!!job.active?.length && <div><h3>{text['audit.current']}</h3>
          {job.active.map(path => <code key={path} className="audit-file">{path}</code>)}</div>}
        {!!job.partial?.length && <section className="audit-partial">
          <h3>{text['audit.provisional']}</h3><p>{text['audit.draftHint']}</p>
          {job.partial.map((r, i) => <details key={r.batch} open={!i}>
            <summary>{text['audit.batch']} {r.batch}</summary>
            <strong>{text['audit.specs']}</strong><p className="audit-text">{r.specifications}</p>
            <strong>{text['audit.architecture']}</strong><p className="audit-text">{r.architecture}</p>
          </details>)}
        </section>}
        {!!job.recent?.length && <details open><summary>{text['audit.recent']}</summary>
          {job.recent.map(path => <code key={path} className="audit-file">{path}</code>)}</details>}
      </>}
      {job.sourceAudit && <small>{text['audit.from']} · {job.sourceAudit}</small>}
      {data.canConsolidate && <div><button className="primary" disabled={!canRun || !modelSelected || busy || dirty}
        onClick={() => { chooseApp(''); allowExtra(false); setReopen([]); show('consolidate'); }}>{text['audit.consolidate']}</button></div>}
      {job.summary && !job.review && <><strong>{job.summary.message}</strong>
        {(['specifications', 'architecture', 'tests', 'conflicts', 'gaps'] as const).map(field => job.summary![field] &&
          <details key={field} open={field === 'specifications'}><summary>{name(field === 'specifications' ? 'specs' : field)}</summary>
            <p className="audit-text">{job.summary![field]}</p>
            {field === 'specifications' && (job.consolidation?.requirements ?? 0) > 20 && <small>{text['audit.preview']}</small>}</details>)}
        <h3>{text['audit.outputs']}</h3>
        {job.outputs.map(path => <code key={path}>{path}</code>)}
        <p>{text['audit.result']}</p></>}
    </section>}
    {!sample && <GuidedStages/>}
    <fieldset disabled={busy || running}>
      <section>
        <h2><FolderSearch/>{text['audit.inventory']}</h2>
        <p>{text['audit.local']}</p>
        {!!inventory.modules.length && <><h3>{text['audit.modules']}</h3><p>{text['audit.moduleHelp']}</p>
          {inventory.modules.map(m => <label className="audit-line" key={m.path}>
            <input type="checkbox" checked={m.selected} disabled={!m.head || m.state === 'inconsistent'}
              onChange={() => send('select', { modules: m.selected ? modules.filter(p => p !== m.path && !p.startsWith(m.path + '/')) : [...modules, m.path] })}/>
            <code>{m.path}</code><strong>{name(m.state)}</strong>
            <small>{text['audit.pinned']} {m.pin.slice(0, 12)} {m.head && text['audit.checkout']} {m.head?.slice(0, 12)} {m.inspected && text['audit.inspected']} {m.inspected?.slice(0, 12)}</small>
          </label>)}</>}
        <div className="audit-groups">{kinds.map(kind => {
          const count = inventory.files.filter(f => f.kind === kind).length;
          return <button key={kind} aria-pressed={kind === filter} onClick={() => { select(filter === kind ? '' : kind); find(''); }}>
            {name(kind)}<strong>{count || name(inventory.head ? 'none' : 'unseen')}</strong>
          </button>;
        })}</div>
        <div className="audit-line"><input type="search" aria-label={text['audit.find']} placeholder={text['audit.find']} value={search}
          onChange={e => { find(e.target.value); select(''); }}/><small>{text['audit.files']} · {matches.length}</small></div>
        <div className="audit-list">
          {matches.slice(0, limit).map(f => <div key={f.path}>
            <code>{f.path}</code>
            <select aria-label={format('audit.classify', { path: f.path })} value={types.get(f.path) ?? ''}
              onChange={e => {
                const remaining = links.filter(l => l.path !== f.path);
                change({ links: e.target.value ? [...remaining, { path: f.path, kind: e.target.value as Category }] : remaining });
              }}>
              <option value="">{text['audit.unlinked']}</option>
              {kinds.map(kind => <option key={kind} value={kind}>{name(kind)}</option>)}
            </select>
            {f.excluded ? <small>{name(f.excluded)}</small> : <label><input type="checkbox" checked={!omitted.has(f.path)}
              onChange={() => change({ omit: omitted.has(f.path) ? omit.filter(p => p !== f.path) : [...omit, f.path] })}/>{text['audit.eligible']}</label>}
          </div>)}
          {matches.length > limit && <button onClick={() => more(limit + 100)}>{text['audit.more']}</button>}
        </div>
        {links.filter(l => !paths.has(l.path)).map(l => <small key={l.path}>{text['audit.unavailable']} · {l.path}</small>)}
        {saveButton}
      </section>
      {!running && <section>
        <h2><Play/>{text['audit.launch']}</h2>
        <div className="audit-line">
          {modelSelected && <span>{model} · {effort ? label('effort', effort) : text['agent.modelDefault']}</span>}
          {!!models.length && <button className="primary" disabled={!run} onClick={() => { chooseApp(''); allowExtra(false); show('run'); }}><Play size={16}/>{text[job ? 'audit.check' : 'audit.review']}</button>}
        </div>
        {!canRun && <p>{text['audit.permission']}</p>}
        {!models.length && sample && <p>{text['audit.noModel']}</p>}
        {(!inventory.head || !data.plan.target) && <p>{text['audit.missingHead']}</p>}
        {dirty && <p>{text['audit.return']}</p>}
      </section>}
    </fieldset>
    </div>
    {resume && job && <Dialog close={() => showResume(undefined)} className="audit-review">
      <h2 id="dialog-heading">{text['audit.resume']}</h2>
      <Location plan={job}/>
      <code>{job.head}</code>
      {data.upgradeOverview && <p>{text['audit.upgradeOverview']}</p>}
      {job.outline ? <p>{text['audit.resumeOutline']}</p> : <p>{text['audit.resumeScope']} · {job.batches ?? 0}</p>}
      <label>{text['audit.model']} <select aria-label={text['audit.model']} value={resume.model}
        onChange={e => showResume({ model: e.target.value, effort: '' })}>
        {!models.includes(resume.model) && <option value={resume.model} disabled>{resume.model}</option>}
        {models.map(m => <option key={m}>{m}</option>)}
      </select></label>
      <label>{text['agent.effort']} <select aria-label={text['agent.effort']} value={resume.effort}
        onChange={e => showResume({ ...resume, effort: e.target.value })}>
        <option value="">{text['agent.modelDefault']}</option>
        {efforts.codex.map(level => <option key={level} value={level}>{label('effort', level)}</option>)}
      </select></label>
      <div className="audit-line"><button data-focus onClick={() => showResume(undefined)}>{text['audit.cancel']}</button>
        <button className="primary" disabled={!models.includes(resume.model)}
          onClick={() => send('resume', { model: resume.model, effort: resume.effort || null })}>{text['audit.confirmResume']}</button>
      </div>
    </Dialog>}
    {review && <Dialog close={() => show(false)} className="audit-review">
      <h2 id="dialog-heading">{text[review === 'run' ? 'audit.agent' : 'audit.consolidate']}</h2>
      <div className="audit-options">
        <div><small>{text['audit.model']}</small><strong>{model}</strong></div>
        <label>{text['agent.effort']} <select aria-label={text['agent.effort']} value={effort} onChange={e => setEffort(e.target.value)}>
          <option value="">{text['agent.modelDefault']}</option>
          {efforts.codex.map(level => <option key={level} value={level}>{label('effort', level)}</option>)}
        </select></label>
      </div>
      <label className="audit-scope"><input type="checkbox" checked={sources} onChange={e => { allowSources(e.target.checked); setReopen([]); allowExtra(false); chooseApp(''); }}/> {text[data.outlineReady && review === 'run' ? 'audit.fullWorkspace' : 'audit.sources']}</label>
      {review === 'consolidate' && sources && data.omittedPaths.length > 0 && <details>
        <summary>{text['audit.reopen']} · {reopen.length} / {data.omittedPaths.length}</summary>
        <p>{text['audit.reopenHint']}</p>
        <div className="audit-line">
          {!!data.omittedTests.length && <button onClick={() => setReopen([...new Set([...reopen, ...data.omittedTests])])}>
            {text['audit.addTests']} · {data.omittedTests.length}</button>}
          <button onClick={() => setReopen(data.omittedPaths)}>{text['audit.addOmitted']}</button>
          <button onClick={() => setReopen([])}>{text['audit.clearOmitted']}</button>
        </div>
        {data.omittedPaths.map(path => <label key={path} className="audit-line">
          <input type="checkbox" checked={reopen.includes(path)}
            onChange={event => setReopen(event.target.checked ? [...reopen, path] : reopen.filter(p => p !== path))}/>
          <code>{path}</code>
        </label>)}
      </details>}
      {sources && apps.length > 0 && <label>{text['audit.browser']} <select value={selectedApp ?? ''} onChange={event => { chooseApp(event.target.value); allowExtra(false); }}>
        <option value="">{text['audit.noPreview']}</option>
        {apps.map(path => <option key={path}>{path}</option>)}
      </select></label>}
      {selectedApp && <><p>{text['audit.browserHint']}</p>
        <label><input type="checkbox" checked={extra} onChange={event => allowExtra(event.target.checked)}/> {text['audit.appInputs']}</label></>}
      {review === 'consolidate' && sources && <details><summary>{text['audit.total']} · {data.savedPaths.length}</summary>
        {data.savedPaths.map(path => <code key={path}>{path}</code>)}</details>}
      {(['reading', 'synthesis', 'functional'] as const).map(key => (!outline || key !== 'synthesis') && (review === 'run' || key === 'functional') &&
        <details key={key}><summary>{outline ? text[key === 'reading' ? 'audit.overview' : 'audit.children'] : name('preview_' + key)}</summary>
          <p className="audit-text">{(outline ? outlinePrompts(data, reviewBrief, data.parts.role, data.commitGuide) : auditPrompts(data, history, reviewBrief, data.parts, sources, selectedApp))[key]}</p>
        </details>)}
      {review === 'consolidate' && job ? <>
        <p>{text['audit.reuse']}</p>
        <code>{job.branch} · {job.head}</code>
        <strong>{text['audit.measures']} · {job.measurements?.candidates}</strong>
      </> : <>
      {outline ? <p>{text['audit.topDown']}</p> : <><p>{text['audit.send']}</p><p>{text['audit.notice']}</p></>}
      <code>{data.plan.target} · {inventory.head}</code>
      {inventory.modules.filter(m => m.selected).map(m => <code key={m.path}>{m.path} · {m.inspected ?? m.head}</code>)}
      {!outline && <><details><summary>{text['audit.total']} · {eligible.length}</summary>{eligible.map(f => <code key={f.path}>{f.path}</code>)}</details>
      <div className="audit-line"><label><input type="checkbox" checked={history}
        onChange={e => includeHistory(e.target.checked)}/>{text['audit.history']}</label></div>
      <p>{text['audit.historyInfo']}</p></>}</>}
      <Location plan={data.plan}/>
      {job && review === 'run' && <p>{text['audit.new']}</p>}
      <div className="audit-line"><button data-focus onClick={() => show(false)}>{text['audit.cancel']}</button>
        <button className="primary" onClick={() => send(review, { model, sources, outline, reopen: review === 'consolidate' && sources && reopen.length ? reopen : undefined, app: selectedApp, appInputs: !!selectedApp && extra, history: review === 'run' ? !outline && history : undefined, effort: effort || undefined })}>{text[review === 'run' ? 'audit.start' : 'audit.confirmConsolidate']}</button></div>
    </Dialog>}
  </div>;
}
