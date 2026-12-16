import { workerPaths } from '../paths.js';
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { Problem } from '../errors.js';
import { git } from '../git.js';
import type { Workspace } from '../worktrees.js';
import { requirements, specification } from './documents.js';

export type Change = { path: string; before: string; after: string };
export function inspect(dir: string, args: string[], input?: string, index?: string) {
  const result = git(dir, args, { input, index });
  if (result === null) throw new Problem('labChanged');
  return result;
}

export const fileAt = (repo: string, commit: string, path: string) => inspect(repo, ['show', commit + ':' + path]);
export const headOf = (repo: string) => inspect(repo, ['rev-parse', 'HEAD']).trim();
export function clean(workspace: Workspace, expected: string) {
  if (headOf(workspace.path) !== expected ||
      inspect(workspace.path, ['symbolic-ref', 'HEAD']).trim() !== 'refs/heads/' + workspace.branch ||
      inspect(workspace.path, ['status', '--porcelain', '--untracked-files=all', '--ignored'])) throw new Problem('labChanged');
}

// Hash only explicit, reviewed content. A user's index and working files never become the input to a commit.
export function candidateTree(home: string, workspace: Workspace, parent: string, changes: Change[]) {
  clean(workspace, parent);
  const index = join(workerPaths(home).runtime, 'print-' + randomUUID());
  try {
    inspect(workspace.path, ['read-tree', parent], undefined, index);
    for (const { path, before, after } of changes) {
      if (before === after) continue;
      const source = git(workspace.path, ['show', parent + ':' + path], {});
      if ((source ?? '') !== before) throw new Problem('labChanged');
      const blob = inspect(workspace.path, ['hash-object', '-w', '--stdin'], after).trim();
      inspect(workspace.path, ['update-index', '--add', '--cacheinfo', '100644,' + blob + ',' + path], undefined, index);
    }
    const tree = inspect(workspace.path, ['write-tree'], undefined, index).trim();
    if (tree === inspect(workspace.path, ['rev-parse', parent + '^{tree}']).trim()) throw new Problem('labStage');
    return tree;
  } finally { rmSync(index, { force: true }); }
}

export function prepareCommit(workspace: Workspace, parent: string, tree: string, title: string, detail: string, trailers: string[]) {
  const body = [title, '', detail, '', 'Ticket: ' + workspace.id, 'Spec: ' + specification,
    ...requirements.map(id => 'Requirement: ' + id), ...trailers, ''].join('\n');
  return inspect(workspace.path, ['commit-tree', tree, '-p', parent], body).trim();
}

export function applyCommit(workspace: Workspace, before: string, after: string) {
  if (before !== after && headOf(workspace.path) !== after) {
    clean(workspace, before);
    if (inspect(workspace.path, ['rev-parse', after + '^']).trim() !== before) throw new Problem('labChanged');
    inspect(workspace.path, ['merge', '--ff-only', '--no-edit', after]);
  }
  clean(workspace, after);
}
