import { lazy, Suspense, useEffect, useState } from 'react';
import { Bot, GitFork, Save, Settings2 } from 'lucide-react';
import type { Editor } from '../../packages/core/drafts.js';
import { text } from './language.js';
import { request, type WorkerStatus } from './api.js';
import { Dialog, label } from './shared.js';
import { WorkflowReview } from './workflow-review.js';
import './settings.css';

const GraphEditor = lazy(() => import('./graph-editor.js'));

type Workflow = Editor['workflow'];
type Models = WorkerStatus['worker']['declared_models'];
type Profile = Workflow['profiles'][number];
type Stage = Workflow['stages'][number];
type Edit = Record<string, string | null>;

function ProfileForm({ profile, models, change }: { profile: Profile; models: Models; change: (data: Edit) => void }) {
  const [values, set] = useState({
    name: profile.name, instructions: profile.instructions,
    runner: profile.runner ?? '', provider: profile.provider ?? '', model: profile.model ?? ''
  });
  const choices = [...new Set(models.filter(m => m.runner === values.runner).map(m => m.model))];
  const update = (key: keyof typeof values, value: string) => {
    const next = { ...values, [key]: value };
    set(next);
    change({ kind: 'profile', id: profile.id, ...next, runner: next.runner || null,
      provider: next.provider || null, model: next.model || null });
  };
  return <>
    <div className="affected">
      <strong>{text['settings.usedBy']}</strong>
      {profile.used_by.map(id => <span key={id}>{label('stage', id)}</span>)}
      {!profile.used_by.length && <small>{text['board.none']}</small>}
    </div>
    <div className="pair">
      <label>{text['settings.name']}<input value={values.name} onChange={e => update('name', e.target.value)}/></label>
      <label>{text['settings.file']}<input value={values.instructions} onChange={e => update('instructions', e.target.value)}/></label>
    </div>
    <div className="runner-fields">
      <label>{text['settings.runner']}<select aria-label={text['settings.runner']} value={values.runner} onChange={e => update('runner', e.target.value)}>
        <option value="">{text['board.none']}</option>
        <option value="codex">{text['runner.codex']}</option><option value="claude">{text['runner.claude']}</option>
        {profile.runner && !['codex', 'claude'].includes(profile.runner) && <option>{profile.runner}</option>}
      </select></label>
      <label>{text['settings.provider']}<input autoComplete="off" value={values.provider} onChange={e => update('provider', e.target.value)}/></label>
      <label>{text['settings.model']}<input autoComplete="off" value={values.model} onChange={e => update('model', e.target.value)}/></label>
    </div>
    {!!choices.length && <div className="worker-models">
      <strong>{text['settings.workerModels']}</strong>
      {choices.map(model => <button key={model} type="button" aria-pressed={model === values.model}
        onClick={() => update('model', model)}>{model}</button>)}
    </div>}
    {values.runner === 'codex' && <p className="hint">{text['settings.checkModels']}</p>}
    <p className="hint">{text['settings.private']}</p>
  </>;
}

function StageForm({ workflow, stage, change }: { workflow: Workflow; stage: Stage; change: (data: Edit) => void }) {
  const [values, set] = useState({ mode: stage.mode, agent_id: stage.agent_id ?? '', session_policy: stage.session_policy });
  const modes = ['manual', 'assisted', 'autonomous'];
  const fixed = !modes.includes(stage.mode) || !stage.role || stage.role === 'reviewer' || stage.id === workflow.start;
  const assisted = ['assisted', 'autonomous'].includes(values.mode);
  const agents = workflow.profiles.filter(p => p.id === stage.assigned_agent || p.allowed_roles.includes(stage.role ?? ''));
  const selected = agents.find(p => p.id === (stage.assigned_agent ?? values.agent_id));
  const update = (patch: Partial<typeof values>) => {
    const next = { ...values, ...patch };
    if (next.mode === 'manual') {
      next.agent_id = '';
      next.session_policy = 'none';
    } else if (next.session_policy === 'none') next.session_policy = 'fresh';
    set(next);
    change({ kind: 'stage', id: stage.id, ...next, agent_id: next.agent_id || null });
  };
  return <>
    <div className="runner-fields">
      <label>{text['settings.mode']}<select aria-label={text['settings.mode']} disabled={fixed} value={values.mode} onChange={e => update({ mode: e.target.value })}>
        {(fixed ? [stage.mode] : modes).map(m => <option value={m} key={m}>{label('mode', m)}</option>)}
      </select></label>
      <label>{text['settings.agent']}<select aria-label={text['settings.agent']} disabled={fixed || !assisted || !!stage.assigned_agent} value={stage.assigned_agent ?? values.agent_id}
        onChange={e => update({ agent_id: e.target.value })}>
        <option value="">{text['board.none']}</option>
        {agents.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
      <label>{text['settings.policy']}<select aria-label={text['settings.policy']} disabled={fixed || !assisted} value={values.session_policy}
        onChange={e => update({ session_policy: e.target.value })}>
        {(fixed || !assisted ? [stage.session_policy === 'fresh_independent' ? stage.session_policy : 'none']
          : ['fresh', 'resume_if_compatible']).map(p => <option value={p} key={p}>{label('policy', p)}</option>)}
      </select></label>
    </div>
    {stage.assigned_agent && <p className="hint">{text['agent.changeAssignment']}</p>}
    {selected ? <div className="profile-summary">
      <strong>{selected.name}</strong><code>{selected.instructions}</code>
      <span>{selected.configured ? [selected.runner, selected.provider, selected.model].join(' · ') : text['settings.unset']}</span>
    </div> : <p className="hint">{assisted ? text['error.missingProfile'] : text['settings.noAgent']}</p>}
    <div className="affected">
      <strong>{text['settings.exits']}</strong>
      {Object.entries(stage.transitions).map(([outcome, id]) => <span key={outcome}>{outcome} → {label('stage', id)}</span>)}
      {!Object.keys(stage.transitions).length && <small>{text['board.none']}</small>}
    </div>
  </>;
}

export function Settings({ close, models }: { close: () => void; models: Models }) {
  const [state, set] = useState<Editor>();
  const [profiles, tab] = useState(true);
  const [selection, select] = useState('');
  const [pending, edit] = useState<Edit>();
  const [discard, confirmDiscard] = useState(false);
  const [error, fail] = useState('');
  const [busy, working] = useState(false);
  const [saved, success] = useState(false);
  const [review, show] = useState(false);
  const [graph, open] = useState(false);
  const [published, report] = useState(false);
  useEffect(() => { request<Editor>('workflow').then(set, e => fail(e.message)); }, []);
  const flow = state?.workflow;
  const profile = flow?.profiles.find(p => p.id === selection) ?? flow?.profiles[0];
  const stage = flow?.stages.find(s => s.id === selection) ?? flow?.stages[0];
  function change(data?: Edit) {
    edit(data);
    confirmDiscard(false);
    fail('');
    success(false);
    report(false);
  }
  async function reload() {
    set(await request<Editor>('workflow'));
    change();
    report(true);
  }
  async function save(body: Edit) {
    if (!state || busy) return;
    working(true);
    try {
      const updated = await request<Editor>('workflow/drafts', { revision: state.revision, id: crypto.randomUUID(), body });
      set(updated);
      change();
      success(body.kind !== 'discard');
    } catch (e) { fail((e as Error).message); }
    finally { working(false); }
  }
  const title = profiles ? text['settings.agents'] : text['settings.stages'];
  return <Dialog className="settings" close={close}>
    <div className="eyebrow"><Settings2 size={16}/>{text['settings.title']} · {state?.active_revision}</div>
    <div className="settings-heading">
      <h2 id="dialog-heading">{title}</h2>
      {flow && <span>{state?.has_draft ? text['settings.draft'] : text['settings.active']} · {flow.revision}</span>}
    </div>
    <div className="settings-tabs">
      <button data-focus disabled={busy} aria-pressed={profiles} onClick={() => { if (!profiles) { tab(true); select(''); change(); } }}>
        <Bot size={17}/>{text['settings.agents']}</button>
      <button disabled={busy} aria-pressed={!profiles} onClick={() => { if (profiles) { tab(false); select(''); change(); } }}>
        <GitFork size={16}/>{text['settings.stages']}</button>
      <button disabled={busy || !!pending || !state?.graph} title={pending ? text['graph.unavailable'] : undefined}
        onClick={() => open(true)}>{text['graph.title']}</button>
    </div>
    {state && !state.conflict && !state.graph && <p className="hint">{text['graph.unsupported']}</p>}
    {graph && state?.graph && <Suspense fallback={<p role="status">{text['board.loading']}</p>}>
      <GraphEditor state={state} close={() => open(false)} update={value => { set(value); change(); }}/>
    </Suspense>}
    {state?.conflict && <p role="alert">{text['settings.conflict']}</p>}
    {flow && <form onSubmit={e => { e.preventDefault(); if (pending) void save(pending); }}>
      <fieldset disabled={busy || state?.conflict} key={state?.revision}>
        {profiles ? <>
          <label>{text['settings.profile']}<select aria-label={text['settings.profile']} value={profile?.id} onChange={e => { select(e.target.value); change(); }}>
            {flow.profiles.map(p => <option key={p.id} value={p.id}>{p.name} · {p.id}</option>)}
          </select></label>
          {profile && <ProfileForm key={profile.id} profile={profile} models={models} change={change}/>}
          {profile && <div className="affected">
            <button type="button" className="subtle" disabled={!!profile.used_by.length || !!pending}
              onClick={() => change({ kind: 'remove_profile', id: profile.id })}>{text['version.remove']}</button>
            {!!profile.used_by.length && <span>{text['version.removeHelp']}</span>}
            {pending?.kind === 'remove_profile' && <strong>{text['version.removing']}</strong>}
          </div>}
        </> : stage && <>
          <label>{text['settings.stage']}<select aria-label={text['settings.stage']} value={stage.id} onChange={e => { select(e.target.value); change(); }}>
            {flow.stages.map(s => <option key={s.id} value={s.id}>{label('stage', s.id)} · {s.id}</option>)}
          </select></label>
          <StageForm key={stage.id} workflow={flow} stage={stage} change={change}/>
        </>}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <p className="hint">{text['settings.local']}</p>
      <footer>
        {state?.has_draft && <button className="subtle" type="button" disabled={busy}
          onClick={() => discard ? save({ kind: 'discard' }) : confirmDiscard(true)}>
          {discard ? text['settings.confirm'] : text['settings.discard']}</button>}
        {saved && <span role="status">{text['settings.saved']}</span>}
        {published && <span role="status">{text['version.published']}</span>}
        {state?.has_draft && !state.conflict && <button className="subtle" type="button" disabled={busy || !!pending}
          onClick={() => show(true)}>{text['version.review']}</button>}
        <button className="primary" type="submit" disabled={!pending || busy || state?.conflict}>
          <Save size={16}/>{text['settings.save']}</button>
      </footer>
    </form>}
    {review && flow && <WorkflowReview draft={flow.digest} close={() => show(false)} refresh={reload}/>}
    {!flow && <p role={error ? 'alert' : 'status'}>{error || text['board.loading']}</p>}
  </Dialog>;
}
