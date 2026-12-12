import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join, isAbsolute } from 'node:path';
import { tmpdir, devNull } from 'node:os';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { createLab } from './git.mjs';

const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k))),
  GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_ALLOW_PROTOCOL: '' };
const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim();
function temp(t) {
  const p = mkdtempSync(join(tmpdir(), 'dotvibe lab '));
  t.after(() => rmSync(p, { recursive: true, force: true }));
  return p;
}
const file = path => join(path, 'settings.txt');
const content = path => readFileSync(file(path), 'utf8');
const setDelay = (path, ms) => writeFileSync(file(path), 'button_debounce_ms=' + ms + '\n');
function commit(path, ms) {
  setDelay(path, ms);
  git(path, 'commit', '-am', 'Set the debounce interval to ' + ms + ' ms');
  return git(path, 'rev-parse', 'HEAD');
}
const id = 'DV-042';

test('create, isolate, reopen, and integrate a worktree locally without deleting it', t => {
  const root = temp(t);
  const a = createLab(root);
  const { repo } = a;
  const first = a.start(id);
  assert.ok(isAbsolute(repo) && isAbsolute(first.path));
  assert.equal(first.branch, 'prototype/DV-042');
  assert.equal(first.head, first.base);
  assert.match(first.head, /^[a-f0-9]{40,64}$/);
  assert.equal(git(repo, 'config', '--local', 'user.email'), 'demo@dotvibe.invalid');
  assert.equal(git(repo, 'remote'), '');
  assert.equal(git(repo, 'branch', '--show-current'), 'main');
  assert.equal(git(first.path, 'branch', '--show-current'), first.branch);
  assert.equal(git(repo, 'worktree', 'list', '--porcelain').match(/^worktree /gm).length, 2);
  assert.deepEqual(a.start(id), first);
  assert.throws(() => a.integrate(id, first.head), /no committed changes/);
  const oid = commit(first.path, 75);
  assert.equal(content(repo), 'button_debounce_ms=40\n');
  const b = createLab(root);
  const s = b.start(id);
  assert.equal(s.head, oid);
  assert.equal(s.commits, 1);
  assert.equal(s.changed, true);
  assert.equal(s.dirty, false);
  assert.match(s.diff, /\+button_debounce_ms=75/);
  assert.deepEqual(b.integrate(id, oid), { head: oid, path: first.path, branch: first.branch });
  assert.equal(content(repo), 'button_debounce_ms=75\n');
  assert.equal(git(repo, 'rev-parse', 'main'), oid);
  assert.equal(b.status(id).changed, false);
  assert.equal(git(first.path, 'rev-parse', first.branch), oid);
});

test('reject untracked files, staged changes, and uncommitted changes on main', t => {
  const l = createLab(temp(t));
  const { path, base } = l.start(id);
  const head = commit(path, 45);
  const extra = join(path, 'notes.txt');
  writeFileSync(extra, 'keep this file');
  assert.equal(l.status(id).dirty, true);
  assert.match(l.status(id).diff, /\?\? notes\.txt/);
  assert.throws(() => l.integrate(id, head), /worktree/);
  git(path, 'add', '--', 'notes.txt');
  assert.throws(() => l.integrate(id, head), /worktree/);
  git(path, 'commit', '-m', 'Add the log');
  setDelay(l.repo, 33);
  assert.throws(() => l.integrate(id, l.status(id).head), /main repository/);
  assert.equal(content(l.repo), 'button_debounce_ms=33\n');
  assert.equal(git(l.repo, 'rev-parse', 'main'), base);
});

test('a new commit invalidates the previous review', t => {
  const l = createLab(temp(t));
  const { path, base } = l.start(id);
  const reviewed = commit(path, 45);
  const latest = commit(path, 77);
  assert.throws(() => l.integrate(id, reviewed), /revision/);
  assert.throws(() => l.integrate(id, latest.slice(0, 7)), /revision/);
  assert.equal(git(l.repo, 'rev-parse', 'main'), base);
  assert.equal(l.status(id).head, latest);
});

test('never merge two concurrent prototypes from the same base implicitly', t => {
  const root = temp(t);
  const a = createLab(root), b = createLab(root);
  const f = a.start(id), s = b.start('DV-043');
  assert.equal(f.base, s.base);
  assert.notEqual(f.path, s.path);
  const left = commit(f.path, 65), right = commit(s.path, 15);
  a.integrate(id, left);
  assert.throws(() => b.integrate('DV-043', right), /fast-forward/);
  assert.equal(git(a.repo, 'rev-parse', 'main'), left);
  assert.equal(b.status('DV-043').head, right);
  assert.equal(content(s.path), 'button_debounce_ms=15\n');
  assert.equal(a.start('DV-044').base, left);
});

test('persist abandoned prototypes and preserve changes on explicit reopen', t => {
  const root = temp(t);
  const l = createLab(root);
  const { path } = l.start(id);
  const head = commit(path, 80);
  setDelay(path, 83);
  const before = l.status(id);
  assert.deepEqual(l.abandon(id), before);
  const restarted = createLab(root);
  assert.deepEqual(restarted.abandon(id), before);
  assert.throws(() => restarted.integrate(id, head), /closed/);
  assert.deepEqual(restarted.start(id), before);
  assert.equal(content(path), 'button_debounce_ms=83\n');
  assert.equal(restarted.integrate(id, commit(path, 83)).path, path);
});

test('reject invalid ticket IDs and leave unrelated repositories untouched', t => {
  const root = temp(t), other = join(root, 'repo');
  mkdirSync(other);
  git(other, 'init', '--quiet', '--template=', '--initial-branch=main', '.');
  const config = join(other, '.git', 'config');
  const before = readFileSync(config);
  assert.throws(() => createLab(root), /Unrecognized/);
  assert.deepEqual(readFileSync(config), before);
  assert.equal(existsSync(file(other)), false);
  const l = createLab(temp(t));
  for (const bad of [false, undefined, '../DV-001', 'DV-001/foo', 'DV-001;echo', 'DV-001\n', '--help'])
    assert.throws(() => l.start(bad), /Invalid ticket ID/);
  assert.throws(() => l.status(id), /Unknown prototype/);
  const { path } = l.start(id);
  git(path, 'switch', '-q', '-c', 'other');
  assert.throws(() => l.start(id), /branch/);
});

test('truncate the preview when a large file changes', t => {
  const l = createLab(temp(t));
  const { path } = l.start(id);
  writeFileSync(file(path), 'configuration line\n'.repeat(16000));
  const s = l.status(id);
  assert.equal(s.dirty, true);
  assert.equal(s.changed, false);
  assert.ok(s.diff.length < 24100);
  assert.match(s.diff, /truncated/);
});
