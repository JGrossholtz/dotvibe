import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { choosePaper } from './prepare.mjs';
import { both, file, paper } from './selection.mjs';
import { changeTicket } from './pins.mjs';

test('a failed command reservation cannot create an orphan checkout or advance a resolved branch', async t => {
  const lab = await choosePaper(t);
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  t.after(() => db.close());
  const before = lab.git('worktree', 'list', '--porcelain');
  const bytes = readFileSync(lab.ticket);
  const view = lab.view();
  db.exec("CREATE TRIGGER reserve BEFORE INSERT ON commands WHEN NEW.id = 'prepare' BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  await lab.request({ action: 'prepare' }, view.revision, 'prepare', 409);
  assert.deepEqual(readFileSync(lab.ticket), bytes);
  assert.equal(lab.git('worktree', 'list', '--porcelain'), before);
  db.exec('DROP TRIGGER reserve');
  const result = await lab.request({ action: 'prepare' }, view.revision, 'prepare');
  assert.equal(lab.view().preparation.candidate, result.candidate);

  const changed = lab.move();
  lab.prepare();
  const conflict = lab.view().preparation;
  writeFileSync(join(conflict.path, file), paper);
  lab.git('-C', conflict.path, 'add', file);
  const review = lab.view();
  db.exec("CREATE TRIGGER reserve BEFORE INSERT ON commands WHEN NEW.id = 'resolve' BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  await lab.request({ action: 'resolve' }, review.revision, 'resolve', 409);
  assert.equal(lab.git('rev-parse', conflict.branch), changed);
  assert.equal(lab.view().preparation.state, 'resolved');
  db.exec('DROP TRIGGER reserve');
  assert.ok((await lab.request({ action: 'resolve' }, review.revision, 'resolve')).candidate);
});

test('reject an already applied selection before allocating a branch or folder', async t => {
  const lab = await choosePaper(t);
  lab.move(paper);
  const before = lab.git('worktree', 'list', '--porcelain');
  const branches = lab.git('branch', '--list');
  assert.equal(lab.prepare(undefined, 1).code, 'selectionEmpty');
  assert.equal(lab.git('worktree', 'list', '--porcelain'), before);
  assert.equal(lab.git('branch', '--list'), branches);
  assert.equal(lab.view().selection.id, lab.choice.id);
});

test('an interrupted receipt leaves the visible candidate intact after restart', async t => {
  const lab = await choosePaper(t);
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  const selected = lab.view();
  db.exec("CREATE TRIGGER lost_ack BEFORE UPDATE OF result ON commands WHEN NEW.id = 'lost' BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  await lab.request({ action: 'prepare' }, selected.revision, 'lost', 409);
  db.exec('DROP TRIGGER lost_ack');
  db.close();
  const before = lab.git('worktree', 'list', '--porcelain');
  await lab.restart();
  assert.equal((await lab.request({ action: 'prepare' }, selected.revision, 'lost', 409)).code, 'uncertainCommand');
  const current = lab.view();
  assert.equal(current.preparation.state, 'prepared');
  assert.equal(lab.prepare(current).candidate, current.preparation.candidate);
  assert.equal(lab.git('worktree', 'list', '--porcelain'), before);
});

for (const conflict of [false, true]) {
  test('portable edits cannot substitute a ' + (conflict ? 'resolved' : 'clean') + ' candidate', async t => {
    const lab = await choosePaper(t);
    if (conflict) lab.move();
    lab.prepare();
    const p = lab.view().preparation;
    const git = (...args) => lab.git('-C', p.path, ...args);
    if (conflict) {
      writeFileSync(join(p.path, file), paper);
      git('add', file);
      lab.resume();
    }
    const original = lab.view();
    const [record] = lab.cli('show').prototype_preparations;
    if (!conflict) {
      writeFileSync(join(p.path, file), both);
      git('add', file);
      record.patch_digest = original.selection.source_digest;
    }
    git('commit', '--amend', '-qm', 'Unrelated edit');
    record.candidate = git('rev-parse', 'HEAD');
    assert.notEqual(record.candidate, original.preparation.candidate);
    changeTicket(lab, { prototype_preparations: [record] });
    await lab.restart();
    assert.equal(lab.view(1).code, 'workspaceMismatch');
    assert.equal(lab.cli('run', [], 1).code, 'workspaceMismatch');
    assert.equal(git('rev-parse', 'HEAD'), record.candidate);
    assert.equal(lab.git('rev-parse', 'trial'), p.base);
  });
}
