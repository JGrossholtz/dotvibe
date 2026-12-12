import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { fixture } from './helpers.mjs';

const create = ['ticket', 'create', '--type', 'prototype', '--branch', 'trial', '--title', 'Test changes manually'];
const sha = path => createHash('sha256').update(readFileSync(path)).digest('hex');

test('DV-201 · open from trial once and keep tracked and untracked edits across restarts', t => {
  const { root, repo, knowledge, run, git } = fixture(t);
  const home = join(root, 'worker');
  const ticket = run(create);
  const open = ['ticket', 'open', ticket.id, '--home', home];
  writeFileSync(join(repo, 'button.txt'), 'Existing source edits\n');
  const original = sha(join(repo, 'button.txt'));
  const file = join(knowledge, 'tickets', ticket.id, 'ticket.md');
  writeFileSync(file, readFileSync(file, 'utf8') + '\nKeep my description.\n');
  const first = run(open);
  assert.ok(isAbsolute(first.path));
  assert.equal(first.branch, 'prototype/' + ticket.id);
  assert.equal(first.base, git('rev-parse', 'trial'));
  assert.equal(git('-C', first.path, 'rev-parse', 'HEAD'), first.base);
  assert.ok(existsSync(join(first.path, 'startup.txt')));
  const saved = run(['ticket', 'show', ticket.id]);
  assert.equal(saved.source.work_branch, first.branch);
  assert.equal(saved.source.base_oid, first.base);
  assert.equal(saved.stage, 'trial');
  assert.match(saved.selected_worker, /^worker-/);
  const bytes = readFileSync(file, 'utf8');
  assert.ok(!bytes.includes(root) && bytes.endsWith('Keep my description.\n'));
  assert.deepEqual(run(open), first);
  const edits = ['button.txt', 'extra.txt'].map(name => join(first.path, name));
  edits.forEach(path => writeFileSync(path, path.endsWith('extra.txt') ? 'local only' : 'custom'));
  const hashes = edits.map(sha);
  git('branch', '-f', 'trial', 'main');
  assert.deepEqual(run(open), first);
  assert.deepEqual(edits.map(sha), hashes);
  assert.equal(sha(join(repo, 'button.txt')), original);
  assert.equal(git('branch', '--show-current'), 'main');
  assert.equal(git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 2);
  assert.equal(readFileSync(file, 'utf8'), bytes);
});

test('AG-201 · reject a foreign registry entry or a missing folder without recreating it', t => {
  const { root, run, git, knowledge } = fixture(t);
  const home = join(root, 'worker');
  const [a, b] = [1, 2].map(() => run(create));
  const open = id => ['ticket', 'open', id, '--home', home];
  const one = run(open(a.id));
  const two = run(open(b.id));
  const files = [one, two].map(x => join(x.path, 'button.txt'));
  files.forEach((f, i) => writeFileSync(f, 'unsaved-' + i));
  const inventory = () => [
    git('show-ref'), git('worktree', 'list', '--porcelain'), ...files.map(sha),
    ...[a, b].map(x => sha(join(knowledge, 'tickets', x.id, 'ticket.md')))
  ];
  const before = inventory();
  const registry = join(home, 'worktrees', a.id + '.json');
  const actual = JSON.parse(readFileSync(registry, 'utf8'));
  writeFileSync(registry, JSON.stringify({ ...actual, path: two.path }));
  assert.equal(run(open(a.id), 1).code, 'workspaceMismatch');
  assert.deepEqual(inventory(), before);
  writeFileSync(registry, JSON.stringify(actual));
  renameSync(one.path, one.path + '-moved');
  assert.equal(run(open(a.id), 1).code, 'workspaceMismatch');
  assert.equal(existsSync(one.path), false);
  assert.equal(readFileSync(join(one.path + '-moved', 'button.txt'), 'utf8'), 'unsaved-0');
});

test('DV-201 · a deleted base, a preexisting branch or an unverified dependency prevents creation', t => {
  const { root, knowledge, git, run } = fixture(t);
  const ticket = run(create);
  const file = join(knowledge, 'tickets', ticket.id, 'ticket.md');
  const open = ['ticket', 'open', ticket.id, '--home', join(root, 'worker')];
  const original = readFileSync(file, 'utf8');
  writeFileSync(file, original.replace('depends_on: []', 'depends_on: [DV-999]'));
  assert.equal(run(open, 1).code, 'unverifiedBase');
  writeFileSync(file, original);
  git('branch', 'prototype/' + ticket.id, 'main');
  const refs = git('show-ref');
  assert.equal(run(open, 1).code, 'workspaceMismatch');
  assert.equal(git('show-ref'), refs);
  git('branch', '-D', 'trial');
  assert.equal(run(open, 1).code, 'invalidBranch');
  assert.equal(git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
  assert.equal(readFileSync(file, 'utf8'), original);
});

test('DV-201 · reject a replacement checkout even with the original path, branch and commit', t => {
  const { root, git, run } = fixture(t);
  const a = run(create);
  const open = ['ticket', 'open', a.id, '--home', join(root, 'worker')];
  const first = run(open);
  git('worktree', 'remove', first.path);
  git('worktree', 'add', first.path, first.branch);
  assert.equal(git('-C', first.path, 'rev-parse', 'HEAD'), first.base);
  assert.equal(run(open, 1).code, 'workspaceMismatch');
});

test('DV-201 · refuse a worker registry within the repository and a conflicting ticket assignment', t => {
  const { root, repo, knowledge, run } = fixture(t);
  const a = run(create);
  const open = ['ticket', 'open', a.id, '--home', join(root, 'worker')];
  assert.equal(run([...open.slice(0, -1), join(repo, 'private')], 1).code, 'workerHome');
  assert.equal(existsSync(join(repo, 'private')), false);
  run(open);
  const file = join(knowledge, 'tickets', a.id, 'ticket.md');
  const stale = readFileSync(file, 'utf8').replace('stage: trial','stage: backlog')
    .replace(/selected_worker: .+/, 'selected_worker: worker-elsewhere');
  writeFileSync(file, stale);
  assert.equal(run(open, 1).code, 'workspaceMismatch');
  assert.equal(readFileSync(file, 'utf8'), stale);
});
