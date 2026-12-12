import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, realpathSync, rmdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Problem } from './errors.js';
import { git, localBranch } from './git.js';
import { exists, loadTicket, type Project, type Ticket, writeAtomic } from './tickets.js';
import { privateDirectory, worker } from './worker.js';

type Workspace = { id: string; path: string; branch: string; base: string };
type Binding = Workspace & {
  worker: string; repository: string; target: string; worktreeId: string; registration: string;
};

function commonDir(repo: string) {
  const dir = git(repo, ['rev-parse', '--git-common-dir']);
  if (!dir) throw new Problem('workspaceMismatch');
  return realpathSync(resolve(repo, dir));
}

// A path can be reused after a checkout was deleted. Verify both sides of the Git link.
function registration(path: string, repository: string, branch: string) {
  if (!lstatSync(path, { throwIfNoEntry: false })?.isDirectory()
      || !lstatSync(join(path, '.git'), { throwIfNoEntry: false })?.isFile()
      || commonDir(path) !== repository || git(path, ['symbolic-ref', '-q', 'HEAD']) !== 'refs/heads/' + branch) {
    throw new Problem('workspaceMismatch');
  }
  const admin = git(path, ['rev-parse', '--absolute-git-dir']);
  if (!admin || resolve(admin, readFileSync(join(admin, 'gitdir'), 'utf8').trimEnd()) !== join(path, '.git')) {
    throw new Problem('workspaceMismatch');
  }
  const stat = statSync(admin, { bigint: true });
  return [admin, stat.dev, stat.ino, stat.birthtimeNs].join(':');
}

function checkPrototype(ticket: Ticket) {
  if (ticket.kind !== 'task' || ticket.type !== 'prototype' || ticket.workflow !== 'prototype'
      || ticket.workflow_revision !== 'prototype@1' || !['backlog', 'trial'].includes(ticket.stage)) {
    throw new Problem('notPrototype');
  }
  if (ticket.source.remote !== null || !Array.isArray(ticket.depends_on) || ticket.depends_on.length) {
    throw new Problem('unverifiedBase');
  }
}

export function openPrototype(project: Project, id: string, home: string): Workspace {
  const record = loadTicket(project, id);
  const { ticket } = record;
  checkPrototype(ticket);
  if (ticket.stage === 'backlog' && (ticket.selected_worker || ticket.source.work_branch || ticket.source.base_oid)) {
    throw new Problem('workspaceMismatch');
  }
  const owner = worker(project, home);
  const registry = join(owner.root, 'worktrees');
  const folders = join(owner.root, 'workspaces');
  privateDirectory(registry);
  privateDirectory(folders);
  const file = join(registry, id + '.json');
  const lock = file + '.lock';
  try {
    mkdirSync(lock);
  } catch {
    throw new Problem('workspaceBusy');
  }
  try {
    const path = join(folders, id);
    const branch = 'prototype/' + id;
    const target = ticket.source.target_branch;
    const repository = commonDir(project.repo);
    let base: string;
    if (exists(file, 'file')) {
      const bound: Binding = JSON.parse(readFileSync(file, 'utf8'));
      if (bound.id !== id || bound.path !== path || bound.worker !== owner.id || bound.repository !== repository
          || bound.branch !== branch || bound.target !== target || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(bound.base)
          || registration(path, repository, branch) !== bound.registration) {
        throw new Problem('workspaceMismatch');
      }
      base = bound.base;
    } else {
      if (ticket.stage !== 'backlog') throw new Problem('workspaceMismatch');
      base = localBranch(project.repo, target);
      if (lstatSync(path, { throwIfNoEntry: false }) || git(project.repo, ['show-ref', '--verify', 'refs/heads/' + branch])) {
        throw new Problem('workspaceMismatch');
      }
      if (git(project.repo, ['worktree', 'add', '-b', branch, path, base]) === null
          || git(path, ['rev-parse', 'HEAD']) !== base) throw new Problem('workspaceCreate');
      const bound: Binding = {
        id, path, branch, base, repository, target, worker: owner.id,
        worktreeId: randomUUID(), registration: registration(path, repository, branch)
      };
      writeAtomic(file, JSON.stringify(bound, null, 2) + '\n');
    }
    if (ticket.stage === 'backlog') {
      record.update({ stage: 'trial', status: 'manual', selected_worker: owner.id },
        { work_branch: branch, base_oid: base });
    } else if (ticket.selected_worker !== owner.id || ticket.source.work_branch !== branch || ticket.source.base_oid !== base) {
      throw new Problem('workspaceMismatch');
    }
    return { id, path, branch, base };
  } finally {
    rmdirSync(lock);
  }
}
