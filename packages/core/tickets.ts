import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parse, parseDocument, stringify } from 'yaml';
import { Problem } from './errors.js';
import { localBranch, repositoryRoot } from './git.js';

export type Project = { repo: string; knowledge: string; storage?: 'embedded' | 'external-local' | 'external-git' };
type PrototypeInput = { title: string; branch: string; targetVersion?: string };

export const validId = (id: string) => /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(id);

export function exists(path: string, kind: 'file' | 'directory'): boolean {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return false;
  if (kind === 'file' ? !stat.isFile() : !stat.isDirectory()) throw new Problem('unsafePath');
  return true;
}

function repository(project: Project): string {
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

export type Ticket = {
  prototype_history?: PrototypeDecision[];
  schema_version: number; id: string; kind: string; title: string; type: string;
  workflow: string; workflow_revision: string; stage: string; status: string;
  selected_worker: string | null; target_version: string | null; depends_on: string[];
  source: {
    repository: string; remote: string | null; target_branch: string;
    work_branch: string | null; base_oid?: string; pull_request: number | null;
  };
};

export function createPrototype(project: Project, input: PrototypeInput) {
  if (!input.title.trim()) throw new Problem('invalidTitle');
  if (input.targetVersion !== undefined && !validId(input.targetVersion)) throw new Problem('invalidVersion');
  const repositoryId = repository(project);
  localBranch(project.repo, input.branch);

  const id = 'DV-' + randomUUID();
  const ticket = {
    schema_version: 1, id, title: input.title, kind: 'task', type: 'prototype',
    parent: null, depends_on: [], target_version: input.targetVersion ?? null,
    priority: 'P2', stage: 'backlog', status: 'planned', assignees: [], selected_worker: null,
    workflow: 'prototype', workflow_revision: 'prototype@1',
    source: { repository: repositoryId, remote: null, target_branch: input.branch, work_branch: null, pull_request: null },
    specs: [], requirements: [], tests: []
  };
  const tickets = join(project.knowledge, 'tickets');
  if (!exists(tickets, 'directory')) mkdirSync(tickets, { recursive: true });
  const dir = join(tickets, id);
  mkdirSync(dir);
  const bytes = '---\n' + stringify(ticket, { compat: 'yaml-1.1' }) + '---\n\n# Description\n';
  writeAtomic(join(dir, 'ticket.md'), bytes);
  return ticket;
}

export function readTicket(project: Project, id: string): Ticket {
  return loadTicket(project, id).ticket;
}

export function loadTicket(project: Project, id: string) {
  if (!validId(id)) throw new Problem('invalidId');
  const repositoryId = repository(project);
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
      || typeof ticket.title !== 'string' || typeof ticket.source.target_branch !== 'string') {
    throw new Problem('invalidTicket');
  }
  function update(fields: Record<string, unknown>, source: Partial<Ticket['source']> = {}) {
    for (const [key, value] of Object.entries(fields)) document.set(key, value);
    for (const [key, value] of Object.entries(source)) document.setIn(['source', key], value);
    if (readFileSync(file, 'utf8') !== raw) throw new Problem('concurrentEdit');
    writeAtomic(file, '---\n' + document.toString() + '---\n' + body);
  }
  return { ticket, update };
}
