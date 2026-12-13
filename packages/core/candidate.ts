import type { DatabaseSync } from 'node:sqlite';
import { latestCheck, type ProjectCheck } from './actions.js';
import { digest } from './board.js';
import { changes } from './checkpoint.js';
import { sensitive } from './codex.js';
import type { fingerprint } from './fingerprint.js';
import { git } from './git.js';
import type { Project, Ticket } from './tickets.js';
import type { Message } from './thread.js';
import type { Attempt } from './transitions.js';
import type { Workflow } from './workflow.js';
import type { Workspace } from './worktrees.js';

export type Applied = Message & { transition: Attempt };

// This gate owns one local, unoccupied destination. A linked PR needs host-side authorization.
export function targetBlocker(repo: string, ticket: Ticket, base: string) {
  const { remote, target_branch: target, work_branch, pull_request } = ticket.source;
  if (remote !== null || pull_request !== null || ticket.source.github_repository) return 'remoteGate';
  const ref = 'refs/heads/' + target;
  if (target === work_branch || git(repo, ['check-ref-format', ref]) !== ''
      || git(repo, ['for-each-ref', '--format=%(refname)%00%(symref)%00%(objectname)', ref]) !== ref + '\0\0' + base) {
    return 'targetChanged';
  }
  const config = git(repo, ['config', '--name-only', '--list'], {});
  if (config === null || config.split('\n').includes('branch.' + target + '.remote')) return 'remoteGate';
  const trees = git(repo, ['worktree', 'list', '--porcelain', '-z']);
  if (!trees || !trees.endsWith('\0') || trees.split('\0').includes('branch ' + ref)) return 'targetOccupied';
  return null;
}

function committed(workspace: Workspace, candidate: string, check: ProjectCheck) {
  return check.inputs.every(({ path }) => {
    const blob = git(workspace.path, ['rev-parse', '--verify', candidate + ':' + path]);
    return !!blob && blob === git(workspace.path, ['hash-object', '--no-filters', '--', path]);
  });
}

function patchFor(workspace: Workspace, candidate: string) {
  const patch = git(workspace.path, ['diff', '--no-color', '--no-ext-diff', '--no-textconv', '--no-renames',
    '--src-prefix=a/', '--dst-prefix=b/', '--full-index', workspace.base, candidate, '--'], { maxBuffer: 1024 * 1024 });
  if (!patch || sensitive(patch) || /[\u0000\u001b\ufffd]|^Binary files /m.test(patch)) return null;
  return patch;
}

export function localCandidate(db: DatabaseSync, project: Project, ticket: Ticket, body: string,
  workspace: Workspace, state: ReturnType<typeof fingerprint>, flow: Workflow, moves: Applied[]) {
  const { base, candidate } = state;
  const target = ticket.source.target_branch;
  const entry = moves.at(-1);
  const check = entry?.transition.check;
  const blockers: string[] = [];
  const targetIssue = targetBlocker(project.repo, ticket, base);
  if (targetIssue) blockers.push(targetIssue);
  const empty = { base, target, candidate, blockers, decision: null };
  const blocked = () => ({ ...empty, state: 'blocked' as const, check: null, files: [], patch: null, patch_digest: null, digest: null });
  if (!entry || !check || entry.transition.from !== 'test' || entry.transition.to !== 'review'
      || entry.transition.next_visit !== ticket.visit_id || entry.transition.result !== 'passed'
      || check.result !== 'PASS' || check.exit_code !== 0 || check.visit_id !== entry.visit_id || check.run_id !== entry.run_id) {
    blockers.push('checkRequired');
    return blocked();
  }
  const result = latestCheck(db, project, ticket.selected_worker!, ticket, body, workspace, state, flow.digest)[0];
  if (!result?.current || result.verdict !== 'PASS' || result.run !== check.run_id
      || check.workspace_digest !== digest(JSON.stringify(state)) || check.source_commit !== candidate
      || check.target_version !== ticket.target_version || check.knowledge_revision !== result.knowledge_revision
      || entry.transition.workflow_digest !== flow.digest) blockers.push('checkStale');
  if (ticket.tests?.some(t => t !== 'project.checks')) blockers.push('additionalTests');
  if (blockers.length) return blocked();
  const { workspace_state, changed_files: files } = changes(workspace, candidate);
  if (workspace_state !== 'clean' || !committed(workspace, candidate, check)) blockers.push('uncommittedInputs');
  if (!files.length || git(workspace.path, ['merge-base', '--is-ancestor', base, candidate]) !== '') blockers.push('targetChanged');
  if (blockers.length) return blocked();
  const patch = patchFor(workspace, candidate);
  if (!patch) {
    blockers.push('patchUnavailable');
    return blocked();
  }
  const patch_digest = digest(patch);
  const binding = digest(JSON.stringify([ticket.id, ticket.source, base, candidate, flow.digest, check, patch_digest]));
  return { ...empty, state: 'review' as const, files, patch, patch_digest, check, digest: binding };
}
