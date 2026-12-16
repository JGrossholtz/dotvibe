import { populateModules } from './sandbox.js';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { lstatSync, mkdirSync, readFileSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { Problem } from './errors.js';
import { taskEntry } from './task-entry.js';
import { standardType } from './ticket-types.js';
import { pinnedWorkflow } from './workflow.js';
import { commonDir, destination, git, localBranch, remoteBranch } from './git.js';
import { exists, loadTicket, type Project, type Ticket, validId, writeAtomic } from './tickets.js';
import { privateDirectory, worker } from './worker.js';
import { chooseSpecBranch, namedBranch, validSpecBranch } from './spec-branch.js';

export type Workspace = { trial_path?: string; id: string; path: string; branch: string; base: string };
type Binding = Workspace & {
  handoff?: Ticket['prototype_handoff']; retired?: boolean; remote_fingerprint?: string;
  worker: string; repository: string; target: string; worktreeId: string; registration: string;
};

function checkoutName(ticket: Ticket) {
  const title = Array.from(ticket.title.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '_')).slice(0, 48).join('');
  return (title || 'Ticket') + '_' + ticket.id;
}

// Older checkouts were named only by ID. The registry survives ticket renames.
function validCheckout(root: string, id: string, path: string) {
  if (typeof path !== 'string') return false;
  const name = basename(path);
  return path === join(root, name) && (name === id ||
    (name.endsWith('_' + id) && /^[\p{L}\p{M}\p{N}_-]+$/u.test(name)));
}

export function registeredCheckout(home: string, id: string) {
  if (!validId(id)) throw new Problem('invalidTask');
  const bound = JSON.parse(readFileSync(join(home, 'worktrees', id + '.json'), 'utf8'));
  if (bound.id !== id || !validCheckout(join(home, 'workspaces'), id, bound.path)) throw new Problem('workspaceMismatch');
  return bound.path as string;
}

// A path can be reused after a checkout was deleted. Verify both sides of the Git link.
export function registration(path: string, repository: string, branch: string) {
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

export function preparationLocations(home: string, ticket: Ticket, id: string) {
  if (!/^prep-[0-9a-f-]{36}$/.test(id)) throw new Problem('workspaceMismatch');
  const name = ticket.id + '--' + id;
  return { path: join(home, 'workspaces', name), file: join(home, 'worktrees', name + '.json'),
    branch: 'integrate/' + ticket.id + '/' + id };
}

// Keep the trial registration intact. The portable handoff cannot authorize a different checkout.
export function registerHandoff(project: Project, home: string, ticket: Ticket,
  handoff: NonNullable<Ticket['prototype_handoff']>, base: string) {
  const { path, branch, file } = preparationLocations(home, ticket, handoff.preparation);
  const { remote, target_branch: selected, remote_fingerprint } = ticket.source;
  const target = remote === null ? selected : 'refs/remotes/' + remote + '/' + selected;
  const repository = commonDir(project.repo);
  if (!ticket.selected_worker || localBranch(path, branch) !== handoff.candidate) throw new Problem('workspaceMismatch');
  const bound: Binding = {
    id: ticket.id, worker: ticket.selected_worker, base, path, branch, target, remote_fingerprint, repository,
    registration: registration(path, repository, branch), worktreeId: handoff.preparation, handoff
  };
  writeFileSync(file + '.active', JSON.stringify(bound) + '\n', { flag: 'wx', mode: 0o600, flush: true });
}

function trialFolder(file: string, expected: string, active: Binding) {
  try {
    const trial: Binding = JSON.parse(readFileSync(file, 'utf8'));
    if (trial.id === active.id && trial.worker === active.worker && trial.repository === active.repository
        && trial.branch === active.handoff?.source.work_branch && trial.base === active.handoff.source.base_oid
        && validCheckout(expected, trial.id, trial.path) && trial.registration === registration(trial.path, trial.repository, trial.branch)) return trial.path;
  } catch { /* The active candidate remains available if an old trial was removed. */ }
}

function checkTask(ticket: Ticket, action: Action) {
  const switched = ticket.prototype_origin?.workflow === 'standard-sdd' && ticket.prototype_origin.type === ticket.type
    && standardType(ticket.type) && !!ticket.workflow_snapshot && ticket.stage !== 'backlog';
  const inspect = action === 'inspect' || action === 'history';
  const prototype = ticket.workflow === 'prototype' && (ticket.type === 'prototype' || switched)
    && ticket.workflow_revision === 'prototype@1' && (['backlog', 'trial', 'abandoned'].includes(ticket.stage)
      || (ticket.stage === 'prepare' && (inspect || ['open', 'terminal', 'run'].includes(action))));
  if (inspect && ticket.stage === 'backlog') throw new Problem('workspaceMismatch');
  const standard = (action === 'open' || inspect) && (standardType(ticket.type)
      || (ticket.type === 'prototype' && ticket.prototype_handoff))
    && ticket.workflow === 'standard-sdd' && (ticket.workflow_snapshot !== undefined ||
      (ticket.workflow_revision === 'standard-sdd@4' && ['backlog', 'spec'].includes(ticket.stage)));
  if (ticket.kind !== 'task' || (!standard && !prototype)) throw new Problem('notPrototype');
  if (!Array.isArray(ticket.depends_on) || ticket.depends_on.some(id => typeof id !== 'string' || !validId(id))) {
    throw new Problem('unverifiedBase');
  }
}

// A ticket can leave the backlog without creating a checkout.
export function withTicketLock<T>(home: string, id: string, perform: () => T): T {
  if (!validId(id)) throw new Problem('invalidTask');
  const registry = join(home, 'worktrees');
  privateDirectory(registry);
  const lock = join(registry, id + '.json.lock');
  try { mkdirSync(lock); } catch { throw new Problem('workspaceBusy'); }
  try { return perform(); } finally { rmdirSync(lock); }
}

type Action = 'inspect' | 'history' | 'open' | 'terminal' | 'run' | 'abandon' | 'cleanup' | 'reopen';

export function withWorkspace<T>(project: Project, id: string, home: string, action: Action,
  perform: (workspace: Workspace, record: ReturnType<typeof loadTicket>, retire: () => void, worktreeId: string) => T): T {
  checkTask(loadTicket(project, id).ticket, action);
  if (project.storage === 'external-git') throw new Problem('unverifiedKnowledge');
  const owner = worker(project, home);
  const registry = join(owner.root, 'worktrees');
  const folders = join(owner.root, 'workspaces');
  privateDirectory(registry);
  privateDirectory(folders);
  const original = join(registry, id + '.json');
  return withTicketLock(owner.root, id, () => {
    recoverSpecBranch(project, owner.root, id, owner.id);
    const record = loadTicket(project, id);
    const { ticket } = record;
    checkTask(ticket, action);
    if (ticket.workflow === 'standard-sdd' && ticket.stage === 'abandoned' && action !== 'history') {
      throw new Problem('abandoned');
    }
    if (ticket.workflow_snapshot !== undefined || ticket.workflow_digest !== undefined) {
      const flow = pinnedWorkflow(project, ticket);
      if (ticket.workflow === 'standard-sdd' && !flow.stages.some(s => s.id === ticket.stage
          && (s.mode !== 'terminal' || (['inspect', 'history'].includes(action) && s.id === 'done' && s.resolution === 'completed')
            || (action === 'history' && s.id === 'abandoned' && s.resolution === 'abandoned' && ticket.status === 'abandoned')))) {
        throw new Problem('workflowSnapshot');
      }
    }
    if (action === 'run') throw new Problem('manualOnly');
    if (ticket.stage === 'abandoned') {
      if (action !== 'reopen' && action !== 'cleanup' && action !== 'history') throw new Problem('abandoned');
    } else if (action === 'reopen' || action === 'cleanup') {
      throw new Problem('notAbandoned');
    }
    if (ticket.stage === 'backlog') {
      if (action !== 'open') throw new Problem('notPrototype');
      if (ticket.selected_worker || ticket.source.work_branch || ticket.source.base_oid) {
        throw new Problem('workspaceMismatch');
      }
    }
    const prototype = ticket.workflow === 'prototype';
    const migrated = !prototype && ticket.prototype_handoff
      ? preparationLocations(owner.root, ticket, ticket.prototype_handoff.preparation) : undefined;
    const file = migrated ? migrated.file + '.active' : original;
    const path = migrated?.path ?? (exists(original, 'file') ? registeredCheckout(owner.root, id) : join(folders, checkoutName(ticket)));
    const standard = !migrated && !prototype;
    let branch = migrated?.branch ?? (prototype && ticket.type === 'prototype' ? 'prototype/' : 'dotvibe/') + id;
    const { remote, target_branch: selected } = ticket.source;
    const target = remote === null ? selected : 'refs/remotes/' + remote + '/' + selected;
    if (remote !== null && action === 'open' && ticket.source.remote_fingerprint !== undefined
        && destination(project.repo, remote).fingerprint !== ticket.source.remote_fingerprint) {
      throw new Problem('unverifiedTarget');
    }
    const verified = remote !== null && action === 'open' && !migrated ? remoteBranch(project.repo, remote, selected, true) : null;
    if (migrated && remote !== null && action === 'open') {
      const ref = 'refs/heads/' + selected;
      if (git(project.repo, ['ls-remote', '--exit-code', '--refs', remote, ref]) !== ticket.source.base_oid + '\t' + ref) {
        throw new Problem('unverifiedTarget');
      }
    }
    const repository = commonDir(project.repo);
    let direct = false;
    function verifyEntry(base: string) {
      const entry = taskEntry(project, record, owner, base);
      if (entry.blockers.length) throw new Problem('unverifiedBase');
      if (entry.direct) {
        const workflow = pinnedWorkflow(project, ticket);
        if (!workflow.stages.some(s => s.id === 'design' && ['assisted', 'manual'].includes(s.mode))) throw new Problem('workflowSnapshot');
        direct = true;
      }
    }
    let bound: Binding;
    if (exists(file, 'file')) {
      try {
        bound = JSON.parse(readFileSync(file, 'utf8'));
      } catch {
        throw new Problem('workspaceMismatch');
      }
      if (standard || ticket.prototype_origin) branch = ticket.source.work_branch ?? bound?.branch;
      if (standard && ticket.stage === 'backlog' && !validSpecBranch(branch) && branch !== 'dotvibe/' + id) {
        throw new Problem('workspaceMismatch');
      }
      if (bound?.id !== id || bound.path !== path || bound.worker !== owner.id || bound.repository !== repository
          || !isDeepStrictEqual(bound.handoff, migrated ? ticket.prototype_handoff : undefined)
          || bound.remote_fingerprint !== ticket.source.remote_fingerprint
          || bound.branch !== branch || bound.target !== target || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(bound.base)
          || (ticket.stage !== 'backlog' && (ticket.selected_worker !== owner.id
              || ticket.source.work_branch !== branch || ticket.source.base_oid !== bound.base))) {
        throw new Problem('workspaceMismatch');
      }
      if (verified && bound.base !== verified) throw new Problem('unverifiedTarget');
      verifyEntry(bound.base);
      if (bound.retired) {
        if (action !== 'reopen' || lstatSync(path, { throwIfNoEntry: false })
            || localBranch(project.repo, branch) !== bound.base) throw new Problem('workspaceMismatch');
        if (git(project.repo, ['worktree', 'add', path, branch]) === null
            || git(path, ['rev-parse', 'HEAD']) !== bound.base) throw new Problem('workspaceCreate');
        bound = { ...bound, retired: false, worktreeId: randomUUID(), registration: registration(path, repository, branch) };
        writeAtomic(file, JSON.stringify(bound, null, 2) + '\n');
      } else if (registration(path, repository, branch) !== bound.registration) {
        throw new Problem('workspaceMismatch');
      }
    } else {
      if (migrated || ticket.stage !== 'backlog') throw new Problem('workspaceMismatch');
      if (standard) branch = chooseSpecBranch(project.repo, ticket.title, id);
      const base = verified ?? localBranch(project.repo, selected);
      verifyEntry(base);
      if (lstatSync(path, { throwIfNoEntry: false }) || git(project.repo, ['show-ref', '--verify', 'refs/heads/' + branch])) {
        throw new Problem('workspaceMismatch');
      }
      if (git(project.repo, ['worktree', 'add', '-b', branch, path, base]) === null
          || git(path, ['rev-parse', 'HEAD']) !== base) throw new Problem('workspaceCreate');
      bound = {
        id, path, branch, base, repository, target, worker: owner.id, remote_fingerprint: ticket.source.remote_fingerprint,
        worktreeId: randomUUID(), registration: registration(path, repository, branch)
      };
      writeAtomic(file, JSON.stringify(bound, null, 2) + '\n');
    }
    if (ticket.stage === 'backlog') {
      populateModules(project.repo,path);
      const next = prototype ? { stage: 'trial', status: 'manual' } : {
        stage: direct ? 'design' : 'spec', status: direct ? 'manual' : 'awaiting_review', visit_id: 'visit-' + randomUUID(), context_id: 'ctx-' + randomUUID()
      };
      record.update({ ...next, selected_worker: owner.id }, { work_branch: branch, base_oid: bound.base,
        ...(standard && !direct && validSpecBranch(branch) && { spec_branch: { initial: branch, named: false } }) });
    }
    function retire() {
      const retired = JSON.stringify({ ...bound, retired: true }, null, 2) + '\n';
      writeAtomic(file + '.retired-' + randomUUID(), retired);
      writeAtomic(file, retired);
      if (git(project.repo, ['worktree', 'remove', path]) === null) {
        throw new Problem('cleanupFailed');
      }
    }
    const trial_path = migrated && action === 'open' ? trialFolder(original, folders, bound) : undefined;
    return perform({ id, path, branch, base: bound.base, ...(trial_path && { trial_path }) }, record, retire, bound.worktreeId);
  });
}

type BranchRename = { bound: Binding; head: string; branch: string; before: string; after: string };

function branchFiles(home: string, project: Project, id: string) {
  const binding = join(home, 'worktrees', id + '.json');
  return { binding, intent: binding + '.rename', ticket: join(project.knowledge, 'tickets', id, 'ticket.md') };
}

// Reconcile the Git ref and both records under the existing ticket lock.
function recoverSpecBranch(project: Project, home: string, id: string, workerId: string) {
  const files = branchFiles(home, project, id);
  if (!exists(files.intent, 'file')) return;
  const { bound, branch, head, before, after }: BranchRename = JSON.parse(readFileSync(files.intent, 'utf8'));
  const current: Binding = JSON.parse(readFileSync(files.binding, 'utf8'));
  const renamed = { ...bound, branch };
  const raw = loadTicket(project, id).raw;
  const checkedOut = git(bound.path, ['symbolic-ref', 'HEAD'])?.replace(/^refs\/heads\//, '');
  if (bound.id !== id || !validCheckout(join(home, 'workspaces'), id, bound.path) || bound.worker !== workerId
      || bound.repository !== commonDir(project.repo) || !validSpecBranch(branch) || !validSpecBranch(bound.branch)
      || !(isDeepStrictEqual(current, bound) || isDeepStrictEqual(current, renamed)) ||
      (raw !== before && raw !== after) || (checkedOut !== bound.branch && checkedOut !== branch)
      || registration(bound.path, bound.repository, checkedOut) !== bound.registration ||
      git(bound.path, ['rev-parse', 'HEAD']) !== head) throw new Problem('workspaceMismatch');
  if (checkedOut !== branch && git(bound.path, ['branch', '-m', branch]) === null) {
    // Drop a rejected rename only when both records and the checkout are still at the original state.
    if (raw === before && isDeepStrictEqual(current, bound) &&
        git(bound.path, ['symbolic-ref', 'HEAD']) === 'refs/heads/' + bound.branch &&
        git(bound.path, ['rev-parse', 'HEAD']) === head) unlinkSync(files.intent);
    throw new Problem('workspaceCreate');
  }
  if (!isDeepStrictEqual(current, renamed)) writeAtomic(files.binding, JSON.stringify(renamed, null, 2) + '\n');
  if (raw !== after) writeAtomic(files.ticket, after);
  unlinkSync(files.intent);
}

export function renameSpecBranch(project: Project, home: string, workspace: Workspace,
  record: ReturnType<typeof loadTicket>, worktreeId: string, branch: string, after: string) {
  namedBranch(record.ticket, branch);
  const files = branchFiles(home, project, workspace.id);
  const bound: Binding = JSON.parse(readFileSync(files.binding, 'utf8'));
  const head = git(workspace.path, ['rev-parse', 'HEAD']);
  if (!head || bound.worktreeId !== worktreeId || bound.branch !== workspace.branch ||
      bound.path !== workspace.path || bound.retired || bound.handoff ||
      readFileSync(files.ticket, 'utf8') !== record.raw) throw new Problem('workspaceMismatch');
  const rename: BranchRename = { bound, head, branch, before: record.raw, after };
  writeFileSync(files.intent, JSON.stringify(rename) + '\n', { flag: 'wx', mode: 0o600, flush: true });
  recoverSpecBranch(project, home, workspace.id, bound.worker);
}
