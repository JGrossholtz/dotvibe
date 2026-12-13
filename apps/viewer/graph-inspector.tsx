import { useState } from 'react';
import { ArrowRight, Plus, Split, Trash2 } from 'lucide-react';
import type { Graph, GraphStage, Position } from '../../packages/core/workflow-graph.js';
import type { Editor } from '../../packages/core/drafts.js';
import { label } from './shared.js';
import { text } from './language.js';
import { mode, title } from './graph-canvas.js';
import { connections, openPosition, type Exit } from './graph-layout.js';

export const step = (graph: Graph, id: string) => graph.stages.find(s => s.id === id)!;
const slug = (v: string) => v.trim().toLowerCase().replace(/[\s-]+/g, '_');
const valid = (key: string) => /^[a-zA-Z][\w-]{0,47}$/.test(key) && !Object.hasOwn(Object.prototype, key) && key !== 'prototype';
const kinds = ['manual', 'assisted', 'autonomous', 'action', 'gate', 'event', 'terminal'];
const pointOK = (x: number) => Number.isInteger(x) && Math.abs(x) < 100000;

function nextId(name: string, graph: Graph) {
  const base = slug(name).slice(0, 40);
  if (!base) return '';
  let value = base;
  for (let i = 2; step(graph, value); i++) value = base + '_' + i;
  return value;
}

type Controls = {
  graph: Graph; cancel(): void; change(graph: Graph, id: string): void; setError(error: string): void;
};
type StageProps = Controls & {
  profiles: Editor['workflow']['profiles']; stage?: GraphStage; insert?: Exit;
  connect(id: string): void; edit(edge: Exit): void; pending(): void;
};

export function StagePanel({ graph, profiles, stage, insert, edit, connect, setError, change, cancel, pending }: StageProps) {
  const [name, rename] = useState(stage ? title(stage) : '');
  const [custom, setId] = useState<string>();
  const id = stage?.id ?? custom ?? nextId(name, graph);
  const [kind, type] = useState(stage ? mode(stage) : 'manual');
  const [role, assign] = useState(stage?.role ?? 'implementation');
  const [agent, select] = useState(stage?.agent_id ?? '');
  const [policy, choose] = useState(stage?.agent_id ? stage.session_policy ?? 'fresh' : 'fresh');
  const [group, setGroup] = useState(stage?.session_group ?? '');
  const [action, task] = useState(stage?.action ?? 'project.checks');
  const [scope, gate] = useState(stage?.gates?.[0]?.scope ?? 'candidate_revisions');
  const [resolution, finish] = useState(stage?.resolution ?? 'completed');
  const [start, entry] = useState(id === graph.start);
  const [x, y] = (stage ? graph.layout[stage.id]! : openPosition(graph.layout));
  const [position, move] = useState<[string, string]>([String(x), String(y)]);
  const assisted = kind === 'assisted' || kind === 'autonomous';
  const reviewer = role === 'reviewer';
  const roles = new Set([role, ...profiles.flatMap(p => p.allowed_roles)]);
  const agents = profiles.filter(p => p.allowed_roles.includes(role) && (!reviewer || p.read_only));
  const profile = agents.find(p => p.id === agent);
  const fixed = !!stage && (stage.id === graph.start || ['spec', 'test', 'review', 'validation', 'merge'].includes(stage.id));
  const exits = Object.entries(stage?.transitions ?? {});
  function submit() {
    if (!name.trim() || !valid(id)) return setError(text['graph.keyHelp']);
    if (!stage && step(graph, id)) return setError(text['error.duplicateStage']);
    if (assisted && !profile) return setError(text['error.missingProfile']);
    if (!position.every(n => n.trim() && pointOK(Number(n)))) return setError(text['error.invalidLayout']);
    const next = structuredClone(graph);
    const item: GraphStage = stage ? step(next, id) : { id };
    if (!stage || name.trim() !== title(stage)) item.name = name.trim();
    if (!stage || mode(stage) !== kind) {
      for (const k of ['mode', 'terminal', 'resolution', 'session_group', 'session_policy', 'agent_id', 'action',
        'gates', 'trigger', 'role', 'allowed_context', 'read_only'] as const) delete item[k];
      if (kind === 'terminal') item.terminal = true;
      else { item.mode = kind; item.session_policy = 'none'; }
    }
    if (kind === 'terminal') item.resolution = resolution;
    if (kind === 'manual' && (stage?.role || !stage || role !== 'implementation')) item.role = role;
    if (kind === 'action') item.action = action.trim();
    if (kind === 'gate' && !fixed) item.gates = [{ type: 'human_approval', scope: scope.trim() }];
    if (kind === 'event') item.trigger = { type: 'manual' };
    if (assisted && !fixed) {
      item.role = role;
      item.agent_id = agent;
      item.session_policy = reviewer ? 'fresh_independent' : policy;
      if (group.trim() && !reviewer) item.session_group = group.trim();
      else delete item.session_group;
      if (reviewer) {
        item.read_only = true;
        item.allowed_context = step(graph, 'review')?.allowed_context ?? ['candidate_diff', 'test_evidence'];
      } else if (stage?.role === 'reviewer') {
        delete item.read_only;
        delete item.allowed_context;
      }
    }
    if (!stage) next.stages.push(item);
    if (start) next.start = id;
    next.layout[id] = position.map(Number) as Position;
    if (insert) {
      step(next, insert.from).transitions![insert.outcome] = id;
      item.transitions = { completed: insert.to };
    }
    change(next, id);
  }
  return <>
    {!stage && <h3>{insert ? text['graph.insert'] : text['graph.add']}</h3>}
    {insert && <div className="graph-route">{insert.from} · {insert.outcome} <ArrowRight size={14}/>{insert.to}</div>}
    <form onSubmit={e => { e.preventDefault(); submit(); }} onChange={pending}>
      <label>{text['graph.name']}<input autoFocus={!stage} required maxLength={80} value={name} onChange={e => rename(e.target.value)}/></label>
      <label>{text['graph.id']}<input required readOnly={!!stage} value={id} maxLength={48} onChange={e => setId(e.target.value)}/></label>
      <label>{text['settings.mode']}<select aria-label={text['settings.mode']} value={kind} disabled={fixed} onChange={e => type(e.target.value)}>
        {kinds.filter(v => v !== 'terminal' || (!insert && !exits.length)).map(v => <option key={v} value={v}>{label('mode', v)}</option>)}
      </select></label>
      {(assisted || kind === 'manual') && <label>{text['graph.role']}
        <select aria-label={text['graph.role']} disabled={fixed} value={role} onChange={e => {
          assign(e.target.value); select(''); choose('fresh'); setGroup('');
        }}>{[...roles].map(v => <option key={v}>{v}</option>)}</select></label>}
      {assisted && <>
        <label>{text['settings.agent']}<select aria-label={text['settings.agent']} value={agent} disabled={fixed} onChange={e => select(e.target.value)}>
          <option value="">{text['board.none']}</option>
          {agents.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>
        {profile && <div className="graph-profile"><code>{profile.instructions}</code>
          <span>{profile.configured ? [profile.runner, profile.model].join(' · ') : text['settings.unset']}</span>
          <span>{text['graph.stages']} · {graph.stages.filter(s => s.agent_id === agent).map(title).join(', ') || text['board.none']}</span></div>}
        <label>{text['settings.policy']}<select aria-label={text['settings.policy']} disabled={fixed || reviewer}
          value={reviewer ? 'fresh_independent' : policy} onChange={e => choose(e.target.value)}>
          {(reviewer ? ['fresh_independent'] : ['fresh', 'resume_if_compatible']).map(v =>
            <option key={v} value={v}>{label('policy', v)}</option>)}
        </select></label>
        {!reviewer && <label>{text['graph.group']}<input disabled={fixed} value={group} onChange={e => setGroup(e.target.value)}/></label>}
      </>}
      {kind === 'gate' && <label>{text['graph.scope']}<input required disabled={fixed} value={scope} onChange={e => gate(e.target.value)}/></label>}
      {kind === 'action' && <label>{text['graph.command']}<input required disabled={fixed} value={action} onChange={e => task(e.target.value)}/></label>}
      {kind === 'terminal' && <label>{text['graph.resolution']}<select aria-label={text['graph.resolution']} value={resolution}
        onChange={e => finish(e.target.value === 'completed' ? 'completed' : 'abandoned')}>
        <option value="completed">{text['graph.completed']}</option><option value="abandoned">{text['graph.abandoned']}</option>
      </select></label>}
      {!fixed && ['gate', 'action', 'autonomous', 'event'].includes(kind) && <p className="hint">{text['graph.modeInfo']}</p>}
      <div className="graph-coordinates">{[text['graph.x'], text['graph.y']].map((caption, i) =>
        <label key={caption}>{caption}<input type="number" min="-99999" max="99999" required value={position[i]} onChange={e =>
          move(i ? [position[0], e.target.value] : [e.target.value, position[1]])}/></label>)}</div>
      {kind !== 'terminal' && <label className="graph-start"><input type="checkbox" disabled={graph.start === id}
        checked={start} onChange={e => entry(e.target.checked)}/>{text['graph.entry']}</label>}
      <div className="graph-buttons">
        {!stage && <button className="subtle" type="button" onClick={cancel}>{text['board.cancel']}</button>}
        <button className="primary" type="submit">{stage ? text['graph.apply'] : text['graph.create']}</button>
      </div>
    </form>
    {stage && !stage.terminal && <div className="graph-outcomes">
      <div><h3>{text['graph.paths']}</h3><button type="button" className="subtle" onClick={() => connect(id)}>
        <Plus size={14}/>{text['graph.newExit']}</button></div>
      {!exits.length && <small>{text['graph.noRoute']}</small>}
      {exits.map(([outcome, to]) => <button key={outcome} type="button"
        onClick={() => edit({ from: id, outcome, to })}>{outcome} → {title(step(graph, to))}</button>)}
    </div>}
  </>;
}

type ExitProps = Controls & { from: string; to: string; select(to: string): void; prior?: Exit; insert(edge: Exit): void };

export function ExitPanel({ graph, from, to, select, prior, insert, change, cancel, setError }: ExitProps) {
  const [value, edit] = useState(prior?.outcome ?? '');
  function update(remove = false) {
    const next = structuredClone(graph);
    const source = step(next, from);
    const exits = source.transitions ??= {};
    if (prior) delete exits[prior.outcome];
    if (!remove) {
      const outcome = value === prior?.outcome ? value : slug(value);
      if (!valid(outcome)) return setError(text['graph.keyHelp']);
      if (Object.keys(exits).some(k => k.toLowerCase() === outcome.toLowerCase())) return setError(text['error.duplicateExit']);
      if (!step(graph, to)) return setError(text['error.invalidExit']);
      exits[outcome] = to;
    }
    change(next, from);
  }
  return <form onSubmit={e => { e.preventDefault(); update(); }}>
    <h3>{prior ? text['graph.editExit'] : text['graph.newExit']} · {title(step(graph, from))}</h3>
    <label>{text['graph.outcome']}<input required autoFocus value={value} maxLength={48} onChange={e => {
      edit(e.target.value); setError('');
    }}/></label>
    <label>{text['graph.destination']}<select required aria-label={text['graph.destination']} value={to} onChange={e => select(e.target.value)}>
      <option value="">{text['graph.choose']}</option>
      {graph.stages.map(s => <option value={s.id} key={s.id}>{title(s)} · {s.id}</option>)}
    </select></label>
    <p className="hint">{text['graph.connectHint']}</p>
    <div className="graph-buttons">
      <button className="subtle" type="button" onClick={cancel}>{text['board.cancel']}</button>
      <button className="primary" type="submit">{prior ? text['graph.updateExit'] : text['graph.saveExit']}</button>
    </div>
    {prior && <div className="graph-buttons">
      <button type="button" className="subtle" onClick={() => insert(prior)}><Split size={15}/>{text['graph.insert']}</button>
      <button type="button" className="danger" onClick={() => update(true)}><Trash2 size={15}/>{text['graph.removeExit']}</button>
    </div>}
  </form>;
}

export function Removal({ graph, id, change, cancel }: Pick<Controls, 'graph' | 'change' | 'cancel'> & { id: string }) {
  const edges = connections(graph).filter(e => e.to === id || e.from === id);
  function remove() {
    if (graph.start === id) return;
    const next = structuredClone(graph);
    for (const { from, outcome } of edges) delete step(next, from).transitions![outcome];
    next.stages = next.stages.filter(s => s.id !== id);
    delete next.layout[id];
    change(next, graph.start);
  }
  return <section className="graph-removal" aria-label={text['graph.removeStage']}>
    <h3>{title(step(graph, id))} · {id}</h3>
    <p>{text['graph.lostRoutes']}</p>
    {!edges.length ? <p>{text['graph.none']}</p> : <ul>{edges.map(edge => <li key={edge.from + ':' + edge.outcome}>
      {edge.from} · {edge.outcome} → {edge.to}</li>)}</ul>}
    <div className="graph-buttons">
      <button className="subtle" autoFocus onClick={cancel}>{text['board.cancel']}</button>
      <button className="danger" onClick={remove}>{text['graph.confirmRemoval']}</button>
    </div>
  </section>;
}
