import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { digest } from './board.js';
import { changes } from './checkpoint.js';
import { Problem } from './errors.js';
import { commonDir, destination, git, localBranch, transport } from './git.js';
import { readPins } from './requirements.js';
import type { Selection } from './selection.js';
import { patchSet } from './selection-patch.js';
import { exists, type Project, type Ticket, writeAtomic } from './tickets.js';
import { registration, type Workspace } from './worktrees.js';

export type Preparation = {
  id: string; selection: string; base: string; branch: string; actor: string; at: string;
  conflicts: string[]; candidate: string | null; patch_digest?: string; resolved_by?: string;
};
type Selected = Selection & { patch: string };
const failed = () => new Problem('preparationFailed');
const oid = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;

export function targetHead(project: Project, ticket: Ticket) {
  const { remote, target_branch: target } = ticket.source;
  if (target === ticket.source.work_branch
      || git(project.repo, ['check-ref-format', 'refs/heads/' + target]) !== '') throw new Problem('unverifiedTarget');
  if (remote === null) return localBranch(project.repo, target);
  if (destination(project.repo, remote).fingerprint !== ticket.source.remote_fingerprint) throw new Problem('unverifiedTarget');
  const latest = ticket.prototype_preparations?.at(-1)?.base ?? ticket.source.base_oid;
  if (!latest || !oid.test(latest)) throw new Problem('unverifiedTarget');
  return latest;
}

// Keep passive reads offline. An explicit prepare or resume checks the same endpoint twice,
// fetching the branch's objects without changing the user's tracking refs or FETCH_HEAD.
export async function refreshTarget(project: Project, ticket: Ticket, offline: boolean) {
  const { remote, target_branch: target } = ticket.source;
  if (remote === null) return targetHead(project, ticket);
  if (offline) throw new Problem('unverifiedTarget');
  const repo = project.repo;
  targetHead(project, ticket);
  const url = destination(repo, remote).fetch;
  const ref = 'refs/heads/' + target;
  const read = () => transport(repo, ['ls-remote', '--exit-code', '--refs', '--', url, ref], true);
  const first = await read();
  const base = first.split('\t')[0]!;
  if (!oid.test(base) || first !== base + '\t' + ref + '\n') throw new Problem('unverifiedTarget');
  if (git(repo, ['cat-file', '-t', base]) !== 'commit') {
    await transport(repo, ['fetch', '--quiet', '--no-tags', '--no-prune', '--no-recurse-submodules', '--refmap=',
      '--no-write-fetch-head', '--no-auto-maintenance', '--', url, ref], true);
  }
  if (await read() !== first || destination(repo, remote).fetch !== url
      || git(repo, ['cat-file', '-t', base]) !== 'commit') throw new Problem('unverifiedTarget');
  return base;
}

// Rebuild a partial patch on its original base first. The trial's full blob ID may include omitted hunks.
function selectedDelta(repo: string, home: string, choice: Selected, target: string) {
  const dir = mkdtempSync(join(home, 'selection-'));
  const index = join(dir, 'index');
  try {
    if (git(repo, ['read-tree', choice.base], { index }) === null) throw failed();
    const parts = choice.commits?.map(c => patchSet(repo, c + '^', c).patch) ?? [choice.patch];
    if (parts.join('') !== choice.patch) throw new Problem('selectionChanged');
    for (const input of parts) {
      const mode = choice.commits ? ['--3way'] : [];
      if (git(repo, ['apply', '--cached', '--whitespace=nowarn', ...mode, '-'], { index, input }) === null) {
        throw new Problem('selectionDependent');
      }
    }
    const tree = git(repo, ['write-tree'], { index })?.trim();
    if (!tree || !oid.test(tree)) throw failed();
    const delta = patchSet(repo, choice.base, tree);
    if (!delta.patch) throw new Problem('selectionDependent');
    // A replay on the selected target can already be empty or impossible to stage.
    if (git(repo, ['read-tree', target], { index }) === null) throw failed();
    const applied = git(repo, ['apply', '--cached', '--3way', '--whitespace=nowarn', '-'], { index, input: delta.patch });
    if (applied === null) {
      if (!git(repo, ['ls-files', '--unmerged', '-z'], { index })) throw failed();
    } else if (git(repo, ['diff', '--cached', '--quiet', target, '--'], { index }) === '') {
      throw new Problem('selectionEmpty');
    }
    return delta;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function locations(home: string, ticket: Ticket, id: string) {
  if (!/^prep-[0-9a-f-]{36}$/.test(id)) throw new Problem('workspaceMismatch');
  const name = ticket.id + '--' + id;
  return { path: join(home, 'workspaces', name), file: join(home, 'worktrees', name + '.json'),
    branch: 'integrate/' + ticket.id + '/' + id };
}

function indexState(path: string, conflicts: string[]) {
  const listing = git(path, ['ls-files', '--stage', '-z'], {});
  if (!listing?.endsWith('\0')) throw failed();
  return digest(listing.split('\0').filter(line => !conflicts.includes(line.slice(line.indexOf('\t') + 1))).join('\0'));
}

function unresolved(path: string) {
  const names = git(path, ['diff', '--name-only', '--diff-filter=U', '-z'], {});
  if (names === null || (names && !names.endsWith('\0'))) throw failed();
  return names.split('\0').filter(Boolean);
}

function bind(project: Project, ticket: Ticket, path: string, p: Preparation) {
  return {
    registration: registration(path, commonDir(project.repo), p.branch),
    source: digest(JSON.stringify([ticket.source, ticket.prototype_selections?.at(-1)])),
    worker: ticket.selected_worker, branch: p.branch, base: p.base, conflicts: p.conflicts
  };
}

// Remember the exact Git-generated conflict regions. A whole-file "theirs" replacement
// must not smuggle a second, unselected change into another part of the same file.
function conflictRegions(path: string, file: string) {
  const blob = git(path, ['hash-object', '-w', '--', file]);
  if (!blob || !oid.test(blob)) throw failed();
  const text = git(path, ['cat-file', 'blob', blob], {});
  if (!text || /[\u0000\ufffd]/.test(text)) throw failed();
  const regions: [number, number][] = [];
  let start = 0;
  for (const [i, line] of text.split('\n').entries()) {
    if (/^<{7} /.test(line)) {
      if (start) throw failed();
      start = i + 1;
    } else if (/^>{7} /.test(line)) {
      if (!start) throw failed();
      regions.push([start, i + 1]);
      start = 0;
    }
  }
  if (start || !regions.length) throw failed();
  return { file, blob, regions };
}

function confined(path: string, { file, blob, regions }: ReturnType<typeof conflictRegions>) {
  const staged = git(path, ['rev-parse', '--verify', ':0:' + file]);
  if (!staged || !oid.test(staged)) return false;
  const diff = git(path, ['diff', '--unified=0', '--no-color', '--no-ext-diff', '--no-textconv',
    '--inter-hunk-context=0', blob, staged, '--'], {});
  if (!diff) return false;
  const edits = [...diff.matchAll(/^@@ -(\d+)(?:,(\d+))? \+/gm)];
  return edits.length > 0 && edits.every(([, line, count]) => {
    const first = Number(line);
    const length = Number(count ?? 1);
    return regions.some(([start, end]) => first >= start && (length ? first + length - 1 <= end : first < end));
  });
}

function resolution(path: string, p: Preparation, protectedIndex: string, areas: ReturnType<typeof conflictRegions>[]) {
  const status = git(path, ['status', '--porcelain', '-z', '--ignored', '--no-renames', '--untracked-files=all'], {});
  if (status === null || status.split('\0').some(row => row && row[1] !== ' ')
      || indexState(path, p.conflicts) !== protectedIndex || !areas.every(area => confined(path, area))) return null;
  const { patch } = patchSet(path, p.base, '--cached');
  return !patch || /^\+(?:<{7}|\|{7}|={7}|>{7})(?:\s|$)/m.test(patch) ? null : patch;
}

export function preparationView(project: Project, home: string, ticket: Ticket, selection: string, target: string) {
  const p = ticket.prototype_preparations?.at(-1);
  if (!p || p.selection !== selection) return null;
  const { path, branch, file } = locations(home, ticket, p.id);
  if (branch !== p.branch || !oid.test(p.base) || !exists(file, 'file')) throw new Problem('workspaceMismatch');
  const { protectedIndex, areas, ...binding } = JSON.parse(readFileSync(file, 'utf8'));
  if (!isDeepStrictEqual(binding, bind(project, ticket, path, p))) throw new Problem('workspaceMismatch');
  const current = localBranch(path, branch);
  const workspace = { id: ticket.id, path, branch, base: p.base };
  const shared = { ...p, path, current };
  if (target !== p.base) return { ...shared, state: 'stale', patch: null };
  if (current !== (p.candidate ?? p.base)) return { ...shared, state: 'changed', patch: null };
  if (p.candidate) {
    const patch = patchSet(path, p.base, current).patch;
    if (digest(patch) !== p.patch_digest || changes(workspace, current).workspace_state !== 'clean') {
      return { ...shared, state: 'changed', patch: null };
    }
    return { ...shared, state: 'prepared', patch };
  }
  const conflicts = unresolved(path);
  if (conflicts.length) return { ...shared, state: 'conflict', conflicts, patch: null };
  const patch = resolution(path, p, protectedIndex, areas);
  return { ...shared, state: patch ? 'resolved' : 'blocked', patch };
}

function snapshot(workspace: Workspace, p: Preparation, choice: Selected, patch: string) {
  const { path, branch, base, id } = workspace;
  const tree = git(path, ['write-tree']);
  if (!tree || patchSet(path, base, tree).patch !== patch || git(path, ['symbolic-ref', '-q', 'HEAD']) !== 'refs/heads/' + branch) {
    throw new Problem('selectionChanged');
  }
  const input = [
    'feat(prototype): prepare selected changes for ' + id, '',
    'The trial contains experimental work that needs separate review.', '',
    'Apply the selected changes to a clean branch and retain the original experiment.', '',
    'Check this revision before integration.', '',
    'Ticket: ' + id, ...Object.keys(choice.spec_revisions).map(spec => 'Spec: ' + spec),
    ...choice.requirements.map(rule => 'Requirement: ' + rule),
    'Prototype-Selection: ' + choice.id, ...(choice.commits ?? [choice.head]).map(c => 'Prototype-Commit: ' + c), ''
  ].join('\n');
  const candidate = git(path, ['-c', 'user.name=dotvibe', '-c', 'user.email=dotvibe@local.invalid',
    'commit-tree', tree, '--no-gpg-sign', '-p', base, '-F', '-'], { input })?.trim();
  if (!candidate || !oid.test(candidate) || git(path, ['update-ref', '--no-deref', 'refs/heads/' + branch, candidate, base]) !== ''
      || changes(workspace, candidate).workspace_state !== 'clean') throw failed();
  return { ...p, candidate, patch_digest: digest(patch) };
}

export function prepare(project: Project, home: string, ticket: Ticket, choice: Selected, target: string,
  previous: ReturnType<typeof preparationView>, actor: string, resume: boolean, reserve: () => void) {
  const pins = readPins(project.knowledge, ticket);
  if (!/^[a-f0-9]{64}$/.test(choice.id) || !isDeepStrictEqual(choice.spec_revisions, ticket.spec_revisions ?? {})
      || !isDeepStrictEqual(choice.requirements, pins.references.map(r => r.id))) throw new Problem('selectionChanged');
  const history = ticket.prototype_preparations ?? [];
  if (ticket.source.remote === null && targetHead(project, ticket) !== target) throw new Problem('targetChanged');
  if (resume) {
    if (previous?.base !== target) throw new Problem('targetChanged');
    if (previous.state !== 'resolved' || !previous.patch) throw new Problem('resolutionPending');
    const p = history.at(-1)!;
    const workspace = { id: ticket.id, path: previous.path, branch: p.branch, base: p.base };
    reserve();
    const next = snapshot(workspace, { ...p, resolved_by: actor }, choice, previous.patch);
    return [...history.slice(0, -1), next];
  }
  if (previous?.base === target) return history;
  const { patch, hunks } = selectedDelta(project.repo, home, choice, target);
  reserve();
  const id = 'prep-' + randomUUID();
  const { path, file, branch } = locations(home, ticket, id);
  if (exists(file, 'file') || exists(path, 'directory') || git(project.repo, ['worktree', 'add', '-b', branch, path, target]) === null
      || localBranch(path, branch) !== target) throw new Problem('workspaceCreate');
  const workspace = { id: ticket.id, path, branch, base: target };
  if (changes(workspace, target).workspace_state !== 'clean') throw failed();
  const applied = git(path, ['apply', '--index', '--3way', '--whitespace=nowarn', '-'], { input: patch });
  const conflicts = unresolved(path);
  if ((applied === null) !== !!conflicts.length || conflicts.some(name => !hunks.some(h => h.file === name))) throw failed();
  const p = { id, branch, base: target, selection: choice.id, actor, at: new Date().toISOString(), candidate: null, conflicts };
  const protectedIndex = indexState(path, conflicts);
  const areas = conflicts.map(name => conflictRegions(path, name));
  writeAtomic(file, JSON.stringify({ ...bind(project, ticket, path, p), protectedIndex, areas }) + '\n');
  if (conflicts.length) return [...history, p];
  const clean = resolution(path, p, protectedIndex, areas);
  if (!clean) throw failed();
  return [...history, snapshot(workspace, p, choice, clean)];
}

export function preparedWorkspace(project: Project, home: string, ticket: Ticket,
  target = targetHead(project, ticket), active?: ReturnType<typeof preparationView>) {
  const selection = ticket.prototype_selections?.at(-1)?.id;
  if (ticket.workflow !== 'prototype' || ticket.stage !== 'prepare' || ticket.status !== 'manual' || !selection) {
    throw new Problem('preparationRequired');
  }
  const p = active ?? preparationView(project, home, ticket, selection, target);
  if (p?.state === 'stale') throw new Problem('targetChanged');
  if (p?.state !== 'prepared' || !p.candidate || p.selection !== selection) throw new Problem('preparationRequired');
  return { workspace: { id: ticket.id, path: p.path, base: p.base, branch: p.branch }, worktree: p.id, candidate: p.candidate };
}
