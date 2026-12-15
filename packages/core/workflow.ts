import { hash, randomUUID } from 'node:crypto';
import { linkSync, lstatSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { parse, stringify } from 'yaml';
import { supportsEffort } from './agent-options.js';
import { Problem } from './errors.js';
import { reviewInputs } from './sessions.js';
import type { Project, Ticket } from './tickets.js';

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => v !== null && typeof v === 'object' && !Array.isArray(v);
const id = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9][\w-]*$/.test(v);
const ids = (v: unknown): v is string[] => Array.isArray(v) && v.every(id);
const positive = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) > 0;
const setting = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9][\w./:-]{0,119}$/.test(v)
  && !/^(?:sk-|gh[pousr]_|github_pat_)/i.test(v);

export function decode(raw: string): Row {
  try {
    const value: unknown = parse(raw, { maxAliasCount: 0 });
    if (isRow(value)) return value;
  } catch {
    // YAML errors may quote instructions and private settings.
  }
  throw new Problem('invalidWorkflow');
}

// Resolve each path component under the authoritative knowledge directory, including nested instructions.
export function readKnowledge(root: string, name: unknown) {
  if (typeof name !== 'string' || /[\\:\0]/.test(name)) throw new Problem('unsafePath');
  let file = root;
  if (!lstatSync(root).isDirectory()) throw new Problem('unsafePath');
  const parts = name.split('/');
  for (const [i, part] of parts.entries()) {
    if (!part || part === '.' || part === '..') throw new Problem('unsafePath');
    file = join(file, part);
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (!stat || (i === parts.length - 1 ? !stat.isFile() : !stat.isDirectory())) throw new Problem('unsafePath');
  }
  return readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
}

export function sourcePaths(project: Project, prototype = false) {
  const root = project.knowledge;
  const manifest = decode(readKnowledge(root, 'project.yaml'));
  const workflow = prototype ? 'workflows/prototype.yaml' : manifest.workflow ?? 'workflow.yaml';
  const registry = manifest.agent_registry ?? 'agents/index.yaml';
  if (typeof workflow !== 'string' || typeof registry !== 'string') throw new Problem('unsafePath');
  return { workflow, registry };
}

export type WorkflowSource = { workflow: string; registry: string; documents?: Record<string, string> };

export function sources(project: Project, prototype = false): WorkflowSource {
  const { workflow, registry } = sourcePaths(project, prototype);
  return { workflow: readKnowledge(project.knowledge, workflow), registry: readKnowledge(project.knowledge, registry) };
}

const profileFields = new Set(['id', 'name', 'instructions', 'runner', 'provider', 'model',
  'allowed_roles', 'read_only', 'expertise', 'consultation', 'effort', 'sessions']);

// A prompt reference is always a project Markdown file. Include its content
// in the workflow identity so replacing a file invalidates stale previews.
function document(root: string, documents: WorkflowSource['documents'], path: unknown, folder: 'agents' | 'stages') {
  if (typeof path !== 'string' || !path.startsWith(folder + '/') ||
      !/^(?:agents|stages)\/(?:revisions\/)?[\w.-]+\.md$/.test(path)) throw new Problem('invalidAgentFile');
  const text = documents?.[path] ?? readKnowledge(root, path);
  if (!text.trim() || text.includes('\0') || text.length > (folder === 'agents' ? 32000 : 12000)) throw new Problem('invalidAgentFile');
  return { path, text };
}

function profile(root: string, p: unknown, documents?: WorkflowSource['documents']) {
  if (!isRow(p) || !id(p.id) || typeof p.name !== 'string' || !p.name.trim()
      || Object.keys(p).some(key => !profileFields.has(key)) || !ids(p.allowed_roles) || !p.allowed_roles.length
      || (p.read_only !== undefined && typeof p.read_only !== 'boolean')) throw new Problem('invalidProfile');
  const configured = setting(p.runner) && setting(p.provider) && setting(p.model);
  if (!configured && (p.runner !== null || p.provider !== null || p.model !== null)) throw new Problem('invalidProfile');
  const sessions = p.sessions;
  if (sessions !== undefined && (!ids(sessions) || new Set(sessions).size !== sessions.length ||
      sessions.some(s => !/^session-[a-f0-9-]{36}$/.test(s)))) throw new Problem('invalidPolicy');
  const effort = p.effort;
  if (effort !== undefined && !supportsEffort(p.runner, effort)) throw new Problem('invalidEffort');
  let instructions: string;
  try {
    if (typeof p.instructions !== 'string') throw new Problem('missingInstructions');
    instructions = documents && Object.hasOwn(documents, p.instructions)
      ? documents[p.instructions]! : readKnowledge(root, p.instructions);
    if (!instructions.trim()) throw new Problem('missingInstructions');
  } catch {
    throw new Problem('missingInstructions');
  }
  return {
    id: p.id, name: p.name, instructions: p.instructions as string, instruction_digest: hash('sha256', instructions),
    ...(sessions && { sessions }), ...(effort && { effort }), configured, runner: p.runner as string | null, provider: p.provider as string | null, model: p.model as string | null,
    allowed_roles: p.allowed_roles, read_only: p.read_only === true, used_by: [] as string[]
  };
}

const modes = ['manual', 'assisted', 'autonomous', 'action', 'gate', 'event'];
const policies = ['fresh', 'resume_if_compatible', 'fresh_independent'];

function stage(s: unknown, profiles: Map<string, ReturnType<typeof profile>>) {
  if (!isRow(s) || !id(s.id) || (s.role !== undefined && !id(s.role)) || (s.requires !== undefined && !ids(s.requires))
      || (s.session_group !== undefined && !id(s.session_group)) || (s.terminal !== undefined && typeof s.terminal !== 'boolean')
      || ['runner', 'provider', 'model', 'instructions'].some(k => k in s)) throw new Problem('invalidStage');
  const mode = s.terminal ? 'terminal' : s.mode;
  const resolution = s.resolution ?? null;
  if (resolution !== null && (!s.terminal || (resolution !== 'abandoned' && resolution !== 'completed'))) {
    throw new Problem('invalidStage');
  }
  if (typeof mode !== 'string' || (s.terminal ? s.mode !== undefined : !modes.includes(mode))) throw new Problem('invalidMode');
  const assisted = mode === 'assisted' || mode === 'autonomous';
  const policy = s.session_policy ?? (assisted ? 'fresh' : 'none');
  const transitions = s.transitions ?? {};
  if (!isRow(transitions) || !Object.keys(transitions).every(id) || !Object.values(transitions).every(id)
      || (s.terminal && Object.keys(transitions).length)) throw new Problem('invalidExit');
  const assigned = s.assigned_agent;
  if (assigned !== undefined && (!id(assigned) || !profiles.has(assigned))) throw new Problem('unknownProfile');
  const prompt = s.prompt;
  if (prompt !== undefined && ((!assisted && !assigned) || typeof prompt !== 'string' || !prompt.trim() || prompt.length > 12000 ||
      prompt.includes('\0'))) throw new Problem('invalidPrompt');
  const effort = s.effort;
  if (effort !== undefined && ((!assisted && !assigned) || !supportsEffort(profiles.get(String(assigned ?? s.agent_id))?.runner, effort))) throw new Problem('invalidEffort');
  let agent: string | null = null;
  if (assisted) {
    if (!id(s.agent_id)) throw new Problem('missingProfile');
    const p = profiles.get(s.agent_id);
    if (!p) throw new Problem('unknownProfile');
    if (!id(s.role) || !p.allowed_roles.includes(s.role)) throw new Problem('profileRole');
    if (typeof policy !== 'string' || !policies.includes(policy)) throw new Problem('invalidPolicy');
    if (s.role === 'reviewer' || policy === 'fresh_independent') {
      if (s.role !== 'reviewer' || policy !== 'fresh_independent' || !p.read_only || s.read_only !== true
          || !ids(s.allowed_context) || !s.allowed_context.length
          || s.allowed_context.some(input => !reviewInputs.some(allowed => input === allowed))) throw new Problem('reviewScope');
    }
    agent = p.id;
    p.used_by.push(s.id);
  } else if (s.agent_id !== undefined || policy !== 'none') {
    throw new Problem('agentForbidden');
  }
  let handoff: { migrate_to: string; recheck: string[] } | undefined;
  if (s.migrate_to !== undefined || s.recheck !== undefined) {
    if (mode !== 'manual' || !id(s.migrate_to) || !ids(s.recheck) || !s.recheck.length
        || new Set(s.recheck).size !== s.recheck.length) throw new Problem('invalidStage');
    handoff = { migrate_to: s.migrate_to, recheck: s.recheck };
  }
  const gates = s.gates ?? [];
  if (!Array.isArray(gates) || (s.action !== undefined && !setting(s.action))) throw new Problem('invalidStage');
  return {
    ...handoff, ...(assigned && { assigned_agent: assigned }), ...(effort && { effort }), ...(prompt && { prompt }), id: s.id, mode, resolution, role: s.role ?? null, agent_id: agent, session_policy: policy as string,
    session_group: s.session_group ?? null, requires: s.requires ?? [], action: s.action ?? null,
    gates: gates.map(g => {
      if (!isRow(g) || !id(g.type) || (g.scope !== undefined && !id(g.scope))) throw new Problem('invalidStage');
      return { type: g.type, scope: g.scope ?? null };
    }),
    transitions: transitions as Record<string, string>, read_only: s.read_only === true,
    allowed_context: ids(s.allowed_context) ? s.allowed_context : []
  };
}

function limits(value: unknown) {
  if (value === undefined) return null;
  if (!isRow(value) || !positive(value.max_attempts_per_stage) || !positive(value.max_total_transitions)) {
    throw new Problem('invalidLimits');
  }
  return { max_attempts_per_stage: value.max_attempts_per_stage, max_total_transitions: value.max_total_transitions };
}

export function loadWorkflow(project: Project, raw = sources(project)) {
  const flow = decode(raw.workflow);
  const registry = decode(raw.registry);
  if (flow.schema_version !== 1 || !id(flow.id) || !positive(flow.version) || !id(flow.start)
      || !Array.isArray(flow.stages)) throw new Problem('invalidWorkflow');
  if (registry.schema_version !== 1 || !positive(registry.revision) || !Array.isArray(registry.profiles)
      || (flow.agent_registry_revision !== undefined && flow.agent_registry_revision !== registry.revision)) {
    throw new Problem('registryRevision');
  }
  const guide = registry.guide === undefined ? undefined : document(project.knowledge, raw.documents, registry.guide, 'agents');
  const profiles = registry.profiles.map(p => ({
    ...profile(project.knowledge, p, raw.documents),
    ...(guide && { guide: guide.path, guide_digest: hash('sha256', guide.text) })
  }));
  const byId = new Map(profiles.map(p => [p.id, p]));
  if (byId.size !== profiles.length) throw new Problem('duplicateProfile');
  const stages = flow.stages.map((s): ReturnType<typeof stage> & { prompt_file?: string } => {
    const task = stage(s, byId);
    if (!isRow(s) || s.prompt_file === undefined) return task;
    if (task.prompt) throw new Problem('invalidPrompt');
    const file = document(project.knowledge, raw.documents, s.prompt_file, 'stages');
    return { ...task, prompt_file: file.path, prompt: file.text };
  });
  const names = new Set(stages.map(s => s.id));
  if (names.size !== stages.length) throw new Problem('duplicateStage');
  if (!names.has(flow.start) || stages.some(s => Object.values(s.transitions).some(dest => !names.has(dest)))) {
    throw new Problem('invalidExit');
  }
  const digest = hash('sha256', JSON.stringify([raw.workflow, raw.registry, profiles.map(p => p.instruction_digest),
    ...(guide ? [guide.text] : []), ...stages.filter(s => s.prompt_file).map(s => s.prompt)]));
  return { id: flow.id, revision: flow.id + '@' + flow.version, registry_revision: registry.revision, digest,
    start: flow.start, stages, profiles, retry_policy: limits(flow.retry_policy) };
}

export type Workflow = ReturnType<typeof loadWorkflow>;

export function checkEntry(flow: Workflow, prototype: boolean) {
  const backlog = flow.stages.find(s => s.id === flow.start);
  const next = flow.stages.find(s => s.id === (prototype ? 'trial' : 'spec'));
  if (flow.id !== (prototype ? 'prototype' : 'standard-sdd') || backlog?.id !== 'backlog'
      || backlog.mode !== 'manual' || !next
      || backlog.transitions[prototype ? 'open' : 'start'] !== next.id
      || (prototype ? flow.stages.some(s => s.mode !== 'manual') : !next.gates.some(
        g => g.type === 'human_approval' && g.scope === 'specification'))) throw new Problem('workflowSnapshot');
}

// Content-address the normalized, portable contract. Keep instruction text in its original files.
export function pinWorkflow(project: Project, prototype: boolean) {
  const root = project.knowledge;
  if (!lstatSync(join(root, 'project.yaml'), { throwIfNoEntry: false })) return;
  const manifest = decode(readKnowledge(root, 'project.yaml'));
  if (!manifest.workflow && !lstatSync(join(root, 'workflow.yaml'), { throwIfNoEntry: false })) return;
  const flow = loadWorkflow(project, sources(project, prototype));
  checkEntry(flow, prototype);
  return storeWorkflow(project, flow);
}

export function snapshotOf(flow: Workflow) {
  const bytes = stringify(flow, { compat: 'yaml-1.1' });
  return { bytes, snapshot: hash('sha256', bytes) };
}

export function storeWorkflow(project: Project, flow: Workflow) {
  const root = project.knowledge;
  const { bytes, snapshot } = snapshotOf(flow);
  let dir = root;
  for (const part of ['workflows', 'revisions']) {
    dir = join(dir, part);
    if (!lstatSync(dir, { throwIfNoEntry: false })) mkdirSync(dir, { recursive: true });
    if (!lstatSync(dir).isDirectory()) throw new Problem('unsafePath');
  }
  const file = join(dir, snapshot + '.yaml');
  if (!lstatSync(file, { throwIfNoEntry: false })) {
    const temp = file + '.' + randomUUID() + '.tmp';
    writeFileSync(temp, bytes, { flag: 'wx', flush: true, mode: 0o600 });
    try { linkSync(temp, file); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
    finally { unlinkSync(temp); }
  }
  if (readKnowledge(root, 'workflows/revisions/' + snapshot + '.yaml') !== bytes) throw new Problem('workflowSnapshot');
  return { workflow_revision: flow.revision, workflow_snapshot: snapshot,
    workflow_digest: flow.digest, agent_registry_revision: flow.registry_revision };
}

export function pinnedWorkflow(project: Project, ticket: Ticket): Workflow {
  try {
    const snapshot = ticket.workflow_snapshot;
    if (!snapshot || !/^[a-f0-9]{64}$/.test(snapshot)) throw new Problem('workflowSnapshot');
    const raw = readKnowledge(project.knowledge, 'workflows/revisions/' + snapshot + '.yaml');
    if (hash('sha256', raw) !== snapshot) throw new Problem('workflowSnapshot');
    const flow = decode(raw) as Workflow;
    if (flow.id !== ticket.workflow || flow.revision !== ticket.workflow_revision || flow.digest !== ticket.workflow_digest
        || flow.registry_revision !== ticket.agent_registry_revision) throw new Problem('workflowSnapshot');
    const prototype = ticket.workflow === 'prototype';
    checkEntry(flow, prototype);
    const missingLimits = !Object.hasOwn(flow, 'retry_policy');
    const missingHandoff = prototype && !flow.stages.some(s => s.migrate_to);
    if (missingLimits || missingHandoff) {
      // Recover omitted fields only if the original source digest and every stored field match.
      try {
        const current = loadWorkflow(project, sources(project, prototype));
        const { retry_policy, ...legacy } = current;
        const stages = current.stages.map(({ resolution, migrate_to, recheck, ...rest }) => ({
          ...rest, ...(!missingLimits && { resolution }), ...(!missingHandoff && migrate_to && { migrate_to, recheck })
        }));
        if (isDeepStrictEqual(flow, { ...legacy, stages, ...(!missingLimits && { retry_policy }) })) return current;
      } catch { /* Preserve read access to the pinned route. */ }
      if (missingLimits) return { ...flow, retry_policy: null, stages: flow.stages.map(s => ({ ...s, resolution: null })) };
    }
    return flow;
  } catch {
    throw new Problem('workflowSnapshot');
  }
}
