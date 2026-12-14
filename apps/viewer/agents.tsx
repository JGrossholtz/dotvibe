import { useEffect, useRef, useState } from 'react';
import { Bot, Check, ChevronRight, Copy, FileText, GitFork, LockKeyhole, Save, Settings } from 'lucide-react';
import type { AgentView } from '../../packages/core/agent-settings.js';
import { efforts, sessionChoice, sourcesFor } from '../../packages/core/agent-options.js';
import { request, type WorkerStatus } from './api.js';
import { format, text } from './language.js';
import { Dialog, label } from './shared.js';
import { WorkflowReview } from './workflow-review.js';
import './agents.css';

type Stage = AgentView['stages'][number];
type Profile = AgentView['profiles'][number];
type Models = WorkerStatus['worker']['declared_models'];
type Selection = { stage?: string; agent?: string };
type Props = { models: Models; refresh?: number; column?: string; close?: () => void; saved?: (draft: boolean) => void };
const stageName = (id: string) => label('stage', id);
const effortName = (id?: string) => id ? label('effort', id) : text['agent.modelDefault'];
const settings = (p: Profile) => ({
  name: p.name, runner: p.runner, model: p.model, effort: String(p.effort ?? 'default'), markdown: p.markdown
});
const sessionName = (id: string) => id === 'self' ? text['agent.sessionSelf'] : id === 'fresh' || id === 'fresh_independent'
  ? label('policy', id) : format('agent.sessionOther', { stage: stageName(id) });
const scopeNote = (data: AgentView) => text[data.scope === 'project' ? 'agent.project' :
  data.scope === 'live' ? 'agent.live' : 'agent.practice'];

function Editor({ data, selection, models, close, saved }: {
  data: AgentView; selection: Selection; models: Models; close: () => void; saved: (next: AgentView) => void;
}) {
  const stage = data.stages.find(s => s.id === selection.stage);
  const initial = data.profiles.find(p => p.id === (selection.agent ?? stage?.agent_id));
  const title = selection.stage ? stageName(selection.stage) : initial?.name;
  if (!initial) return <Dialog className="agent-editor passive" close={close}>
    <div className="eyebrow"><Settings size={16}/>{stage && label('mode', stage.mode)}</div>
    <h2 id="dialog-heading" data-focus tabIndex={-1}>{title}</h2>
    <p>{text['agent.noAgent']}</p>
    {stage?.action && <code>{stage.action}</code>}
    {stage?.gates.map(g => <code key={g.type}>{g.type}{g.scope && ' · ' + g.scope}</code>)}
  </Dialog>;
  return <EditorForm {...{ data, models, stage, initial, close, saved }}/>;
}

function EditorForm({ data, stage, initial, models, close, saved }: {
  data: AgentView; stage?: Stage; initial: Profile; models: Models; close: () => void; saved: (next: AgentView) => void;
}) {
  const [profile, choose] = useState(initial);
  const [draft, update] = useState(settings(initial));
  const [file, showFile] = useState(!stage);
  const [copy, duplicate] = useState(false);
  const [prompt, setPrompt] = useState(stage?.prompt ?? '');
  const [session, resume] = useState(() => stage ? sessionChoice(data.stages, stage) : '');
  const [busy, working] = useState(false);
  const [error, fail] = useState('');
  const pending = useRef({ key: '', body: '' });
  const practice = data.scope === 'practice';
  const review = stage?.session_policy === 'fresh_independent';
  const guide = stage?.id === 'human_validation';
  const claude = profile.read_only && profile.allowed_roles.join() === 'reviewer' &&
    (data.scope === 'project' || (data.scope === 'live' && models.some(m => m.runner === 'claude')));
  const locked = review || guide || stage?.id === 'spec';
  const allowed = data.profiles.filter(p => p.allowed_roles.includes(stage?.role ?? ''));
  const other = stage && !copy ? sourcesFor(data.stages, stage, profile.id) : [];
  const sessions = locked ? [session] : ['fresh', 'self', ...other.map(s => s.id)];
  const changed = copy || JSON.stringify(draft) !== JSON.stringify(settings(profile));
  const newSession = stage && !locked && session !== sessionChoice(data.stages, stage);
  const newPrompt = stage && prompt !== (stage.prompt ?? '');
  const dirty = changed || newSession || newPrompt || initial.id !== profile.id;
  const assigned = copy ? [] : profile.used_by;
  const linked = stage?.id === 'dev' && data.stages.some(s => s.id === 'human_validation');
  const used = [...new Set([...assigned, ...(stage ? [stage.id] : []), ...(linked ? ['human_validation'] : [])])];
  const options = (runner: string) => {
    const declared = models.filter(m => m.runner === runner).map(m => m.model);
    const suggestions = declared.length ? declared : runner === 'codex' ? ['gpt-6.3-astra', 'gpt-6.2-sol'] :
      runner === 'claude' && data.scope === 'project' ? ['claude-opus-5-5'] : [];
    return [...new Set([...suggestions, ...data.profiles.map(p => p.runner === runner && p.model || '').filter(Boolean)])];
  };
  const names = draft.runner ? options(draft.runner) : [];
  const levels = draft.runner === 'codex' || draft.runner === 'claude' ? efforts[draft.runner] : [];
  function select(id: string) {
    const p = allowed.find(item => item.id === id)!;
    choose(p);
    update(settings(p));
    if (stage && !locked) resume(id === initial.id ? sessionChoice(data.stages, stage) : 'self');
    fail('');
  }
  async function save() {
    if (busy || !dirty) return;
    const body = { stage: stage?.id, agent: profile.id, ...(copy && { copy }),
      ...(newPrompt && { prompt }), ...(changed && { settings: draft }), ...(newSession && { session }) };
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
    <div className="eyebrow"><Bot size={17}/>{text['board.agents']} · {copy ? text['agent.new'] : profile.name}</div>
    <h2 id="dialog-heading">{title}</h2>
    <form onSubmit={event => { event.preventDefault(); void save(); }}>
      <fieldset disabled={busy || data.conflict}>
        {stage && <div className="agent-select">
          <label>{text['settings.agent']}
            <select aria-label={text['settings.agent']} value={profile.id} disabled={guide || changed} onChange={e => select(e.target.value)}>
              {allowed.map(p => <option value={p.id} key={p.id}>{copy && p.id === profile.id ? draft.name : p.name}</option>)}
            </select>
          </label>
          {!guide && !copy && <button className="subtle" type="button" onClick={() => {
            duplicate(true);
            showFile(true);
            update({ ...draft, name: format('agent.copy', { name: draft.name }) });
            if (!locked && session !== 'fresh') resume('self');
          }}><Copy size={15}/>{text['agent.duplicate']}</button>}
        </div>}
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
          <label>{text['agent.effort']}<select aria-label={text['agent.effort']} disabled={guide || !levels.length} value={draft.effort}
            onChange={e => update({ ...draft, effort: e.target.value })}>
            {['default', ...levels].map(id => <option value={id} key={id}>{effortName(id === 'default' ? undefined : id)}</option>)}
          </select></label>
        </div>
        {draft.runner === 'claude' && <small>{text[data.scope === 'live' ? 'claude.scope' : 'claude.project']}</small>}
        {!!used.length && <small className="agent-affects">{format('agent.shared', { stages: used.map(stageName).join(', ') })}</small>}
        {file ? <>
          <label>{text['agent.instructions']}<textarea className="agent-file" aria-label={text['agent.instructions']} value={draft.markdown} required readOnly={guide}
            maxLength={32000} spellCheck={false} onChange={e => update({ ...draft, markdown: e.target.value })}/></label>
          {!copy && <code>{profile.instructions}</code>}
          <small>{text['agent.versioned']}</small>
        </> : <>
          <label>{text['agent.session']}<select disabled={locked} aria-label={text['agent.session']} value={session} onChange={e => resume(e.target.value)}>
            {sessions.map(id => <option value={id} key={id}>{sessionName(id)}</option>)}
          </select></label>
          <small className="agent-session">{locked && <LockKeyhole size={13}/>}
            {text[review ? 'agent.lockReview' : guide ? 'agent.lockGuide' : locked ? 'agent.lockSpec' : 'agent.canResume']}</small>
          <label>{text['agent.prompt']}<textarea data-focus aria-label={text['agent.prompt']} value={prompt} required={!!stage?.prompt}
            placeholder={text['agent.promptHint']} maxLength={12000} onChange={e => setPrompt(e.target.value)}/></label>
        </>}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <p className="hint">{scopeNote(data)}</p>
      <footer>
        <button type="button" className="subtle" disabled={busy} onClick={close}>{text['board.cancel']}</button>
        <button className="primary" type="submit" disabled={!dirty || busy || data.conflict || !draft.name.trim() ||
          !draft.markdown.trim() || (!!newPrompt && !prompt.trim())}><Save size={16}/>
          {text[data.scope === 'project' ? 'settings.save' : 'agent.save']}
        </button>
      </footer>
    </form>
  </Dialog>;
}

export default function Agents({ models, refresh, column, close, saved }: Props) {
  const [data, set] = useState<AgentView>();
  const [error, fail] = useState('');
  const [files, showFiles] = useState(false);
  const [edit, select] = useState<Selection | undefined>(column ? { stage: column } : undefined);
  const [review, showReview] = useState(false);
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
  const done = () => { select(undefined); close?.(); };
  const editor = edit && <Editor data={data} selection={edit} close={done} models={models} saved={next => {
    set(next);
    report(text[next.has_draft ? 'settings.saved' : 'agent.saved']);
    saved?.(next.has_draft);
    done();
  }}/>;
  if (column) return editor;
  const rows = files ? data.profiles.map(profile => ({ profile, stage: undefined })) :
    data.stages.map(stage => ({ stage, profile: data.profiles.find(p => p.id === stage.agent_id) }));
  return <section className="agent-page">
    <div className="agent-tabs">
      <button aria-pressed={!files} onClick={() => showFiles(false)}><GitFork size={16}/>{text['agent.byStage']}</button>
      <button aria-pressed={files} onClick={() => showFiles(true)}><FileText size={16}/>{text['agent.byFile']}</button>
      {notice && <small role="status"><Check size={15}/>{notice}</small>}
      {data.has_draft && !data.conflict && <button className="primary" onClick={() => showReview(true)}>{text['version.review']}</button>}
    </div>
    <p>{text[files ? 'agent.profileIntro' : 'agent.intro']}</p>
    <p className="hint">{scopeNote(data)}</p>
    {data.conflict && <p role="alert">{text['settings.conflict']}</p>}
    <div className="agent-table">
      <div className="agent-row agent-head" aria-hidden="true">
        <span>{text[files ? 'settings.agent' : 'settings.stage']}</span>
        <span>{text[files ? 'settings.usedBy' : 'settings.agent']}</span>
        <span>{text['settings.model']}</span><span>{text['agent.effort']}</span>
        <span>{text[files ? 'settings.runner' : 'agent.session']}</span>
      </div>
      {rows.map(({ stage, profile }, i) => {
        const name = stage ? stageName(stage.id) : profile!.name;
        return <button className="agent-row" key={stage ? 'stage-' + stage.id : 'file-' + profile!.id}
          aria-label={stage ? format('agent.configure', { stage: name }) : format('agent.edit', { agent: name })}
          onClick={() => { report(''); select(stage ? { stage: stage.id } : { agent: profile!.id }); }}>
          <strong>{stage ? <span>{String(i + 1).padStart(2, '0')}</span> : <FileText size={16}/>}{name}</strong>
          {profile ? <>
            <span>{stage ? profile.name : profile.used_by.map(stageName).join(', ') || text['board.none']}</span>
            <code>{profile.model ?? text['settings.unset']}</code>
            <span className={profile.model && profile.runner !== 'local' ? 'agent-intensity' : 'agent-unused'}>
              {profile.model && profile.runner !== 'local' ? effortName(profile.effort) : text['board.none']}
            </span>
            <span className="agent-policy">{stage ? sessionName(sessionChoice(data.stages, stage)) :
              profile.runner ? label('runner', profile.runner) : text['board.none']}</span>
          </> : <span className="agent-passive">{text['agent.noSession']} · {label('mode', stage!.mode)}</span>}
          <ChevronRight size={16}/>
        </button>;
      })}
    </div>
    {editor}
    {review && <WorkflowReview draft={data.digest} close={() => showReview(false)} refresh={async () => {
      set(await request<AgentView>('agents'));
      report(text['version.published']);
    }}/>}
  </section>;
}
