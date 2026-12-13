import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { choosePaper, moved } from './prepare.mjs';
import { original, file, paper } from './selection.mjs';

export function upstream(lab) {
  const other = join(lab.root, 'other');
  lab.git('clone', '-q', '--branch', 'trial', lab.remote, other);
  const git = (...args) => lab.git('-C', other, ...args);
  return (value = moved) => {
    writeFileSync(join(other, file), value);
    git('add', file);
    git('-c', 'user.name=Other', '-c', 'user.email=other@local.invalid', 'commit', '-qm', 'Revise the remote target');
    git('push', '-q', 'origin', 'trial');
    return git('rev-parse', 'HEAD');
  };
}

test('explicit preparation reads only the selected remote branch and rechecks it on conflict resolution', async t => {
  const lab = await choosePaper(t, { remote: true, online: true });
  const move = upstream(lab);
  const before = lab.git('rev-parse', 'origin/trial');
  const fetchHead = join(lab.repo, '.git', 'FETCH_HEAD');
  const bytes = readFileSync(fetchHead);
  const first = move();
  const remoteRefs = () => lab.git('-C', lab.remote, 'show-ref');
  const expected = remoteRefs();
  const review = lab.view();
  assert.equal(review.remote, 'origin');
  assert.equal(review.target_verified, false);
  assert.equal(review.target, before);
  lab.prepare(review);
  const p = lab.view().preparation;
  assert.equal(p.base, first);
  assert.equal(p.state, 'conflict');
  assert.equal(lab.git('rev-parse', 'origin/trial'), before);
  assert.equal(lab.git('rev-parse', 'trial'), before);
  assert.deepEqual(readFileSync(fetchHead), bytes);
  assert.equal(remoteRefs(), expected);
  writeFileSync(join(p.path, file), paper);
  lab.git('-C', p.path, 'add', file);
  const resolved = lab.view();
  assert.equal(resolved.preparation.state, 'resolved');
  const second = move(original.replace('Letter', 'A2'));
  assert.equal(lab.resume(resolved, 1).code, 'targetChanged');
  assert.equal(lab.git('-C', p.path, 'rev-parse', 'HEAD'), first);
  lab.prepare();
  assert.equal(lab.view().preparation.base, second);
  assert.equal(lab.git('-C', lab.remote, 'rev-parse', 'refs/heads/trial'), second);
  assert.equal(lab.work('rev-parse', 'HEAD'), lab.head);
  assert.equal(readFileSync(join(p.path, file), 'utf8'), paper);
});

test('offline users can review their committed trial but cannot prepare from a cached remote tip', async t => {
  const lab = await choosePaper(t, { remote: true });
  const before = lab.git('worktree', 'list', '--porcelain');
  assert.equal(lab.prepare(undefined, 1).code, 'unverifiedTarget');
  assert.equal(lab.view().selection.id, lab.choice.id);
  assert.equal(lab.git('worktree', 'list', '--porcelain'), before);
});

test('a replaced remote blocks preparation even when the new target has the same object ID', async t => {
  const lab = await choosePaper(t, { remote: true, online: true });
  const before = lab.git('worktree', 'list', '--porcelain');
  const other = join(lab.root, 'other.git');
  const source = lab.view();
  lab.git('clone', '-q', '--bare', lab.remote, other);
  lab.git('remote', 'set-url', 'origin', other);
  assert.equal(lab.prepare(source, 1).code, 'unverifiedTarget');
  assert.equal(lab.git('worktree', 'list', '--porcelain'), before);
});
