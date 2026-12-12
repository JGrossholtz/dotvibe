import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parse, stringify } from 'yaml';
import { Problem } from './errors.js';
import { localBranch, repositoryRoot } from './git.js';

export type Project = { repo: string; knowledge: string };
type PrototypeInput = { title: string; branch: string; targetVersion?: string };

const validId = (id: string) => /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(id);

function exists(path: string, kind: 'file' | 'directory'): boolean {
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
  const temp = join(dir, 'ticket.tmp');
  writeFileSync(temp, bytes, { flag: 'wx', flush: true });
  renameSync(temp, join(dir, 'ticket.md'));
  return ticket;
}

export function readTicket(project: Project, id: string): ReturnType<typeof createPrototype> {
  if (!validId(id)) throw new Problem('invalidId');
  const repositoryId = repository(project);
  const tickets = join(project.knowledge, 'tickets');
  const dir = join(tickets, id);
  const file = join(dir, 'ticket.md');
  if (!exists(tickets, 'directory') || !exists(dir, 'directory') || !exists(file, 'file')) {
    throw new Problem('missingTicket');
  }
  const header = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(readFileSync(file, 'utf8'))?.[1];
  try {
    const ticket = header && parse(header, { maxAliasCount: 0 });
    if (ticket?.schema_version === 1 && ticket.id === id && ticket.source?.repository === repositoryId
        && typeof ticket.title === 'string' && typeof ticket.source.target_branch === 'string') return ticket;
  } catch {
    // Reject invalid front matter without printing the raw record.
  }
  throw new Problem('invalidTicket');
}
