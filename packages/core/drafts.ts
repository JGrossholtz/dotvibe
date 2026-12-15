import { hash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { parseDocument } from 'yaml';
import { agentView, configureAgent } from './agent-settings.js';
import { Problem } from './errors.js';
import { checkGraph, editableGraph, graphFile, type Graph } from './workflow-graph.js';
import type { Project } from './tickets.js';
import { loadWorkflow, sources, type Workflow } from './workflow.js';

type Raw = ReturnType<typeof sources>;
type Draft = { base: string; raw: Raw; digest: string };
const digest = (value: unknown) => hash('sha256', JSON.stringify(value));
export const draftScope = (project: Project) => digest([project.repo, project.knowledge]);

export function readDraft(db: DatabaseSync, scope: string): Draft | undefined {
  const saved = db.prepare('SELECT draft FROM workflow_drafts WHERE scope = ?').get(scope);
  return saved && JSON.parse(String(saved.draft));
}

function modify(raw: Raw, active: Workflow, current: Workflow, edit: Record<string, unknown>) {
  if (edit.kind === 'guided_stages') {
    const graph = editableGraph(raw.workflow);
    if (Object.keys(edit).length !== 1 || active.revision !== 'standard-sdd@4' || !graph
        || graph.stages.map(s => s.id).join() !== 'backlog,spec,design,dev,test,fix,review,validation,merge,done,abandoned') {
      throw new Problem('invalidRequest');
    }
    const { stages } = graph;
    function insert(after: string, outcome: string, id: string, completed: string, failed?: string) {
      const index = stages.findIndex(s => s.id === after);
      const exits = stages[index]!.transitions;
      if (exits?.[outcome] !== completed) throw new Problem('invalidWorkflow');
      exits[outcome] = id;
      stages.splice(index + 1, 0, { id, mode: 'manual', session_policy: 'none',
        transitions: failed ? { completed, failed } : { completed } });
    }
    insert('design', 'completed', 'test_definition', 'dev');
    insert('review', 'ready', 'global_test', 'validation', 'dev');
    insert('merge', 'merged', 'deploy', 'done');
    graph.stages.forEach(({ id }, i) => { graph.layout[id] = [22 + (i % 4) * 292, 30 + Math.floor(i / 4) * 195]; });
    return { ...raw, workflow: graphFile(raw.workflow, active, graph) };
  }
  if (edit.kind === 'agent_settings') {
    const { kind, ...input } = edit;
    return configureAgent(raw, active, current, input);
  }
  if (edit.kind === 'graph') {
    if (Object.keys(edit).length !== 2 || !Object.hasOwn(edit, 'graph')) throw new Problem('invalidRequest');
    return { ...raw, workflow: graphFile(raw.workflow, active, edit.graph) };
  }
  const remove = edit.kind === 'remove_profile';
  const agent = edit.kind === 'profile' || remove;
  const fields = remove ? [] : agent ? ['name', 'instructions', 'runner', 'provider', 'model'] : ['mode', 'agent_id', 'session_policy'];
  const keys = ['kind', 'id', ...fields];
  if ((!agent && edit.kind !== 'stage') || Object.keys(edit).length !== keys.length
      || !keys.every(key => Object.hasOwn(edit, key))) throw new Problem('invalidRequest');

  const flow = parseDocument(raw.workflow);
  const registry = parseDocument(raw.registry);
  const index = (agent ? current.profiles : current.stages).findIndex(p => p.id === edit.id);
  if (index < 0) throw new Problem('invalidRequest');
  if (agent) {
    if (remove) registry.deleteIn(['profiles', index]);
    else for (const key of fields) registry.setIn(['profiles', index, key], edit[key]);
    registry.set('revision', active.registry_revision + 1);
    flow.set('agent_registry_revision', active.registry_revision + 1);
  } else {
    const editable = ['manual', 'assisted', 'autonomous'];
    const stage = current.stages[index]!;
    if (stage.id === active.start || !editable.includes(stage.mode) || !stage.role || stage.role === 'reviewer'
        || typeof edit.mode !== 'string' || !editable.includes(edit.mode)) throw new Problem('agentForbidden');
    for (const key of fields) {
      if (key === 'agent_id' && edit.agent_id === null) flow.deleteIn(['stages', index, key]);
      else flow.setIn(['stages', index, key], edit[key]);
    }
    if (edit.mode === 'manual') {
      flow.deleteIn(['stages', index, 'session_group']);
      flow.deleteIn(['stages', index, 'prompt']);
    }
  }
  flow.set('version', Number(active.revision.split('@')[1]) + 1);
  return { ...raw, workflow: flow.toString({ indentSeq: !/^stages:.*\n-/m.test(raw.workflow) }),
    registry: agent ? registry.toString({ indentSeq: !/^profiles:.*\n-/m.test(raw.registry) }) : raw.registry };
}

export function projectAgents(db: DatabaseSync, project: Project, command?: {
  id: string; revision: string; body: Record<string, unknown>
}) {
  const view = workflowEditor(db, project, command && {
    ...command, body: { ...command.body, kind: 'agent_settings' }
  });
  const draft = readDraft(db, draftScope(project));
  const raw = !view.conflict && draft ? draft.raw : sources(project);
  return agentView(project, 'project', raw, view.workflow, view.revision, view.has_draft, view.conflict);
}

// Editing has no authority to activate a project workflow. Keep one private draft per checkout pair.
export function workflowEditor(db: DatabaseSync, project: Project, command?: {
  id: string; revision: string; body: Record<string, unknown>
}) {
  db.exec('CREATE TABLE IF NOT EXISTS workflow_drafts (scope TEXT PRIMARY KEY, draft TEXT NOT NULL) STRICT');
  const scope = draftScope(project);
  const fingerprint = digest(['workflow_draft', scope, command?.revision, command?.body]);
  if (command) {
    const row = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(command.id);
    if (row) {
      if (row.fingerprint !== fingerprint) throw new Problem('requestConflict');
      if (!row.result) throw new Problem('uncertainCommand');
      return JSON.parse(String(row.result)) as Editor;
    }
  }
  const raw = sources(project);
  const active = loadWorkflow(project, raw);
  const draft = readDraft(db, scope);
  function inspect(value?: Draft, loaded?: Workflow): Editor {
    if (value && !loaded && value.base === active.digest) {
      try { loaded = loadWorkflow(project, value.raw); }
      catch (error) {
        // A missing draft-only file must not prevent the owner from discarding the draft.
        if (!(error instanceof Problem && error.code === 'missingInstructions')) throw error;
      }
    }
    const conflict = !!value && (!loaded || value.digest !== loaded.digest);
    return {
      graph: conflict ? null : editableGraph((value?.raw ?? raw).workflow),
      workflow: loaded && !conflict ? loaded : active,
      active_revision: active.revision, has_draft: !!value, conflict,
      revision: digest([active.digest, value, conflict])
    };
  }
  const before = inspect(draft);
  if (!command) return before;
  if (command.revision !== before.revision) throw new Problem('concurrentEdit');
  let next: Draft | undefined;
  let proposal: Workflow | undefined;
  if (command.body.kind === 'discard') {
    if (Object.keys(command.body).length !== 1) throw new Problem('invalidRequest');
  } else {
    if (before.conflict || (before.has_draft && command.body.kind === 'guided_stages')) throw new Problem('concurrentEdit');
    const files = modify(draft?.raw ?? raw, active, before.workflow, command.body);
    proposal = loadWorkflow(project, files);
    next = { base: active.digest, raw: files, digest: proposal.digest };
  }
  const result = inspect(next, proposal);
  db.exec('BEGIN IMMEDIATE');
  try {
    if (next) db.prepare('INSERT OR REPLACE INTO workflow_drafts VALUES (?, ?)').run(scope, JSON.stringify(next));
    else db.prepare('DELETE FROM workflow_drafts WHERE scope = ?').run(scope);
    db.prepare('INSERT INTO commands VALUES (?, ?, ?)').run(command.id, fingerprint, JSON.stringify(result));
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export type Editor = { graph: Graph | null; workflow: Workflow; active_revision: string; has_draft: boolean; conflict: boolean; revision: string };

// Preserve the original JSON until the YAML parser has checked for duplicate keys.
// An import can replace the editor's local copy only. Saving still needs a fresh revision.
export function openGraph(db: DatabaseSync, project: Project, revision: string, input: Record<string, unknown>) {
  const { json } = input;
  if (Object.keys(input).length !== 1 || typeof json !== 'string' || Buffer.byteLength(json) > 128 * 1024) {
    throw new Problem('invalidRequest');
  }
  const state = workflowEditor(db, project);
  if (!state.graph || state.revision !== revision) throw new Problem('concurrentEdit');
  let graph: unknown;
  try { graph = JSON.parse(json); }
  catch { throw new Problem('invalidWorkflow'); }
  checkGraph(graph);
  if (graph.id !== state.graph.id || (graph.version !== state.graph.version
      && graph.version !== Number(state.active_revision.split('@')[1]) + 1)) throw new Problem('invalidWorkflow');
  if (graph.agent_registry_revision !== state.graph.agent_registry_revision) throw new Problem('registryRevision');
  const raw = readDraft(db, draftScope(project))?.raw ?? sources(project);
  loadWorkflow(project, { workflow: json, registry: raw.registry });
  return graph;
}
