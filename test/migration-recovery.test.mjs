import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { discussionLab } from './discussion.mjs';
import { connectMigration } from './migration.mjs';
import { changeTicket } from './pins.mjs';
import { isolated, transitionLab } from './transition.mjs';

async function reserve(lab) {
  const view = await connectMigration(lab, lab.connection());
  await view.control.request({ action: 'pause' }, await view.control.check());
  return view;
}

test('DV-205 · a lost migration receipt cannot duplicate a visit, release or transition', async t => {
  const lab = await transitionLab(t, 'spec');
  const view = await reserve(lab);
  const old = readFileSync(lab.ticket);
  const plan = await view.read();
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  db.exec(`CREATE TRIGGER reject_release BEFORE UPDATE OF result ON action_runs
    BEGIN SELECT RAISE(ABORT, 'stop the reservation commit'); END`);
  await view.submit(plan, 409, 'lost-ack');
  assert.equal((await view.control.check()).phase, 'paused');
  assert.equal(lab.history().attempts.length, 0);
  assert.deepEqual(readFileSync(lab.ticket), old);
  assert.equal(db.prepare('SELECT * FROM commands WHERE id = ?').get('lost-ack'), undefined);
  db.exec(`DROP TRIGGER reject_release;
    CREATE TRIGGER reject_ack BEFORE DELETE ON ticket_updates
    BEGIN SELECT RAISE(ABORT, 'lose the file acknowledgement'); END`);
  await view.submit(plan, 409, 'lost-ack');
  const receipt = JSON.parse(db.prepare('SELECT result FROM commands WHERE id = ?').get('lost-ack').result);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM action_runs WHERE result IS NULL').get().n, 0);
  db.exec('DROP TRIGGER reject_ack');
  db.close();
  // Recreate a stop after committing the receipt but before the ticket rename.
  writeFileSync(lab.ticket, old);
  await lab.restart();
  const after = await connectMigration(lab, lab.connection());
  const back = await after.read();
  assert.equal(back.visit_id, receipt.transition.next_visit);
  assert.deepEqual(await after.submit(plan, 200, 'lost-ack'), receipt);
  await after.submit(back);
  assert.deepEqual(lab.history().attempts.map(m => m.transition.result), ['switch', 'restore']);
});

test('DV-205 · close only the original queued answer, keep its text and refuse stale replies', isolated, async t => {
  const lab = await discussionLab(t, 'queue');
  lab.start(2);
  const first = await lab.question();
  const view = await reserve(lab);
  const pending = await view.read();
  assert.equal(pending.pending_question, first.pending_question.id);
  const answer = await lab.submit(first, 'A4');
  assert.equal((await view.submit(pending, 409)).code, 'migrationChanged');
  const reviewed = await view.check();
  assert.deepEqual(reviewed.queued, [answer.id]);
  const receipt = await view.submit(reviewed);
  assert.deepEqual(receipt.transition.migration.queued, [answer.id]);
  assert.deepEqual((await lab.read()).queued, []);
  await lab.disconnect();
  await lab.connect();
  const restore = await connectMigration(lab, lab.connection());
  await restore.submit(await restore.check());
  const fresh = await lab.read();
  assert.equal(fresh.status, 'awaiting_review');
  assert.equal(fresh.messages.find(m => m.id === answer.id).text, 'A4');
  assert.equal((await lab.post(lab.answer(first, 'A5'))).status, 409);
  assert.deepEqual(fresh.queued, []);
  assert.equal(lab.runs().length, 1);
  const start = lab.start(1);
  assert.equal(start.discussion.mode, 'fresh');
  await lab.question(first.pending_question.id);
  assert.equal(lab.inputs().length, 2);
  assert.doesNotMatch(JSON.stringify(lab.inputs().at(-1)), new RegExp(answer.id));
  await lab.disconnect();
});

test('DV-205 · do not accept a replacement origin or carry a forged origin into a trial', async t => {
  const lab = await transitionLab(t, 'spec');
  const view = await reserve(lab);
  await view.submit(await view.read());
  const trial = lab.read();
  const original = trial.prototype_origin;
  changeTicket(lab, { prototype_origin: { ...original, stage: 'merge' } });
  assert.equal((await view.read(409)).code, 'workflowSnapshot');
  changeTicket(lab, { prototype_origin: original });
  await view.submit(await view.read());
  const ready = await reserve(lab);
  changeTicket(lab, { prototype_origin: { ...original, stage: 'merge' } });
  assert.equal((await ready.read(409)).code, 'workflowSnapshot');
  assert.equal(lab.read().workflow_revision, original.workflow_revision);
  assert.equal(lab.history().attempts.length, 2);
});

test('REQ-GRAPH-003 · reserve room for the original Spec visit before changing workflows', async t => {
  const lab = await transitionLab(t, 'spec', flow => { flow.retry_policy.max_attempts_per_stage = 2; });
  const first = await reserve(lab);
  await first.submit(await first.read());
  await first.submit(await first.read());
  const next = await first.read();
  assert.equal(next.blocker, 'transitionLimit');
  assert.equal(next.ready, false);
  assert.equal((await first.control.check()).phase, 'automatic');
  const held = await reserve(lab);
  const after = await held.check();
  assert.equal(after.blocker, 'transitionLimit');
  assert.equal(after.ready, false);
  assert.equal((await held.submit(after, 409)).code, 'migrationUnavailable');
  assert.equal(lab.read().workflow_revision, 'standard-sdd@4');
});

test('DV-205 · a switch cannot strand a trial at the total transition limit', async t => {
  const lab = await transitionLab(t, 'spec', flow => { flow.retry_policy.max_total_transitions = 2; });
  const access = await connectMigration(lab, lab.connection());
  const plan = await access.read();
  assert.equal(plan.blocker, 'transitionLimit');
  assert.equal(plan.ready, false);
  assert.deepEqual((await access.control.check()).history, []);
  assert.equal(lab.read().workflow_revision, 'standard-sdd@4');
});

test('REQ-GRAPH-003 · ordinary exits count earlier workflow switches in the transition budget', async t => {
  const lab = await transitionLab(t, 'spec', flow => { flow.retry_policy.max_total_transitions = 3; });
  const first = await reserve(lab);
  await first.submit(await first.read());
  await first.submit(await first.read());
  // Set up the manual exit after intake, diversion and return have used all three transitions.
  changeTicket(lab, { stage: 'design', status: 'manual' });
  const view = await lab.request();
  const outcome = await lab.request({ result: 'completed', reason: 'Existing manual design.' }, view.revision);
  assert.equal(outcome.transition.code, 'transitionLimit');
  assert.equal(lab.read().stage, 'design');
});
