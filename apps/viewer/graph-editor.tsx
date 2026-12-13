import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Download, FolderOpen, GitCompare, ListChecks, Play, Plus, Redo2, Save, Trash2, Undo2, Workflow } from 'lucide-react';
import type { Editor } from '../../packages/core/drafts.js';
import type { Graph, Position } from '../../packages/core/workflow-graph.js';
import { graphIssues, simulate } from '../../packages/core/graph-routes.js';
import { request } from './api.js';
import { CheckDraft, Rehearsal } from './graph-rehearsal.js';
import { Canvas, title } from './graph-canvas.js';
import { ExitPanel, Removal, StagePanel, step } from './graph-inspector.js';
import { connections, type Exit } from './graph-layout.js';
import { number, text } from './language.js';
import { Dialog } from './shared.js';
import { WorkflowReview } from './workflow-review.js';
import './graph.css';

type Props = { state: Editor; update(state: Editor): void; close(): void };
type Snapshot = { graph: Graph; selected: string };
type Panel = { kind: 'stage' } | { kind: 'remove' } | { kind: 'check' } | { kind: 'simulation'; choices: string[] }
  | { kind: 'add'; insert?: Exit } | { kind: 'exit'; to: string; prior?: Exit };

export default function GraphEditor({ state, update, close }: Props) {
  const [graph, set] = useState(state.graph!);
  const [selected, select] = useState(graph.start);
  const [past, remember] = useState<Snapshot[]>([]);
  const [future, redo] = useState<Snapshot[]>([]);
  const [panel, show] = useState<Panel>({ kind: 'stage' });
  const [pending, mark] = useState(false);
  const [busy, working] = useState(false);
  const [saved, success] = useState(false);
  const [error, fail] = useState('');
  const [leaving, confirm] = useState(false);
  const [review, compare] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const focus = useRef('');
  const file = useRef<HTMLInputElement>(null);
  const [opened, imported] = useState(false);
  const changed = graph !== state.graph;
  const walk = panel.kind === 'simulation' ? simulate(graph, panel.choices) : null;
  const editing = pending || panel.kind !== 'stage';
  const dirty = changed || pending || panel.kind === 'exit' || panel.kind === 'add';

  useLayoutEffect(() => {
    if (focus.current) root.current?.querySelector<HTMLButtonElement>('[data-node="' + focus.current + '"]')?.focus({ preventScroll: true });
    focus.current = '';
  }, [graph]);
  function display(next: Panel, id = selected) {
    select(id); show(next); fail(''); mark(false); confirm(false); imported(false);
    if (next.kind !== 'stage') success(false);
  }
  function apply(next: Graph, id: string) {
    remember([...past.slice(-59), { graph, selected }]);
    redo([]);
    if (panel.kind === 'add' || panel.kind === 'remove') focus.current = id;
    display({ kind: 'stage' }, id);
    set(next);
    success(false);
  }
  const locked = busy || leaving || pending || (panel.kind !== 'stage' && panel.kind !== 'check');
  function restore(forward: boolean) {
    const source = forward ? future : past;
    const item = source.at(-1);
    if (!item || locked) return;
    if (forward) {
      remember([...past, { graph, selected }]);
      redo(future.slice(0, -1));
    } else {
      redo([...future, { graph, selected }]);
      remember(past.slice(0, -1));
    }
    // A first save advances the draft version. Previous edits retain their own routes and layout.
    const next = { ...item.graph, version: state.graph!.version };
    set(JSON.stringify(next) === JSON.stringify(state.graph) ? state.graph! : next);
    display({ kind: 'stage' }, item.selected);
    success(false);
  }
  function shortcut(e: KeyboardEvent) {
    if (locked || e.altKey || !(e.ctrlKey || e.metaKey)
        || (e.target as Element).closest('input, textarea, select, [contenteditable]')) return;
    const key = e.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    e.preventDefault();
    restore(key === 'y' || e.shiftKey);
  }
  function move(id: string, point: Position) {
    if (editing) return;
    apply({ ...graph, layout: { ...graph.layout, [id]: point } }, id);
  }
  function pick(id: string) {
    if (panel.kind === 'exit') show({ ...panel, to: id });
    else if (!editing) display({ kind: 'stage' }, id);
  }
  function connect(id: string, to = '') { if (!editing) display({ kind: 'exit', to }, id); }
  function edit(prior: Exit) {
    if (!editing) display({ kind: 'exit', prior, to: prior.to }, prior.from);
  }
  function download() {
    const blob = new Blob([JSON.stringify(graph) + '\n'], { type: 'application/json' });
    if (blob.size > 128 * 1024) return fail(text['graph.fileLimit']);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.download = graph.id + '-draft.json';
    anchor.href = url;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function openFile(input: File) {
    if (editing || busy || leaving) return;
    working(true); fail(''); imported(false);
    try {
      if (input.size > 128 * 1024) return fail(text['graph.fileLimit']);
      const json = await input.arrayBuffer().then(buffer => new TextDecoder('utf-8', { fatal: true }).decode(buffer))
        .catch(() => { throw new Error(text['graph.encoding']); });
      const next = await request<Graph>('workflow/validate', {
        revision: state.revision, id: crypto.randomUUID(), body: { json }
      });
      apply(next, next.start);
      imported(true);
    } catch (e) { fail(text['graph.readError'] + ' ' + (e as Error).message); }
    finally { working(false); }
  }
  async function save() {
    if (!changed || editing || busy) return;
    working(true); fail(''); imported(false);
    try {
      const current = await request<Editor>('workflow/drafts', {
        revision: state.revision, id: crypto.randomUUID(), body: { kind: 'graph', graph }
      });
      update(current);
      set(current.graph!);
      success(true);
    } catch (e) { fail((e as Error).message); }
    finally { working(false); }
  }
  async function published() {
    const current = await request<Editor>('workflow');
    update(current);
    set(current.graph!);
    remember([]); redo([]);
    success(false);
  }
  const controls = { graph, setError: fail, change: apply, cancel: () => display({ kind: 'stage' }) };
  const existing = panel.kind === 'stage' ? step(graph, selected) : undefined;
  return createPortal(<Dialog className="graph-dialog" heading="graph-heading" close={() => {
    if (!busy) { if (dirty) confirm(true); else close(); }
  }}>
    <div className="graph-head" onKeyDown={shortcut}>
      <div className="graph-heading"><Workflow size={20}/><h2 id="graph-heading">{text['graph.title']}</h2></div>
      <code>{state.workflow.revision}</code>
      <span role="status">{dirty ? text['graph.dirty'] : saved ? text['settings.saved']
        : state.has_draft ? text['settings.draft'] : text['settings.active']}</span>
      <div className="graph-buttons">
        <button type="button" className="subtle graph-icon" aria-label={text['graph.undo']} title={text['graph.undo']}
          disabled={locked || !past.length} onClick={() => restore(false)}><Undo2 size={16}/></button>
        <button type="button" className="subtle graph-icon" aria-label={text['graph.redo']} title={text['graph.redo']}
          disabled={locked || !future.length} onClick={() => restore(true)}><Redo2 size={16}/></button>
        <button type="button" className="subtle" disabled={busy || editing} data-focus onClick={() => display({ kind: 'add' })}>
          <Plus size={16}/>{text['graph.add']}</button>
        <button type="button" className="subtle" disabled={busy || editing} onClick={() => display({ kind: 'check' })}>
          <ListChecks size={16}/>{text['walk.check']}</button>
        <button type="button" className="subtle" disabled={busy || editing || !!graphIssues(graph).length}
          onClick={() => display({ kind: 'simulation', choices: [] })}><Play size={16}/>{text['walk.run']}</button>
        {state.has_draft && <button className="subtle" type="button" disabled={busy || editing || dirty} onClick={() => compare(true)}>
          <GitCompare size={16}/>{text['version.review']}</button>}
        <button type="button" className="primary" disabled={!changed || busy || editing} onClick={save}>
          <Save size={16}/>{text['settings.save']}</button>
      </div>
    </div>
    {leaving && <div className="graph-warning" role="alert">
      {text['graph.leaving']}
      <button className="subtle" type="button" autoFocus onClick={() => confirm(false)}>{text['graph.keep']}</button>
      <button className="danger" type="button" onClick={close}>{text['graph.discard']}</button>
    </div>}
    <div className="graph-body" onKeyDown={shortcut} ref={root} inert={busy || leaving}>
      <Canvas graph={graph} frozen={!!walk || panel.kind === 'check' || panel.kind === 'remove'} selected={walk?.history.at(-1)?.stage ?? selected} selectedExit={panel.kind === 'exit' ? panel.prior?.outcome : undefined}
        choosing={panel.kind === 'exit'} pick={pick} connect={connect} edit={edit} move={move}/>
      <section className="graph-inspector">
        {error && <p role="alert">{error}</p>}
        {opened && <p aria-live="polite" className="hint">{text['graph.opened']}</p>}
        {panel.kind === 'stage' && <label>{text['graph.inspect']}
          <select aria-label={text['graph.inspect']} disabled={pending} value={selected} onChange={e => pick(e.target.value)}>
            {graph.stages.map(s => <option value={s.id} key={s.id}>{title(s)} · {s.id}</option>)}
          </select></label>}
        {panel.kind === 'simulation' && walk ? <Rehearsal graph={graph} walk={walk} choices={panel.choices}
          choose={choices => show({ kind: 'simulation', choices })} close={controls.cancel}/> :
          panel.kind === 'remove' ? <Removal {...controls} id={selected}/> :
          panel.kind === 'check' ? <CheckDraft graph={graph} select={id => display({ kind: 'stage' }, id)}
            apply={next => apply(next, selected)} pending={() => mark(true)} close={controls.cancel}/> :
          panel.kind === 'exit' ? <ExitPanel {...controls} key={panel.prior?.outcome ?? ''} from={selected} to={panel.to}
          select={pick} prior={panel.prior} insert={insert => display({ kind: 'add', insert })}/> :
          <StagePanel key={panel.kind + JSON.stringify(existing) + graph.layout[selected]?.join(',')} {...controls} stage={existing}
            pending={() => { mark(true); fail(''); success(false); }} profiles={state.workflow.profiles}
            connect={connect} edit={edit} insert={panel.kind === 'add' ? panel.insert : undefined}/>}
        {existing && (selected === graph.start ? <p className="hint">{text['graph.changeStart']}</p> :
          <button type="button" className="subtle graph-remove" disabled={pending} onClick={() => display({ kind: 'remove' })}>
            <Trash2 size={14}/>{text['graph.removeStage']}</button>)}
        {!walk && <p className="hint">{text['graph.inert']}</p>}
      </section>
    </div>
    <div className="graph-footer">
      <span>{text['graph.stages']} · {number(graph.stages.length)}</span>
      <span>{text['graph.paths']} · {number(connections(graph).length)}</span>
      <span>{text['graph.entry']} · {title(step(graph, graph.start))}</span>
      <div className="graph-buttons">
        <input hidden ref={file} type="file" accept=".json,application/json" onChange={e => {
          const picked = e.target.files?.[0];
          e.target.value = '';
          if (picked) void openFile(picked);
        }}/>
        <button type="button" className="subtle" disabled={busy || editing || leaving} onClick={() => file.current?.click()}>
          <FolderOpen size={15}/>{text['graph.open']}</button>
        <button type="button" className="subtle" disabled={busy || editing || leaving} onClick={download}>
          <Download size={15}/>{text['graph.export']}</button>
      </div>
    </div>
    {review && <WorkflowReview draft={state.workflow.digest} close={() => compare(false)} refresh={published}/>}
  </Dialog>, document.body);
}
