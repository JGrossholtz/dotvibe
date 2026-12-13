import type { DatabaseSync } from 'node:sqlite';
import { digest } from './board.js';
import { Problem } from './errors.js';
import { git } from './git.js';
import type { Message } from './thread.js';
import { loadTicket, type Project, type Ticket } from './tickets.js';

export type Integration = {
  operation: string; decision: string; decision_digest: string; target: string;
  base: string; candidate: string; patch_digest: string; test_run: string;
};

export type TransitionRecord = {
  key: string; fingerprint: string; revision: string; message: Message; fields?: Record<string, unknown>;
};

function direct(repo: string, ref: string, oid: string) {
  return git(repo, ['for-each-ref', '--format=%(refname)%00%(symref)%00%(objectname)', ref]) === ref + '\0\0' + oid;
}

// This gate owns one local, unoccupied destination. A linked PR needs host-side authorization.
export function targetBlocker(repo: string, ticket: Ticket, base: string) {
  const { remote, target_branch: target, work_branch, pull_request } = ticket.source;
  if (remote !== null || pull_request !== null || ticket.source.github_repository) return 'remoteGate';
  const ref = 'refs/heads/' + target;
  if (target === work_branch || git(repo, ['check-ref-format', ref]) !== ''
      || !direct(repo, ref, base)) {
    return 'targetChanged';
  }
  const config = git(repo, ['config', '--name-only', '--list'], {});
  if (config === null || ['remote', 'merge', 'pushremote'].some(key =>
    config.split('\n').includes('branch.' + target + '.' + key))) return 'remoteGate';
  const trees = git(repo, ['worktree', 'list', '--porcelain', '-z']);
  if (!trees || !trees.endsWith('\0') || trees.split('\0').includes('branch ' + ref)) return 'targetOccupied';
  return null;
}

function confirmed(repo: string, receipt: Integration) {
  const ref = 'refs/heads/' + receipt.target;
  const entry = git(repo, ['reflog', 'show', '--no-show-signature', '-1', '--format=%H%x00%gs', ref], {});
  return entry === receipt.candidate + '\0dotvibe integration ' + receipt.operation + '\n' && direct(repo, ref, receipt.candidate);
}

// The durable intent contains the original actor, command receipt and intended ticket fields.
// Recovery can finish recording a verified effect. It never writes a Git ref.
export function completedIntegration(db: DatabaseSync, project: Project, scope: string) {
  const row = db.prepare('SELECT intent FROM integration_intents WHERE scope = ?').get(scope);
  if (!row) return;
  const record = JSON.parse(String(row.intent)) as TransitionRecord;
  const receipt = record.message.transition?.integration;
  if (receipt && confirmed(project.repo, receipt)) return record;
}

export function fastForward(db: DatabaseSync, project: Project, scope: string, record: TransitionRecord, receipt: Integration) {
  const { repo } = project;
  const { base, candidate, target, operation } = receipt;
  const { ticket, raw } = loadTicket(project, record.message.ticket);
  const source = 'refs/heads/' + ticket.source.work_branch;
  if (digest(raw) !== record.revision || !ticket.source.work_branch || target !== ticket.source.target_branch
      || base !== ticket.source.base_oid || !direct(repo, source, candidate)
      || git(repo, ['merge-base', '--is-ancestor', base, candidate]) !== ''
      || targetBlocker(repo, ticket, base)) throw new Problem('reviewChanged');
  db.prepare('INSERT INTO integration_intents(scope, ticket, intent) VALUES (?, ?, ?)')
    .run(scope, ticket.id, JSON.stringify(record));
  // Git atomically verifies both old object IDs before advancing the unoccupied destination.
  const input = 'verify ' + source + '\0' + candidate + '\0update refs/heads/' + target + '\0' + candidate + '\0' + base + '\0';
  git(repo, ['update-ref', '--stdin', '-z', '--no-deref', '--create-reflog', '-m', 'dotvibe integration ' + operation], { input });
  if (!confirmed(repo, receipt)) throw new Problem('uncertainCommand');
}
