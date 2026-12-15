import { useEffect, useRef, useState } from 'react';
import { Bot, Check, ChevronRight, Copy, FileText, GitFork, LockKeyhole, Save, Settings } from 'lucide-react';
import type { printWorker } from '../../packages/core/print/worker.js';
import type { AgentView } from '../../packages/core/agent-settings.js';
import { advisory, efforts, sessionGroups, sessionChoice, sourcesFor } from '../../packages/core/agent-options.js';
import type { ModelCatalogView } from '../../packages/core/model-catalog.js';
import { request, type WorkerStatus } from './api.js';
import { format, text } from './language.js';
import { useRead } from './use-read.js';
import { Dialog, label } from './shared.js';
import { AgentSessions } from './agent-sessions.js';
import './agents.css';

type Stage = AgentView['stages'][number];
type Profile = AgentView['profiles'][number];
type Models = WorkerStatus['worker']['declared_models'];
type Selection = { guide?: boolean; create?: boolean; stage?: string; agent?: string };
type Props = { back?: () => void; ticket?: string; models: Models; refresh?: number; column?: string; close?: () => void; saved?: (draft: boolean) => void };
const stageName = (id: string) => label('stage', id);
const effortName = (id?: string) => id ? label('effort', id) : text['agent.modelDefault'];
const settings = (p: Profile) => ({
  name: p.name, runner: p.runner, model: p.model, effort: String(p.effort ?? 'default'), markdown: p.markdown
});
const sessionName = (id: string) => id === 'self' ? text['agent.sessionSelf'] : id === 'fresh' || id === 'fresh_independent'
  ? label('policy', id) : format('agent.sessionOther', { stage: stageName(id) });
const scopeNote = (data: AgentView) => text[data.scope === 'project' ? 'agent.project' :
  data.scope === 'live' ? 'agent.live' : 'agent.practice'];

function GuideEditor({ data, close, saved }: { data: AgentView; close: () => void; saved: (next: AgentView) => void }) {
  const [guide, edit] = useState(data.guide?.markdown ?? '');
  const [busy, wait] = useState(false);
  const [error, fail] = useState('');
  async function save() {
    wait(true);
    try {
      saved(await request<AgentView>('agents', { body: { guide }, revision: data.revision, id: crypto.randomUUID() }));
    } catch (e) { fail((e as Error).message); }
    finally { wait(false); }
  }
  return <Dialog className="agent-editor" close={() => { if (!busy) close(); }}>
    <h2 id="dialog-heading">{text['agent.guide']}</h2>
    <form onSubmit={e => { e.preventDefault(); void save(); }}>
      <p className="hint">{text['agent.guideHint']}</p>
      <fieldset disabled={busy || data.conflict}>
        <textarea data-focus className="agent-file" aria-label={text['agent.guide']} value={guide}
          onChange={e => edit(e.target.value)} spellCheck={false} required maxLength={32000}/>
        <code>{data.guide?.path}</code>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <footer>
        <button type="button" className="subtle" disabled={busy} onClick={close}>{text['board.cancel']}</button>
        <button className="primary" type="submit" disabled={busy || data.conflict || !guide.trim() || guide === data.guide?.markdown}>
          <Save size={16}/>{text['agent.saveNow']}
        </button>
      </footer>
    </form>
  </Dialog>;
}

function Editor({ data, selection, models, close, saved }: {
  data: AgentView; selection: Selection; models: Models; close: () => void; saved: (next: AgentView) => void;
}) {
  if (selection.guide) return <GuideEditor {...{ data, close, saved }}/>;
  const stage = data.stages.find(s => s.id === selection.stage);
  const initial = data.profiles.find(p => p.id === (selection.agent ?? stage?.agent_id))
    ?? (stage && data.scope === 'project' ? data.profiles[0] : undefined);
  const title = selection.stage ? stageName(selection.stage) : initial?.name;
  if (!initial) return <Dialog className="agent-editor passive" close={close}>
    <div className="eyebrow"><Settings size={16}/>{stage && label('mode', stage.mode)}</div>
    <h2 id="dialog-heading" data-focus tabIndex={-1}>{title}</h2>
    <p>{text['agent.noAgent']}</p>
    {stage?.action && <code>{stage.action}</code>}
    {stage?.gates.map(g => <code key={g.type}>{g.type}{g.scope && ' · ' + g.scope}</code>)}
  </Dialog>;
  return <EditorForm create={selection.create} {...{ data, models, stage, initial, close, saved }}/>;
}

function EditorForm({ data, stage, initial, models, close, saved, create = false }: { create?: boolean;
  data: AgentView; stage?: Stage; initial: Profile; models: Models; close: () => void; saved: (next: AgentView) => void;
}) {
  const optional = !!stage && data.scope === 'project' && advisory(stage);
  const [none, unassign] = useState(optional && !stage?.agent_id);
  const [group, setGroup] = useState(stage?.session_group ?? 'default');
  const [profile, choose] = useState(initial);
  const [draft, update] = useState({ ...settings(initial), ...(create && { name: '' }) });
  const [file, showFile] = useState(!stage);
  const [copy, duplicate] = useState(create);
  const [stageEffort, setStageEffort] = useState<string>(stage?.effort ?? 'default');
  const [sharedAuthor, shareAuthor] = useState(false);
  const [prompt, setPrompt] = useState(stage?.prompt ?? '');
  const [session, resume] = useState(() => stage ? sessionChoice(data.stages, stage) : '');
  const [busy, working] = useState(false);
  const [error, fail] = useState('');
  const pending = useRef({ key: '', body: '' });
  const practice = data.scope === 'practice';
  const [discovery, refreshModels] = useState(0);
  const [allowing, setAllowing] = useState(false);
  const catalog = useRead<ModelCatalogView>(practice ? undefined : 'agents/models', discovery, true);
  const runner = draft.runner === 'codex' || draft.runner === 'claude' ? draft.runner : undefined;
  const report = runner ? catalog.data?.[runner] : undefined;
  const selectedModel = report?.models.find(option => option.model === draft.model);
  const modelIssue = report?.issue;
  const issueText = modelIssue && text[('error.' + modelIssue) as keyof typeof text];
  const review = stage?.session_policy === 'fresh_independent';
  const guide = data.scope !== 'project' && stage?.id === 'human_validation';
  const claude = profile.read_only && profile.allowed_roles.join() === 'reviewer' &&
    (data.scope === 'project' || (data.scope === 'live' && (models.some(m => m.runner === 'claude') || !!catalog.data?.claude.models.length)));
  const locked = optional || review || guide || stage?.id === 'spec';
  const allowed = data.scope === 'project' ? data.profiles : data.profiles.filter(p => p.allowed_roles.includes(stage?.role ?? ''));
  const other = stage && !copy ? sourcesFor(data.stages, stage, profile.id) : [];
  const sessions = locked ? [session] : ['fresh', 'self', ...other.map(s => s.id)];
  const changed = copy || JSON.stringify(draft) !== JSON.stringify(settings(profile));
  const newSession = stage && !locked && session !== sessionChoice(data.stages, stage);
  const newPrompt = stage && prompt !== (stage.prompt ?? '');
  const changedEffort = stage && stageEffort !== (stage.effort ?? 'default');
  const newGroup = optional && !copy && (group !== (stage?.session_group ?? 'default') || profile.id !== stage?.agent_id);
  const dirty = none ? !!stage?.agent_id || newPrompt : changed || changedEffort || newSession || newPrompt || newGroup || initial.id !== profile.id;
  const assigned = copy ? [] : profile.used_by;
  const linked = stage?.id === 'dev' && data.stages.some(s => s.id === 'human_validation');
  const used = [...new Set([...assigned, ...(stage ? [stage.id] : []), ...(linked ? ['human_validation'] : [])])];
  const options = (runner: string) => {
    const declared = models.filter(m => m.runner === runner).map(m => m.model);
    const suggestions = declared.length ? declared : runner === 'codex' ? ['gpt-6.3-astra', 'gpt-6.2-sol'] :
      runner === 'claude' && data.scope === 'project' ? ['claude-opus-5-5'] : [];
    const reported = runner === 'codex' || runner === 'claude' ? catalog.data?.[runner].models ?? [] : [];
    return [...new Set([...reported.map(item => item.model), ...suggestions, ...data.profiles.map(p => p.runner === runner && p.model || '').filter(Boolean)])];
  };
  const names = draft.runner ? options(draft.runner) : [];
  const levels = selectedModel?.efforts ?? (runner ? efforts[runner] : []);
  const currentEffort = stage && !file ? stageEffort : draft.effort;
  async function allowModel() {
    if (!runner || !selectedModel || !catalog.data || allowing) return;
    setAllowing(true);
    fail('');
    try {
      await request('agents/models', {
        revision: catalog.data.revision, id: crypto.randomUUID(), body: { runner, model: selectedModel.model }
      });
      refreshModels(n => n + 1);
    } catch (e) { fail((e as Error).message); }
    finally { setAllowing(false); }
  }
  function select(id: string) {
    unassign(!id);
    if (!id) return;
    const p = allowed.find(item => item.id === id)!;
    choose(p);
    if (optional) setGroup(id === stage?.agent_id ? stage.session_group ?? 'default' : sessionGroups(data.stages, p)[0]!);
    update(settings(p));
    if (stage && !locked) resume(id === initial.id ? sessionChoice(data.stages, stage) : 'self');
    fail('');
  }
  async function save() {
    if (busy || !dirty) return;
    const body = none ? { stage: stage?.id, ...(stage?.agent_id && { agent: null }), ...(newPrompt && { prompt }) } :
      { stage: stage?.id, agent: profile.id, ...(newGroup && { group }), ...(copy && { copy }), ...(sharedAuthor && { shared_author: true }),
      ...(changedEffort && { effort: stageEffort }), ...(newPrompt && { prompt }), ...(changed && { settings: draft }), ...(newSession && { session }) };
    const encoded = JSON.stringify(body);
    if (pending.current.body !== encoded) pending.current = { body: encoded, key: crypto.randomUUID() };
    working(true);
    fail('');
    try {
      saved(await request<AgentView>('agents', { body, revision: data.revision, id: pending.current.key }));
    } catch (e) { fail((e as Error).message); }
    finally { working(false); }
  }
  const title = stage ? stageName(stage.id) : profile.name;
  return <Dialog className="agent-editor" close={() => { if (!busy) close(); }}>
    <div className="eyebrow"><Bot size={17}/>{text['board.agents']} · {none ? text['board.none'] : copy ? text['agent.new'] : profile.name}</div>
    <h2 id="dialog-heading">{create ? text['sessions.newAgent'] : title}</h2>
    <form onSubmit={event => { event.preventDefault(); void save(); }}>
      <fieldset disabled={busy || data.conflict}>
        {create && <label>{text['sessions.template']}<select value={sharedAuthor ? 'shared-author' : profile.id} onChange={event => {
          const shared = event.target.value === 'shared-author';
          const selected = data.profiles.find(p => shared ? p.allowed_roles.includes('analysis') : p.id === event.target.value)!;
          shareAuthor(shared);
          choose(selected); update({ ...settings(selected), name: draft.name });
        }}>{data.profiles.map(p => <option value={p.id} key={p.id}>{p.name} · {p.allowed_roles.join(', ')}</option>)}
          {data.scope !== 'project' && data.profiles.some(p => p.allowed_roles.includes('analysis')) &&
            <option value="shared-author">{text['sessions.sharedAuthor']}</option>}</select></label>}
        {sharedAuthor && <small>{text['sessions.rolesInfo']}</small>}
        {stage && <div className="agent-select">
          <label>{text['settings.agent']}
            <select aria-label={text['settings.agent']} value={none ? '' : profile.id} disabled={guide || changed} onChange={e => select(e.target.value)}>
              {optional && <option value="">{text['board.none']}</option>}
              {allowed.map(p => <option value={p.id} key={p.id}>{copy && p.id === profile.id ? draft.name : p.name}</option>)}
            </select>
          </label>
          {!none && !guide && !copy && <button className="subtle" type="button" onClick={() => {
            duplicate(true);
            showFile(true);
            update({ ...draft, name: format('agent.copy', { name: draft.name }) });
            if (!locked && session !== 'fresh') resume('self');
          }}><Copy size={15}/>{text['agent.duplicate']}</button>}
        </div>}
        {optional && <small>{text['agent.advisory']}</small>}
        {!none && <>
        {changed && !copy && stage && !guide && <small>{text['agent.unsaved']}</small>}
        {stage && <div className="agent-tabs">
          <button type="button" aria-pressed={!file} onClick={() => showFile(false)}><GitFork size={15}/>{text['settings.stage']}</button>
          <button type="button" aria-pressed={file} onClick={() => showFile(true)}><FileText size={15}/>{text['agent.markdown']}</button>
        </div>}
        {file && <label>{text['settings.name']}<input data-focus={!stage || undefined} required disabled={guide} value={draft.name}
          maxLength={100} onChange={e => update({ ...draft, name: e.target.value })}/></label>}
        <div className="agent-options">
          <label>{text['settings.runner']}<select aria-label={text['settings.runner']} value={draft.runner ?? ''}
            disabled={guide || (data.scope !== 'project' && !claude && draft.runner !== 'claude')} onChange={e => {
              const runner = e.target.value || null;
              update({ ...draft, runner, model: runner ? options(runner)[0] ?? null : null, effort: 'default' });
            }}>
            {data.scope === 'project' && <option value="">{text['board.none']}</option>}
            {practice ? <option value="local">{text['lab.localAgent']}</option> : <>
              <option value="codex">{text['runner.codex']}</option>
              {(claude || draft.runner === 'claude') && <option value="claude">{text['runner.claude']}</option>}
            </>}
          </select></label>
          <label>{text['settings.model']}<select aria-label={text['settings.model']} disabled={guide || practice || !draft.runner}
            required={!!draft.runner} value={draft.model ?? ''} onChange={e => update({ ...draft, model: e.target.value, effort: 'default' })}>
            {!names.length && <option value="">{text['settings.unset']}</option>}
            {names.map(m => <option value={m} key={m}>{m}</option>)}
          </select></label>
          <label>{text['agent.effort']}<select aria-label={text['agent.effort']} disabled={(guide && file) || !levels.length} value={stage && !file ? stageEffort : draft.effort}
            onChange={e => stage && !file ? setStageEffort(e.target.value) : update({ ...draft, effort: e.target.value })}>
            <option value="default">{stage && !file ? text['sessions.inherit'] + ' · ' + effortName(profile.effort) : effortName()}</option>
            {currentEffort !== 'default' && !levels.some(level => level === currentEffort) &&
              <option value={currentEffort} disabled>{effortName(currentEffort)}</option>}
            {levels.map(id => <option value={id} key={id}>{effortName(id)}</option>)}
          </select></label>
        </div>
        {runner && !guide && <div className="agent-tabs">
          <button type="button" className="subtle" disabled={catalog.loading}
            onClick={() => refreshModels(n => n + 1)}>{text['agent.refreshModels']}</button>
          {catalog.loading && <small role="status">{text['agent.modelLoading']}</small>}
          {!catalog.loading && (catalog.error || modelIssue) && <small role="status">
            {catalog.error || (typeof issueText === 'string' ? issueText : text['agent.modelEmpty'])}</small>}
          {report?.models.length && draft.model && !selectedModel ? <small>{text['agent.modelMissing']}</small> : null}
          {selectedModel && !selectedModel.allowed && <>
            <small>{text['agent.modelPermission']}</small>
            <button type="button" className="subtle" disabled={allowing || catalog.loading} onClick={allowModel}>
              {text['agent.allowModel']}</button>
          </>}
        </div>}
        {draft.runner === 'claude' && <small>{text[data.scope === 'live' ? 'claude.scope' : 'claude.project']}</small>}
        {!!used.length && <small className="agent-affects">{format('agent.shared', { stages: used.map(stageName).join(', ') })}</small>}
        {file ? <>
          <label>{text['agent.instructions']}<textarea className="agent-file" aria-label={text['agent.instructions']} value={draft.markdown} required readOnly={guide}
            maxLength={32000} spellCheck={false} onChange={e => update({ ...draft, markdown: e.target.value })}/></label>
          {!copy && <code>{profile.instructions}</code>}
          <small>{text['agent.versioned']}</small>
        </> : <>
          {optional ? <label>{text['agent.session']}
            <select disabled={copy} aria-label={text['agent.session']} value={group} onChange={e => setGroup(e.target.value)}>
              {sessionGroups(data.stages, profile).map((g, i) => <option key={g} value={g}>
                {format('sessions.name', { number: i + 1 })} {data.stages.filter(s => s.id !== stage?.id &&
                  s.agent_id === profile.id && (s.session_group ?? 'default') === g).map(s => stageName(s.id)).join(', ')}
              </option>)}
            </select>
          </label> : <>
          <label>{text['agent.session']}<select disabled={locked} aria-label={text['agent.session']} value={session} onChange={e => resume(e.target.value)}>
            {sessions.map(id => <option value={id} key={id}>{sessionName(id)}</option>)}
          </select></label>
          <small className="agent-session">{locked && <LockKeyhole size={13}/>}
            {text[review ? 'agent.lockReview' : guide ? 'agent.lockGuide' : locked ? 'agent.lockSpec' : 'agent.canResume']}</small></>}
        </>}
        </>}
        {stage && (none || !file) && <>
          <label>{text['agent.prompt']}<textarea data-focus aria-label={text['agent.prompt']} value={prompt} required={!!stage?.prompt}
            placeholder={text['agent.promptHint']} maxLength={12000} onChange={e => setPrompt(e.target.value)}/></label>
          {stage.prompt_file && <code>{stage.prompt_file}</code>}
        </>}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <p className="hint">{scopeNote(data)}</p>
      <footer>
        <button type="button" className="subtle" disabled={busy} onClick={close}>{text['board.cancel']}</button>
        <button className="primary" type="submit" disabled={!dirty || busy || data.conflict || !draft.name.trim() ||
          !draft.markdown.trim() || (!!newPrompt && !prompt.trim())}><Save size={16}/>
          {text[create ? 'sessions.createAgent' : data.scope === 'project' ? 'agent.saveNow' : 'agent.save']}
        </button>
      </footer>
    </form>
  </Dialog>;
}

type Access = ReturnType<ReturnType<typeof printWorker>['projectAccess']>;
function ProjectAccess({ ticket, back, revision }: Pick<Props, 'ticket' | 'back'> & { revision: string }) {
  const route = 'agents/access' + (ticket ? '/' + ticket : '');
  const [view, set] = useState<Access>();
  const [error, fail] = useState('');
  const [busy, save] = useState(false);
  const [read, reload] = useState(0);
  useEffect(() => {
    let current = true;
    set(undefined);
    request<Access>(route).then(v => { if (current) { set(v); fail(''); } },
      e => { if (current) fail(e.message); });
    return () => { current = false; };
  }, [route, revision, read]);
  async function act(action: 'authorize' | 'revoke') {
    if (!view || busy) return;
    save(true);
    try {
      set(await request<Access>(route, { body: { action }, revision: view.revision, id: crypto.randomUUID() }));
      fail('');
    } catch (e) { fail((e as Error).message); }
    finally { save(false); }
  }
  const claude = view?.profiles.some(p => p.runner === 'claude');
  return <section className="project-access" aria-label={text['projectAccess.title']}>
    <h3>{text['projectAccess.title']}</h3>
    {ticket && <small>{text['projectAccess.pinned']} <code>{ticket.slice(0, 11)}</code></small>}
    {error && <p role="alert">{error}</p>}
    {view && <>
      <p>{text['projectAccess.scope']}</p><p>{text[claude ? 'claude.explain' : 'agents.explain']}</p>
      <details><summary>{text['agent.view']}</summary>{view.profiles.map(p => <section key={p.id}>
        <strong>{p.name} · {p.runner && label('runner', p.runner)}</strong> <code>{p.model} · {effortName(p.effort)}</code>
        {view.notes && <p>{view.notes[p.id]}</p>}
        {view.stages.filter(s => s.agent_id === p.id).map(s => <p key={s.id}>{stageName(s.id)} · {effortName(s.effort ?? p.effort)} · {s.prompt}</p>)}
      </section>)}</details>
      <p role="status">{text[view.approved ? 'projectAccess.enabled' : 'projectAccess.unapproved']}</p>
      {view.authorIssue && <p role="alert">{view.authorIssue}</p>}
      {claude && <p>{view.issue ? view.issue + ' ' + text['claude.wait'] :
        text[view.reviewApproved ? 'claude.signedIn' : 'projectAccess.reviewPending']}</p>}
    </>}
    <div className="agent-tabs">
      {view && (!view.approved || (claude && !view.reviewApproved && !view.issue)) &&
        <button className="primary" disabled={busy || !!view.authorIssue} onClick={() => act('authorize')}>{text['projectAccess.enable']}</button>}
      {view?.hasGrants && <button className="subtle" disabled={busy} onClick={() => act('revoke')}>{text['projectAccess.revoke']}</button>}
      <button className="subtle" disabled={busy} onClick={() => reload(n => n + 1)}>{text['projectAccess.check']}</button>
      {back && <button className="subtle" onClick={back}>{text['projectAccess.return']}</button>}
    </div>
  </section>;
}

export default function Agents({ models, refresh, column, close, saved, ticket, back }: Props) {
  const [data, set] = useState<AgentView>();
  const [error, fail] = useState('');
  const [installing, install] = useState(false);
  const [files, showFiles] = useState(false);
  const [edit, select] = useState<Selection | undefined>(column ? { stage: column } : undefined);
  const [notice, report] = useState('');
  useEffect(() => {
    let current = true;
    request<AgentView>('agents').then(view => { if (current) { set(view); fail(''); report(''); } },
      e => { if (current) fail(e.message); });
    return () => { current = false; };
  }, [refresh]);
  if (!data || error) {
    const message = <p role={error ? 'alert' : 'status'} id="agent-loading">{error || text['board.loading']}</p>;
    return close && error ? <Dialog heading="agent-loading" close={close}>{message}</Dialog> : message;
  }
  async function addDefaults() {
    install(true);
    try {
      set(await request<AgentView>('agents', { body: { install_defaults: true }, revision: data!.revision, id: crypto.randomUUID() }));
      report(text['agent.saved']);
    } catch (e) { report((e as Error).message); }
    finally { install(false); }
  }
  const done = () => { select(undefined); close?.(); };
  const editor = edit && <Editor data={data} selection={edit} close={done} models={models} saved={next => {
    set(next);
    report(text['agent.saved']);
    saved?.(false);
    done();
  }}/>;
  if (column) return editor;

  return <section className="agent-page">
    {data.scope === 'live' && <details className="access-disclosure" open={ticket ? true : undefined}><summary>{text['projectAccess.title']}</summary>
      <ProjectAccess key={ticket} ticket={ticket} back={back} revision={data.revision}/></details>}
    <div className="agent-tabs">
      <button aria-pressed={!files} onClick={() => showFiles(false)}><GitFork size={16}/>{text['sessions.tab']}</button>
      <button aria-pressed={files} onClick={() => showFiles(true)}><FileText size={16}/>{text['agent.byFile']}</button>
      {notice && <small role="status"><Check size={15}/>{notice}</small>}
    </div>
    <p>{text[files ? 'agent.profileIntro' : 'sessions.intro']}</p>
    <p className="hint">{scopeNote(data)}</p>
    {data.conflict && <p role="alert">{text['settings.conflict']}</p>}
    <button className="primary" disabled={!data.profiles.length || data.conflict}
        onClick={() => { showFiles(true); select({ create: true, agent: data.profiles[0]!.id }); }}>{text['sessions.newAgent']}</button>
    {files && data.missingDefaults && <button className="subtle" disabled={installing || data.conflict}
      onClick={addDefaults}>{text['agent.addDefaults']}</button>}
    {files && data.scope === 'project' && <button className="subtle" onClick={() => select({ guide: true })}>
      <FileText size={16}/>{text['agent.guide']}</button>}
    {files ? <>
      <div className="agent-table">
        <div className="agent-row agent-head" aria-hidden="true">
          <span>{text['settings.agent']}</span><span>{text['settings.usedBy']}</span><span>{text['settings.model']}</span>
          <span>{text['agent.effort']}</span><span>{text['settings.runner']}</span>
        </div>
        {data.profiles.map(p => <button key={p.id} className="agent-row" aria-label={format('agent.edit', { agent: p.name })}
          onClick={() => select({ agent: p.id })}>
          <strong><FileText size={16}/>{p.name}</strong><span>{p.used_by.map(stageName).join(', ') || text['board.none']}</span>
          <code>{p.model ?? text['settings.unset']}</code><span>{effortName(p.effort)}</span>
          <span>{p.runner ? label('runner', p.runner) : text['board.none']}</span><ChevronRight size={16}/>
        </button>)}
      </div>
    </> : <AgentSessions data={data} edit={id => select({ stage: id })} saved={next => {
      set(next); report(text['agent.saved']);
    }}/>}
    {editor}
  </section>;
}
