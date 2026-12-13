import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { both, file, original, paper, selectionLab } from './selection.mjs';
import { choosePaper, moved } from './prepare.mjs';
import { linkSpec } from './pins.mjs';

test('a selected hunk lands alone on a clean, reusable branch with links and no target side effects', async t => {
  const lab = await selectionLab(t);
  linkSpec(lab);
  const source = lab.view();
  writeFileSync(join(lab.trial.path, 'scratch'), 'not for review');
  const current = lab.view();
  lab.cli('select', ['--revision', current.revision, '--hunk', source.hunks[0].id]);
  const selected = lab.view();
  const result = await lab.request({ action: 'prepare' }, selected.revision, 'review');
  const view = await lab.request();
  const p = view.preparation;
  assert.equal(p.state, 'prepared');
  assert.equal(p.candidate, result.candidate);
  assert.notEqual(p.path, lab.trial.path);
  assert.notEqual(p.branch, lab.trial.branch);
  const git = (...args) => lab.git('-C', p.path, ...args);
  assert.equal(git('rev-parse', 'HEAD^'), lab.trial.base);
  assert.equal(git('rev-parse', 'HEAD'), p.candidate);
  assert.equal(git('branch', '--show-current'), p.branch);
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(readFileSync(join(p.path, file), 'utf8'), paper);
  assert.match(p.patch, /\+paper=A4/);
  assert.doesNotMatch(p.patch, /blue/);
  const note = git('log', '-1', '--format=%B');
  for (const trailer of ['Ticket: ' + lab.id, 'Spec: SPEC-PRINT-001', 'Requirement: REQ-PAPER-001',
    'Prototype-Commit: ' + lab.head, 'Prototype-Selection: ' + view.selection.id]) assert.ok(note.includes(trailer), trailer);
  assert.equal(readFileSync(join(lab.trial.path, file), 'utf8'), both);
  assert.equal(readFileSync(join(lab.trial.path, 'scratch'), 'utf8'), 'not for review');
  assert.equal(lab.git('rev-parse', 'trial'), lab.trial.base);
  assert.equal(lab.work('rev-parse', 'HEAD'), lab.head);
  const inventory = lab.git('worktree', 'list', '--porcelain');
  await lab.restart();
  assert.deepEqual(await lab.request({ action: 'prepare' }, selected.revision, 'review'), result);
  assert.equal(lab.view().preparation.candidate, p.candidate);
  assert.equal((await lab.request({ action: 'prepare' }, view.revision)).candidate, p.candidate);
  assert.equal(lab.git('worktree', 'list', '--porcelain'), inventory);
  assert.ok(!readFileSync(lab.ticket, 'utf8').includes(lab.root));
});

test('a moved target preserves a conflicted selection until the exact staged resolution is confirmed', async t => {
  const lab = await choosePaper(t);
  lab.prepare();
  const old = lab.view();
  const target = lab.move();
  assert.equal(lab.prepare(old, 1).code, 'selectionChanged');
  assert.equal(lab.view().preparation.state, 'stale');
  lab.prepare();
  const conflict = lab.view();
  const p = conflict.preparation;
  assert.notEqual(p.path, old.preparation.path);
  assert.equal(p.base, target);
  assert.equal(p.candidate, null);
  assert.equal(p.state, 'conflict');
  assert.deepEqual(p.conflicts, [file]);
  assert.deepEqual(conflict.selection, old.selection);
  const content = join(p.path, file);
  assert.match(readFileSync(content, 'utf8'), /<<<<<<<.*\n/);
  assert.equal(lab.resume(conflict, 1).code, 'resolutionPending');
  await lab.restart();
  const resolve = body => {
    writeFileSync(content, body);
    lab.git('-C', p.path, 'add', file);
  };
  resolve(paper.replace('A4', 'A4 proof'));
  const preview = lab.view();
  assert.equal(preview.preparation.state, 'resolved');
  assert.match(preview.preparation.patch, /\+paper=A4 proof/);
  resolve(paper);
  assert.equal(lab.resume(preview, 1).code, 'selectionChanged');
  lab.resume();
  const review = lab.view().preparation;
  assert.equal(review.state, 'prepared');
  assert.equal(lab.git('-C', p.path, 'rev-parse', 'HEAD^'), target);
  assert.equal(lab.git('-C', p.path, 'status', '--porcelain'), '');
  assert.equal(lab.git('show', target + ':' + file), moved.trimEnd());
  assert.equal(lab.git('show', review.candidate + ':' + file), paper.trimEnd());
  assert.equal(lab.git('rev-parse', 'trial'), target);
  assert.equal(lab.git('rev-parse', old.preparation.branch), old.preparation.candidate);
  assert.equal(lab.cli('show').prototype_preparations.length, 2);
});

test('the worker blocks unresolved markers, unrelated staged files and stale resolutions without resetting edits', async t => {
  const lab = await choosePaper(t);
  lab.move();
  lab.prepare();
  const p = lab.view().preparation;
  const git = (...args) => lab.git('-C', p.path, ...args);
  git('add', file);
  assert.equal(lab.resume(undefined, 1).code, 'resolutionPending');
  writeFileSync(join(p.path, file), paper);
  writeFileSync(join(p.path, 'scratch'), 'unrelated');
  git('add', file, 'scratch');
  assert.equal(lab.resume(undefined, 1).code, 'resolutionPending');
  const movedAgain = lab.move(original.replace('Letter', 'A2'));
  assert.equal(lab.resume(undefined, 1).code, 'targetChanged');
  lab.prepare();
  assert.equal(lab.view().preparation.base, movedAgain);
  assert.equal(readFileSync(join(p.path, file), 'utf8'), paper);
  assert.equal(readFileSync(join(p.path, 'scratch'), 'utf8'), 'unrelated');
});

test('selected commits compose in order and a later commit can stand alone', async t => {
  const lab = await selectionLab(t);
  for (const [commits, expected] of [[[lab.head], original.replace('gray', 'blue')], [[lab.head, lab.first], both]]) {
    await lab.request({ action: 'select', commits }, lab.view().revision);
    await lab.request({ action: 'prepare' }, lab.view().revision);
    const result = lab.view().preparation;
    assert.equal(result.state, 'prepared');
    assert.equal(readFileSync(join(result.path, file), 'utf8'), expected);
    const trailers = lab.git('log', '-1', '--format=%B', result.candidate);
    assert.deepEqual([...trailers.matchAll(/^Prototype-Commit: (\w+)$/gm)].map(m => m[1]), [...commits].reverse());
    await lab.request({ action: 'revise' }, lab.view().revision);
  }
});

test('resolving a conflict cannot bring back an omitted hunk from the same file', async t => {
  const lab = await choosePaper(t);
  const target = lab.move();
  lab.prepare();
  const p = lab.view().preparation;
  const path = join(p.path, file);
  const resolve = body => {
    writeFileSync(path, body);
    lab.git('-C', p.path, 'add', file);
  };
  resolve(both);
  assert.equal(lab.view().preparation.state, 'blocked');
  assert.equal(lab.resume(undefined, 1).code, 'resolutionPending');
  assert.equal(lab.git('-C', p.path, 'rev-parse', 'HEAD'), target);
  assert.equal(readFileSync(path, 'utf8'), both);
  resolve(paper.replace('A4', 'A4\nnew conflict resolution'));
  assert.equal(lab.view().preparation.state, 'resolved');
  lab.resume();
  assert.doesNotMatch(lab.view().preparation.patch, /blue/);
});
