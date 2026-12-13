import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { planClient, releaseLab } from './backlog.mjs';
import { discussionLab, linux, waiting } from './discussion.mjs';
import { message } from './conversation.mjs';

test('REQ-BLG-006 · granted replies dispatch in shared order after restart even when My tickets hides the first', linux, async t => {
  const lab = await discussionLab(t, 'queue');
  const ids = [lab.id];
  for (const [title, priority] of [['Print margins', 'P2'], ['Preview settings', 'P3']]) {
    const item = lab.invoke(['ticket', 'create', '--type', 'feature', '--title', title, '--priority', priority,
      '--branch', 'main', '--assignee', 'local:camille']);
    ids.push(item.id);
    lab.invoke(['ticket', 'open', item.id]);
  }
  const route = id => '/v1/tickets/' + id + '/messages';
  const conversation = id => async () => (await lab.viewer(route(id))).json();
  const questions = [];
  for (const id of ids) {
    const args = ['ticket', 'discuss', id, '--turns', '2'];
    lab.invoke([...args, '--authorize', lab.invoke(args).revision]);
    questions.push(await waiting(conversation(id), s => s.pending_question));
  }
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  db.exec("INSERT INTO action_runs VALUES ('reserved','other','another','{}',NULL)");
  for (const [index, id] of ids.entries()) {
    const response = await lab.viewer(route(id), lab.answer(questions[index], 'A4'));
    assert.equal(response.status, 201);
  }
  const { get, post } = await planClient(lab.connection());
  await post(await get(), { action: 'move_ticket', id: ids[1], before: ids[0], target_version: null });
  await post(await get(), { action: 'make_immediate', id: ids[2] });
  const board = await (await lab.viewer('/v1/board')).json();
  assert.equal((await lab.viewer('/v1/identity', message({ local: 'local:alex' }, board.identity.revision))).status, 200);
  assert.deepEqual((await (await lab.viewer('/v1/backlog?assignee=me')).json()).immediate, []);
  assert.equal(lab.inputs().length, 3);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM continuations WHERE state = 'ready'").get().n, 3);
  await lab.disconnect();
  db.exec("DELETE FROM action_runs WHERE revision = 'reserved'");
  db.close();
  await lab.connect();
  for (const id of ids) await waiting(conversation(id), state => state.pending_question?.text === 'Orientation?');
  assert.deepEqual(lab.inputs().map(i => i.ticket), [...ids, ids[2], ids[1], ids[0]]);
  await lab.disconnect();
});

test('REQ-BLG-006 · new unranked work follows priority before the team chooses its own order', async t => {
  const lab = releaseLab(t);
  lab.seed();
  lab.save('planning/backlog.yaml', { ...lab.read('planning/backlog.yaml'), ranks: {} });
  const [last, middle, high] = [lab.early, lab.late, lab.parent].sort();
  lab.edit(last, { priority: 'P3' });
  lab.edit(middle, { priority: 'P2' });
  lab.edit(high, { priority: 'P0' });
  const daemon = await lab.start(['--offline']);
  const { get, post } = await planClient(daemon);
  const plan = async () => (await get()).groups[0].tickets.map(task => task.id);
  const board = async () => (await (await daemon.request('/v1/board')).json()).tickets.map(task => task.id);
  assert.deepEqual(await plan(), [high, middle, last]);
  assert.deepEqual(await board(), await plan());
  await post(await get(), { action: 'move_ticket', id: last, target_version: 'VER-A', before: high });
  assert.deepEqual(await plan(), [last, high, middle]);
  assert.deepEqual(await board(), await plan());
  lab.invoke(['stop']);
  await daemon.closed;
});
