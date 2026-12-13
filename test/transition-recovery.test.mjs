import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { isolated, transitionLab } from './transition.mjs';

async function interrupted(t) {
  const lab = await transitionLab(t);
  const old = readFileSync(lab.ticket, 'utf8');
  const run = lab.check();
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  db.exec(`CREATE TRIGGER stop_ack BEFORE DELETE ON ticket_updates
    BEGIN SELECT RAISE(ABORT, 'crash during export'); END`);
  const proposal = { result: 'passed', run_id: run.run_id };
  const revision = lab.history().revision;
  await lab.request(proposal, revision, 'delayed-ack', 409);
  const after = lab.read();
  const { fields } = db.prepare('SELECT fields FROM ticket_updates').get();
  const receipt = JSON.parse(db.prepare('SELECT result FROM commands WHERE id = ?').get('delayed-ack').result);
  assert.equal(after.visit_id, JSON.parse(fields).visit_id);
  assert.equal(after.visit_id, receipt.transition.next_visit);
  db.exec('DROP TRIGGER stop_ack');
  db.close();
  return { lab, old, revision, proposal, receipt, after };
}

test('DV-224 · recover a committed transition before offering a second check or displaying the board', isolated, async t => {
  const { lab, old, revision, proposal, receipt, after } = await interrupted(t);
  // Recreate the window after the journal commit and before the ticket rename.
  writeFileSync(lab.ticket, old);
  await lab.restart();
  const board = await lab.connection().request('/v1/board');
  assert.equal(board.status, 200);
  const item = (await board.json()).tickets.find(t => t.id === lab.id);
  assert.equal(item.stage, 'review');
  assert.equal(item.visit_id, after.visit_id);
  assert.deepEqual(await lab.request(proposal, revision, 'delayed-ack'), receipt);
  assert.deepEqual(lab.history().attempts, [receipt]);
  assert.equal(lab.invoke(['ticket', 'run', lab.id], 1).code, 'actionStage');
});

test('DV-224 · preserve a competing ticket edit while a transition export is pending', isolated, async t => {
  const { lab, old } = await interrupted(t);
  const other = old.replace('Check the paper', 'Another edit');
  writeFileSync(lab.ticket, other);
  const response = await lab.connection().request('/v1/tickets/' + lab.id + '/runs');
  assert.equal(response.status, 409);
  assert.equal((await response.json()).code, 'threadConflict');
  assert.equal(readFileSync(lab.ticket, 'utf8'), other);
  writeFileSync(lab.ticket, old);
  assert.equal(lab.history().attempts.length, 1);
  assert.equal(lab.read().stage, 'review');
});

test('DV-224 · a journal rollback leaves no stage update or orphan message', isolated, async t => {
  const lab = await transitionLab(t);
  const before = lab.read();
  const run = lab.check();
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  db.exec(`CREATE TRIGGER stop_intent BEFORE INSERT ON ticket_updates
    BEGIN SELECT RAISE(ABORT, 'disk full'); END`);
  const payload = { result: 'passed', run_id: run.run_id };
  const revision = lab.history().revision;
  await lab.request(payload, revision, 'not-saved', 409);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM messages').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM commands WHERE id = ?').get('not-saved').n, 0);
  assert.deepEqual(lab.read(), before);
  db.exec('DROP TRIGGER stop_intent');
  db.close();
  assert.equal((await lab.request(payload, revision, 'not-saved')).transition.outcome, 'applied');
});
