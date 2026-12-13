import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { first, second, planClient, releaseLab } from './backlog.mjs';
import { discussionLab, linux, waiting } from './discussion.mjs';

const promote = id => ({ action: 'make_immediate', id });
const restore = id => ({ action: 'restore_priority', id });
const ids = plan => [...plan.urgent, ...plan.groups.flatMap(group => group.tickets)].map(t => t.id);

test('AG-232 · promote one blocked task, rank the queue and restore the saved P2 above P1', async t => {
  const lab = releaseLab(t);
  lab.seed();
  lab.edit(lab.late, { assignees: ['local:lee'] });
  const daemon = await lab.start(['--offline']);
  const { get, post } = await planClient(daemon);
  await post(await get(), { action: 'move_ticket', id: lab.late, target_version: first, before: lab.early });
  const before = await get();
  const ticket = lab.invoke(['ticket', 'show', lab.late]);
  const ranks = lab.read('planning/backlog.yaml').ranks;
  const receipt = await post(before, promote(lab.late), 200, 'urgent');
  assert.deepEqual(await post(before, promote(lab.late), 200, 'urgent'), receipt);
  const a = await get();
  assert.deepEqual(ids(a), [lab.late, lab.parent, lab.early]);
  assert.deepEqual(a.urgent[0].depends_on, [lab.early]);
  assert.deepEqual(a.urgent[0].assignees, ['local:lee']);
  assert.equal(a.urgent[0].priority, 'P2');
  assert.equal(a.urgent[0].target_version, first);
  assert.equal(a.urgent[0].rank, 200);
  assert.deepEqual((await post(before, restore(lab.late), 409)).current, a);
  await post(a, promote(lab.early));
  await post(await get(), { action: 'order_immediate', id: lab.early, before: lab.late });
  assert.deepEqual((await get()).immediate, [lab.early, lab.late]);
  assert.deepEqual(lab.read('planning/backlog.yaml').ranks, ranks);
  lab.invoke(['stop']);
  await daemon.closed;
  const again = await lab.start(['--offline']);
  const client = await planClient(again);
  assert.deepEqual(ids(await client.get()), [lab.early, lab.late, lab.parent]);
  for (const id of [lab.late, lab.early]) await client.post(await client.get(), restore(id));
  const result = await client.get();
  assert.deepEqual(ids(result), [lab.parent, lab.late, lab.early]);
  assert.deepEqual(result.immediate, []);
  assert.deepEqual(lab.read('planning/backlog.yaml').ranks, ranks);
  assert.deepEqual(lab.invoke(['ticket', 'show', lab.late]), ticket);
  const restored = result.groups[0].tickets[1];
  assert.deepEqual(restored.priority_history.map(h => h.action), ['make_immediate', 'restore_priority']);
  assert.ok(restored.priority_history.every(h => h.actor === 'agent:cli' && Number.isFinite(Date.parse(h.at))));
  assert.equal(lab.invoke(['ticket', 'open', lab.late], 1).code, 'unverifiedBase');
  lab.invoke(['stop']);
  await again.closed;
});

test('MT-BLG-004 · restoration uses the selected rank in a new target and never duplicates an urgent card', async t => {
  const lab = releaseLab(t);
  lab.seed();
  const daemon = await lab.start(['--offline']);
  const { get, post } = await planClient(daemon);
  await post(await get(), promote(lab.late));
  await post(await get(), promote(lab.late), 409);
  await post(await get(), restore(lab.early), 409);
  await post(await get(), { action: 'order_immediate', id: lab.early, after: lab.late }, 400);
  const move = { action: 'move_ticket', target_version: second, reason: 'Prepare together' };
  await post(await get(), { ...move, id: lab.early });
  await post(await get(), { ...move, id: lab.late, before: lab.early });
  const plan = await get();
  assert.deepEqual(plan.immediate, [lab.late]);
  assert.equal(plan.urgent[0].target_version, second);
  assert.deepEqual(ids(plan), [lab.late, lab.parent, lab.early]);
  await post(plan, restore(lab.late));
  assert.deepEqual((await get()).groups[1].tickets.map(task => [task.id, task.rank]),
    [[lab.late, 100], [lab.early, 200]]);
  lab.invoke(['stop']);
  await daemon.closed;
});

test('DV-232 · abandoning a manual prototype ends urgency even after reopening', async t => {
  const lab = releaseLab(t);
  const { id } = lab.invoke(['ticket', 'create', '--type', 'prototype', '--branch', 'main', '--title', 'Try paper sizes']);
  lab.invoke(['ticket', 'open', id]);
  const daemon = await lab.start(['--offline']);
  const { get, post } = await planClient(daemon);
  await post(await get(), promote(id));
  assert.equal((await get()).urgent[0].stage, 'trial');
  lab.invoke(['ticket', 'abandon', id, '--reason', 'Keep the paper setting']);
  assert.deepEqual(lab.read('planning/backlog.yaml').immediate, []);
  await post(await get(), promote(id), 409);
  lab.invoke(['ticket', 'reopen', id]);
  const plan = await get();
  assert.deepEqual(plan.immediate, []);
  const task = plan.groups.flatMap(group => group.tickets).find(task => task.id === id);
  assert.deepEqual(task.priority_history.map(h => h.action), ['make_immediate', 'closed']);
  lab.invoke(['stop']);
  await daemon.closed;
});

test('REQ-BLG-006 · urgency cannot cancel or relaunch a running discussion', linux, async t => {
  const lab = await discussionLab(t, 'slow');
  const { get, post } = await planClient(lab.connection());
  lab.start(3);
  const question = await lab.question();
  await lab.submit(question, 'Letter');
  await waiting(lab.read, thread => thread.status === 'working');
  const saved = readFileSync(lab.ticket, 'utf8');
  await post(await get(), promote(lab.id));
  assert.equal(readFileSync(lab.ticket, 'utf8'), saved);
  const next = await lab.question(question.pending_question.id);
  assert.equal(next.status, 'waiting_input');
  assert.equal(lab.inputs().length, 2);
  assert.equal((await get()).urgent[0].id, lab.id);
  await lab.disconnect();
});

test('DV-232 · reading a closed import does not invent a priority transition on each refresh', async t => {
  const lab = releaseLab(t);
  lab.seed();
  lab.edit(lab.early, { stage: 'done', status: 'done' });
  const file = 'planning/backlog.yaml';
  lab.save(file, { ...lab.read(file), immediate: [lab.early] });
  const daemon = await lab.start(['--offline']);
  const { get, post } = await planClient(daemon);
  const a = await get();
  assert.deepEqual(a.immediate, []);
  assert.deepEqual(a.groups[0].tickets[1].priority_history, []);
  assert.deepEqual(a, await get());
  assert.deepEqual(lab.read(file).immediate, [lab.early]);
  await post(a, promote(lab.late));
  const next = await get();
  assert.deepEqual(next.groups[0].tickets[1].priority_history.map(event => event.action), ['closed']);
  assert.deepEqual(lab.read(file).immediate, [lab.late]);
  lab.invoke(['stop']);
  await daemon.closed;
});

test('REQ-BLG-003 · reconcile an interrupted close before reopening an urgent trial', async t => {
  const lab = releaseLab(t);
  const { id } = lab.invoke(['ticket', 'create', '--type', 'prototype', '--branch', 'main', '--title', 'Check layout']);
  lab.invoke(['ticket', 'open', id]);
  const daemon = await lab.start(['--offline']);
  const { get, post } = await planClient(daemon);
  await post(await get(), promote(id));
  lab.invoke(['stop']);
  await daemon.closed;
  const file = 'planning/backlog.yaml';
  const queue = lab.read(file);
  lab.invoke(['ticket', 'abandon', id, '--reason', 'Keep the paper setting']);
  // Simulate process death after the ticket write and before the queue rename.
  lab.save(file, queue);
  assert.deepEqual(lab.invoke(['backlog', 'show']).immediate, []);
  lab.invoke(['ticket', 'reopen', id]);
  const plan = lab.invoke(['backlog', 'show']);
  assert.deepEqual(plan.immediate, []);
  const card = plan.groups.flatMap(group => group.tickets).find(ticket => ticket.id === id);
  assert.deepEqual(card.priority_history.map(event => event.action), ['make_immediate', 'closed']);
  assert.equal(card.stage, 'trial');
});
