import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parse, parseDocument, stringify } from 'yaml';
import type { EpicArchitecture } from './epic-plans.js';
import type { EpicColor } from './epic-colors.js';
import { Problem } from './errors.js';
import { pinWorkflow } from './workflow.js';
import { taskTypes } from './ticket-types.js';
import { destination, localBranch, remoteBranch, repositoryRoot } from './git.js';

export type Project = { repo: string; knowledge: string; storage?: 'embedded' | 'external-local' | 'external-git' };
type PrototypeInput = { title: string; branch: string; targetVersion?: string };
export type TaskInput = PrototypeInput & {
  type: string; description?: string; remote?: string; workflow?: string; priority?: string; assignee?: string; deadline?: string;
};

export function utcTime(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|\+00:00)$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 19) === value.slice(0, 19);
}

export const validId = (id: string) => /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(id);

export function exists(path: string, kind: 'file' | 'directory'): boolean {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return false;
  if (kind === 'file' ? !stat.isFile() : !stat.isDirectory()) throw new Problem('unsafePath');
  return true;
}

export function repository(project: Project): string {
  const root = repositoryRoot(project.repo);
  exists(project.knowledge, 'directory');
  const manifest = join(project.knowledge, 'project.yaml');
  if (!exists(manifest, 'file')) return basename(root);
  try {
    const id = parse(readFileSync(manifest, 'utf8'), { maxAliasCount: 0 }).source.id;
    if (typeof id === 'string' && validId(id)) return id;
  } catch {
    // The parser error can contain private project data.
  }
  throw new Problem('invalidProject');
}

export function writeAtomic(file: string, bytes: string) {
  const temp = file + '.' + randomUUID() + '.tmp';
  writeFileSync(temp, bytes, { flag: 'wx', mode: 0o600, flush: true });
  renameSync(temp, file);
}

export type PrototypeDecision = {
  id: string; actor: string; at: string; action: 'abandon' | 'reopen'; reason?: string;
};

export type TrialOrigin = {
  type: string; workflow: string; workflow_revision: string; workflow_snapshot: string; workflow_digest: string;
  agent_registry_revision: number; stage: string; visit_id: string; automation_run: string | null;
};

export type PendingQuestion = {
  id: string; visit_id: string; context_id: string; question_revision: number;
  recipient: string; text: string; suggestions: string[];
};

function validTarget(id: unknown) {
  return id === null || (typeof id === 'string' && validId(id));
}

export type TargetChange = {
  from: string | null; to: string | null; actor: string; reason: string; at: string;
};

export function releaseRecord(project: Project, id: string) {
  if (!validId(id)) throw new Problem('invalidVersion');
  const root = join(project.knowledge, 'releases');
  if (!exists(root, 'directory')) return;
  const dir = join(root, id);
  const shipped = exists(dir, 'directory') && exists(join(dir, 'manifest.yaml'), 'file');
  const file = join(root, id + '.yaml');
  if (!exists(file, 'file')) {
    if (shipped) throw new Problem('frozenVersion');
    return;
  }
  const raw = readFileSync(file, 'utf8');
  let data;
  try {
    data = parse(raw, { maxAliasCount: 0 });
  } catch {
    throw new Problem('invalidBacklog');
  }
  if (data?.schema_version !== 1 || data.id !== id || typeof data.name !== 'string'
      || typeof data.state !== 'string') throw new Problem('invalidBacklog');
  const frozen = shipped || !!data.manifest || !['planned', 'preparing', 'exploratory'].includes(data.state);
  return { data, frozen, raw };
}

export type Ticket = {
  assignment_source?: { kind: 'github_issue' | 'github_pull_request'; number: number };
  epic_color?: EpicColor;
  epic_architecture?: EpicArchitecture;
  epic_plan?: { from?: 'design'; previous_revision: string; proposal: string; approved_by: string; at: string; children: string[] };
  abandonment?: { from: string; previous_revision: string; actor: string; at: string; reason: string };
  target_history?: TargetChange[];
  blocks?: string[]; interfaces?: string[];
  specs?: string[]; requirements?: string[]; tests?: string[]; agentic_tests?: string[]; spec_revisions?: Record<string, number>;
  workflow_snapshot?: string; workflow_digest?: string; agent_registry_revision?: number;
  visit_id?: string; context_id?: string; pending_question?: PendingQuestion | null;
  prototype_history?: PrototypeDecision[];
  prototype_origin?: TrialOrigin | null;
  prototype_handoff?: {
    preparation: string; selection: string; candidate: string; from: string; snapshot: string;
    actor: string; at: string; source: Ticket['source']; to: string; recheck: string[];
  };
  prototype_preparations?: import('./preparation.js').Preparation[];
  prototype_selections?: import('./selection.js').Selection[];
  schema_version: number; id: string; kind: string; title: string; type: string;
  workflow: string; workflow_revision: string; stage: string; status: string;
  deadline?: string; priority: string; assignees: string[]; parent: string | null;
  selected_worker: string | null; target_version: string | null; depends_on: string[];
  source: {
    repository: string; remote: string | null; target_branch: string;
    github_repository?: string; github_repository_id?: number;
    spec_branch?: { initial: string; named: boolean };
    remote_fingerprint?: string; work_branch: string | null; base_oid?: string; pull_request: number | null;
  };
};

export function createPrototype(project: Project, input: PrototypeInput) {
  return createTask(project, { ...input, type: 'prototype' });
}

export function prepareTask(project: Project, input: TaskInput, id = 'DV-' + randomUUID(),
  parent: string | null = null, depends_on: string[] = [], deferWorkflow = false) {
  if (typeof input.title !== 'string' || !input.title.trim()) throw new Problem('invalidTitle');
  if (typeof input.branch !== 'string' || !input.branch) throw new Problem('invalidBranch');
  const prototype = input.type === 'prototype';
  const workflow = prototype ? 'prototype' : 'standard-sdd';
  if (!taskTypes.includes(input.type)
      || (input.workflow !== undefined && input.workflow !== workflow)
      || (input.priority !== undefined && !['P0', 'P1', 'P2', 'P3'].includes(input.priority))
      || (input.assignee !== undefined && (typeof input.assignee !== 'string' || !input.assignee.trim()))
      || (input.description !== undefined && typeof input.description !== 'string')) throw new Problem('invalidTask');
  if (input.deadline !== undefined && !utcTime(input.deadline)) throw new Problem('invalidDeadline');
  if (input.targetVersion !== undefined && (typeof input.targetVersion !== 'string' || !validId(input.targetVersion))) {
    throw new Problem('invalidVersion');
  }
  const repositoryId = repository(project);
  if (input.targetVersion && releaseRecord(project, input.targetVersion)?.frozen) throw new Problem('frozenVersion');
  if (input.remote !== undefined) remoteBranch(project.repo, input.remote, input.branch);
  else localBranch(project.repo, input.branch);

  const ticket = {
    schema_version: 1, id, title: input.title, kind: 'task', type: input.type,
    parent, depends_on, target_version: input.targetVersion ?? null,
    ...(input.deadline ? { deadline: input.deadline } : {}),
    priority: input.priority ?? 'P2', stage: 'backlog', status: 'planned', assignees: input.assignee ? [input.assignee] : [],
    selected_worker: null, workflow, workflow_revision: prototype ? 'prototype@1' : 'standard-sdd@4',
    ...(!deferWorkflow && pinWorkflow(project, prototype)),
    source: { repository: repositoryId, remote: input.remote ?? null, target_branch: input.branch,
      ...(input.remote && { remote_fingerprint: destination(project.repo, input.remote).fingerprint }),
      work_branch: null, pull_request: null },
    specs: [], requirements: [], tests: []
  };
  const body = '\n# Description\n' + (input.description ? '\n' + input.description + '\n' : '');
  const bytes = '---\n' + stringify(ticket, { compat: 'yaml-1.1' }) + '---\n' + body;
  return { ticket, bytes, body };
}

export function createTask(project: Project, input: TaskInput): Ticket {
  const { ticket, bytes } = prepareTask(project, input);
  const tickets = join(project.knowledge, 'tickets');
  if (!exists(tickets, 'directory')) mkdirSync(tickets, { recursive: true });
  const dir = join(tickets, ticket.id);
  mkdirSync(dir);
  writeAtomic(join(dir, 'ticket.md'), bytes);
  return ticket;
}

export function readTicket(project: Project, id: string): Ticket {
  return loadTicket(project, id).ticket;
}

export function ticketRecords(project: Project) {
  const repositoryId = repository(project);
  const dir = join(project.knowledge, 'tickets');
  if (!exists(dir, 'directory')) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && validId(entry.name)).sort((a, b) => a.name.localeCompare(b.name))
    .map(entry => loadTicket(project, entry.name, repositoryId));
}

export function loadTicket(project: Project, id: string, repositoryId = repository(project)) {
  if (!validId(id)) throw new Problem('invalidId');
  const tickets = join(project.knowledge, 'tickets');
  const dir = join(tickets, id);
  const file = join(dir, 'ticket.md');
  if (!exists(tickets, 'directory') || !exists(dir, 'directory') || !exists(file, 'file')) {
    throw new Problem('missingTicket');
  }
  const raw = readFileSync(file, 'utf8');
  const header = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(raw);
  if (!header?.[1]) throw new Problem('invalidTicket');
  const body = raw.slice(header[0].length);
  const document = parseDocument(header[1]);
  if (document.errors.length) throw new Problem('invalidTicket');
  let ticket: Ticket;
  try {
    ticket = document.toJS({ maxAliasCount: 0 });
  } catch {
    throw new Problem('invalidTicket');
  }
  if (ticket?.schema_version !== 1 || ticket.id !== id || ticket.source?.repository !== repositoryId
      || !Array.isArray(ticket.assignees) || ticket.assignees.some(ref => typeof ref !== 'string' || !ref.trim())
      || (ticket.assignment_source !== undefined && (!['github_issue', 'github_pull_request'].includes(ticket.assignment_source?.kind)
        || !Number.isSafeInteger(ticket.assignment_source.number) || ticket.assignment_source.number < 1
        || (ticket.assignment_source.kind === 'github_pull_request' && ticket.source.pull_request !== ticket.assignment_source.number)))
      || (ticket.deadline != null && !utcTime(ticket.deadline))
      || (ticket.target_history !== undefined && (!Array.isArray(ticket.target_history)
        || ticket.target_history.some(event => !utcTime(event?.at) || typeof event.actor !== 'string'
          || typeof event.reason !== 'string' || !validTarget(event.from) || !validTarget(event.to))))
      || typeof ticket.title !== 'string' || typeof ticket.source.target_branch !== 'string') {
    throw new Problem('invalidTicket');
  }
  function render(fields: Record<string, unknown>, source: Partial<Ticket['source']> = {}) {
    for (const [key, value] of Object.entries(fields)) document.set(key, value);
    for (const [key, value] of Object.entries(source)) document.setIn(['source', key], value);
    return '---\n' + document.toString() + '---\n' + body;
  }
  function update(fields: Record<string, unknown>, source: Partial<Ticket['source']> = {}) {
    if (readFileSync(file, 'utf8') !== raw) throw new Problem('concurrentEdit');
    writeAtomic(file, render(fields, source));
  }
  return { ticket, body, raw, update, render };
}
