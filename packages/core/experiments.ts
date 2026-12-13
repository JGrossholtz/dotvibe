import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstatSync } from 'node:fs';
import { userInfo } from 'node:os';
import { join } from 'node:path';
import { endPriority } from './priority.js';
import { Problem } from './errors.js';
import { git } from './git.js';
import { readTicket, type Project, type PrototypeDecision } from './tickets.js';
import { withWorkspace, type Workspace } from './worktrees.js';

export function accessWorkspace(project: Project, id: string, home: string, action: 'open' | 'terminal' | 'run' | 'reopen') {
  return withWorkspace(project, id, home, action, (workspace, record) => {
    if (action === 'terminal') {
      const windows = process.platform === 'win32';
      const shell = windows ? process.env.ComSpec ?? 'cmd.exe' : userInfo().shell || '/bin/sh';
      const result = spawnSync(shell, windows ? ['/d'] : [], {
        cwd: workspace.path, stdio: 'inherit',
        env: {
          ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key))),
          DOTVIBE_TICKET_ID: id, DOTVIBE_TICKET_FILE: join(project.knowledge, 'tickets', id, 'ticket.md'),
          DOTVIBE_BASE_OID: workspace.base
        }
      });
      if (result.status !== 0) throw new Problem('terminalFailed');
    } else if (action === 'reopen') {
      // Finish the prior close if it stopped between the ticket and queue writes.
      endPriority(project, record.ticket);
      record.update({ stage: 'trial', status: 'manual', prototype_history: decision(record.ticket.prototype_history, 'reopen') });
    }
    return workspace;
  });
}

function decision(history: PrototypeDecision[] = [], action: PrototypeDecision['action'], reason?: string) {
  if (!Array.isArray(history)) throw new Problem('invalidTicket');
  return [...history, {
    id: 'decision-' + randomUUID(), at: new Date().toISOString(), actor: 'local:' + userInfo().username,
    action, ...(reason ? { reason } : {})
  }];
}

export function abandonPrototype(project: Project, id: string, home: string, reason?: string) {
  return withWorkspace(project, id, home, 'abandon', (_, record) => {
    if (!reason?.trim()) throw new Problem('missingReason');
    record.update({
      stage: 'abandoned', status: 'abandoned',
      prototype_history: decision(record.ticket.prototype_history, 'abandon', reason)
    });
    const ticket = readTicket(project, id);
    endPriority(project, ticket);
    return ticket;
  });
}

function requireClean({ path, base }: Workspace) {
  const admin = git(path, ['rev-parse', '--absolute-git-dir']);
  if (!admin || ['locked', 'index.lock'].some(name => lstatSync(join(admin, name), { throwIfNoEntry: false }))) {
    throw new Problem('workspaceBusy');
  }
  const status = git(path, ['status', '--porcelain=v1', '-z', '--ignored', '--untracked-files=all', '--ignore-submodules=none']);
  // Assume-unchanged and skip-worktree entries can hide edits from status.
  const entries = git(path, ['ls-files', '-v', '-z']);
  if (status !== '' || entries === null || entries.split('\0').some(line => line && !line.startsWith('H '))
      || git(path, ['rev-parse', 'HEAD']) !== base) throw new Problem('unsavedWork');
}

export function cleanPrototype(project: Project, id: string, home: string, confirm = false) {
  return withWorkspace(project, id, home, 'cleanup', (workspace, _, retire) => {
    requireClean(workspace);
    if (confirm) retire();
    return { ...workspace, removed: confirm };
  });
}
