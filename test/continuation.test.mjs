import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { DatabaseSync } from 'node:sqlite';
import { discussionLab, linux, waiting } from './discussion.mjs';
import { message } from './conversation.mjs';

test('DV-227 · review a visit, persist the first question and wait across a restart', linux, async t => {
  const lab = await discussionLab(t);
  const before = lab.git('show-ref');
  const first = lab.discuss();
  assert.equal(first.reason, 'review_required');
  assert.equal(first.discussion.mode, 'fresh');
  assert.equal(first.discussion.authorization, 'visit');
  assert.equal('limit' in first.discussion, false);
  assert.deepEqual(lab.runs(), []);
  assert.equal(lab.invoke(['ticket', 'discuss', lab.id, '--turns', '5', '--authorize', first.revision], 1).code, 'usage');
  assert.equal((await lab.viewer(lab.route, message({ discussion: 'start' }, first.revision, first.revision))).status, 403);
  const note = await lab.note('Select a page size.');
  assert.equal(lab.discuss(first.revision, 1).code, 'reviewChanged');
  const start = lab.discuss();
  assert.deepEqual(start.discussion.sent.map(m => m.id), [note.id]);
  assert.doesNotMatch(JSON.stringify(start), /Select a page size/);
  const run = lab.discuss(start.revision);
  const paused = await lab.question();
  const question = paused.messages.at(-2);
  assert.equal(paused.messages.at(-1).kind, 'handoff');
  assert.equal(paused.messages.at(-1).reply_to, question.id);
  assert.equal(question.author, 'agent:codex');
  assert.equal(question.run_id, run.run_id);
  assert.equal(question.visit_id, paused.visit_id);
  assert.equal(question.context_id, paused.context_id);
  assert.equal(question.text, 'Paper size?');
  assert.equal(paused.pending_question.id, question.id);
  assert.equal(paused.status, 'waiting_input');
  assert.deepEqual(paused.queued, []);
  assert.equal(lab.discuss(start.revision).run_id, run.run_id);
  assert.equal(lab.discuss(undefined, 1).code, 'turnStage');
  assert.equal(lab.inputs()[0].request.title, 'Choose a paper size');
  assert.deepEqual(lab.inputs()[0].changes.map(m => m.id), [note.id]);
  await lab.note('A relevant note.');
  await lab.disconnect();
  await lab.connect();
  assert.equal((await lab.read()).pending_question.id, question.id);
  await delay(100);
  assert.equal(lab.inputs().length, 1);
  assert.equal(lab.runs().length, 1);
  assert.equal(lab.runs()[0].status, 'completed');
  assert.doesNotMatch(JSON.stringify([paused, lab.runs()]), /fixture-private|private-test|native-error/);
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'), { readOnly: true });
  assert.equal(db.prepare('SELECT count(*) n FROM session_claims').get().n, 0);
  assert.equal(db.prepare('SELECT count(*) n FROM action_runs WHERE result IS NULL').get().n, 0);
  assert.equal(db.prepare('SELECT count(*) n FROM native_sessions').get().n, 1);
  db.close();
  assert.equal(lab.git('show-ref'), before);
  await lab.disconnect();
});

test('DV-227 · three exchanges deliver one new answer each and one in-flight note on the next turn', linux, async t => {
  const lab = await discussionLab(t, 'slow');
  const initial = lab.start();
  const first = await lab.question();
  await lab.disconnect();
  await lab.connect();
  assert.equal((await lab.post(lab.answer(first, 'Old', { visit_id: 'stale' }))).status, 409);
  const bodies = [lab.answer(first, 'Letter'), lab.answer(first, 'A4')];
  const attempts = await Promise.all(bodies.map(lab.post));
  assert.deepEqual(attempts.map(r => r.status).sort(), [201, 409]);
  const index = attempts.findIndex(r => r.status === 201);
  const one = await attempts[index].json();
  assert.deepEqual(await (await lab.post(bodies[index])).json(), one);
  await waiting(lab.read, s => s.status === 'working' && lab.inputs().length === 2);
  assert.equal(lab.ask(null, 1).code, 'runReserved');
  const note = await lab.note('Use metric units for margins.');
  const second = await lab.question(first.pending_question.id);
  assert.equal(second.pending_question.text, 'Orientation?');
  assert.equal((await lab.post(lab.answer(first, 'Late'))).status, 409);
  assert.equal((await lab.post(lab.answer(second, 'Late', { reply_to: one.reply_to }))).status, 409);
  assert.deepEqual(await (await lab.post(bodies[index])).json(), one);
  assert.equal(lab.inputs().length, 2);
  const two = await lab.submit(second, 'Portrait');
  const third = await lab.question(second.pending_question.id);
  const three = await lab.submit(third, '20 mm');
  const finished = await waiting(lab.read, s => s.status === 'awaiting_review');
  assert.deepEqual(finished.queued, []);
  assert.equal(finished.pending_question, null);
  const proposal = finished.messages.at(-2);
  assert.equal(finished.messages.at(-1).kind, 'handoff');
  assert.equal(finished.messages.at(-1).checkpoint.next_action, 'review_proposal');
  assert.equal(finished.messages.at(-1).reply_to, proposal.id);
  assert.equal(proposal.kind, 'proposal');
  assert.equal(proposal.reply_to, three.id);
  assert.equal(proposal.author, 'agent:codex');
  assert.equal(lab.invoke(['ticket', 'show', lab.id]).stage, 'spec');
  const inputs = lab.inputs();
  assert.deepEqual(inputs.map(i => i.mode), ['fresh', 'resume', 'resume', 'resume']);
  assert.deepEqual(inputs.map(i => i.changes.map(c => c.id)), [[], [one.id], [note.id, two.id], [three.id]]);
  assert.ok(inputs.slice(1).every(i => !i.request));
  assert.ok(!JSON.stringify(inputs[3]).includes('Portrait'));
  const runs = lab.runs().reverse();
  assert.equal(runs.length, 4);
  assert.equal(runs[0].run_id, initial.run_id);
  for (const [i, input] of inputs.entries()) {
    assert.equal(input.ticket, lab.id);
    assert.equal(input.visit, first.visit_id);
    assert.equal(input.context, first.context_id);
    if (i) {
      assert.equal(input.changes.at(-1).reply_to, [first, second, third][i - 1].pending_question.id);
      assert.equal(input.after_seq, runs[i - 1].discussion.acknowledged_seq);
    }
    const meta = runs[i].discussion;
    assert.equal(meta.through_seq, input.through_seq);
    assert.equal(meta.after_seq, input.after_seq);
    assert.deepEqual(meta.sent.map(m => m.id), input.changes.map(m => m.id));
    assert.ok(!JSON.stringify(meta).includes('metric units'));
    assert.equal(meta.authorization, 'visit');
    assert.equal('remaining' in meta, false);
  }
  const dir = join(lab.knowledge, 'tickets', lab.id, 'messages');
  const portable = readdirSync(dir).map(name => readFileSync(join(dir, name), 'utf8')).join('');
  assert.doesNotMatch(portable, /fixture-private|private-test|native-error/);
  assert.equal(finished.messages.filter(m => m.kind === 'answer').length, 3);
  assert.equal(lab.discuss(undefined, 1).code, 'turnStage');
  await lab.disconnect();
});

test('DV-292 · recover an older queued answer with one explicit review', linux, async t => {
  const lab = await discussionLab(t);
  lab.start();
  const first = await lab.question();
  lab.legacy();
  const saved = await lab.submit(first, 'Letter');
  const queued = await waiting(lab.read, s => s.continuation_error === 'discussionReview');
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  const before = db.prepare('SELECT result FROM action_runs').get().result;
  try { db.prepare("UPDATE continuations SET state='blocked:turnLimit' WHERE answer=?").run(saved.id); }
  finally { db.close(); }
  await lab.disconnect();
  await lab.connect();
  assert.equal((await lab.read()).continuation_error, 'discussionReview');
  assert.equal('remaining' in lab.runs()[0].discussion, false);
  assert.deepEqual(queued.queued, [saved.id]);
  assert.equal(lab.inputs().length, 1);
  assert.equal(lab.invoke(['ticket', 'question', lab.id, '--after', saved.id, '--text', 'Override?'], 1).code,
    'questionUnavailable');
  const next = lab.discuss();
  assert.equal(next.discussion.mode, 'resume');
  lab.discuss(next.revision);
  const second = await lab.question(first.pending_question.id);
  assert.equal(second.pending_question.text, 'Orientation?');
  assert.equal(lab.inputs().length, 2);
  await lab.submit(second, 'Portrait');
  assert.equal((await lab.question(second.pending_question.id)).pending_question.text, 'Margins?');
  assert.equal(lab.inputs().length, 3);
  const audit = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'), { readOnly: true });
  try { assert.equal(audit.prepare('SELECT result FROM action_runs ORDER BY rowid LIMIT 1').get().result, before); }
  finally { audit.close(); }
  await lab.disconnect();
});

for (const mode of ['foreign', 'expired', 'edit', 'private']) {
  test('DV-227 · pause and preserve a reply on ' + mode + ' without sending it to the wrong context', linux, async t => {
    const lab = await discussionLab(t, mode);
    lab.start();
    const first = await lab.question();
    if (mode === 'edit') writeFileSync(join(lab.workspace.path, 'new.txt'), 'unexpected');
    await lab.submit(first, mode === 'private' ? 'sk-synthetic-private-key-example' : 'Letter');
    const blocked = await waiting(lab.read, s => s.continuation_error);
    assert.equal(blocked.continuation_error, mode === 'private' ? 'privateInput' : 'sessionConflict');
    assert.equal(blocked.queued.length, 1);
    assert.equal(lab.inputs().length, 1);
    await lab.disconnect();
    await lab.connect();
    assert.equal((await lab.read()).continuation_error, blocked.continuation_error);
    assert.equal(lab.inputs().length, 1);
    await lab.disconnect();
  });
}

test('DV-227 · ignore unrelated project queues even when the ticket is missing from this checkout', linux, async t => {
  const lab = await discussionLab(t);
  await lab.disconnect();
  const file = join(lab.home, 'runtime/runtime.sqlite');
  const db = new DatabaseSync(file);
  const input = JSON.stringify({ ticket: 'DV-another-project' });
  db.prepare("INSERT INTO messages VALUES ('unrelated', 'sample', 1, ?, 'unused', 1)").run(input);
  db.exec("INSERT INTO continuations VALUES ('unrelated', 'sample', 'q', 'v', 'c', 'ready')");
  await lab.connect();
  await lab.note('New comment');
  assert.equal(db.prepare("SELECT state FROM continuations WHERE scope = 'unrelated'").get().state, 'ready');
  assert.deepEqual(lab.runs(), []);
  db.close();
  await lab.disconnect();
});

test('DV-227 · an import during a wait cannot enter the next provider input', linux, async t => {
  const lab = await discussionLab(t);
  lab.start();
  const first = await lab.question();
  const folder = join(lab.knowledge, 'tickets', lab.id, 'messages');
  const data = ['---', 'id: msg-imported', 'ticket: ' + lab.id, 'kind: message', 'stage: spec', 'author: local:owner',
    'at: "' + new Date().toISOString() + '"', 'visit_id: ' + first.visit_id, 'context_id: ' + first.context_id,
    '---', '', 'A note added by a different checkout.'].join('\n');
  writeFileSync(join(folder, 'msg-imported.md'), data);
  await lab.submit(first, 'Letter');
  const pending = await waiting(lab.read, s => s.continuation_error);
  assert.equal(pending.continuation_error, 'sessionConflict');
  assert.equal(lab.inputs().length, 1);
  assert.equal(pending.queued.length, 1);
  await lab.disconnect();
});

test('DV-227 · a late worktree change invalidates the response and preserves the previous cursor', linux, async t => {
  const lab = await discussionLab(t, 'slow');
  lab.start();
  const first = await lab.question();
  const answer = await lab.submit(first, 'Letter');
  await waiting(lab.read, s => s.status === 'working' && lab.inputs().length === 2);
  writeFileSync(join(lab.workspace.path, 'new.txt'), 'unexpected');
  const pending = await waiting(lab.read, s => s.continuation_error);
  assert.equal(pending.continuation_error, 'sessionConflict');
  assert.deepEqual(pending.queued, [answer.id]);
  assert.equal(pending.pending_question, null);
  const [failed, initial] = lab.runs();
  assert.equal(failed.status, 'failed');
  assert.equal(failed.discussion.acknowledged_seq, undefined);
  assert.equal(initial.discussion.acknowledged_seq, 1);
  await lab.disconnect();
});

test('DV-227 · a visible queued answer is drained once after a restart before dispatch', linux, async t => {
  const lab = await discussionLab(t);
  lab.start();
  const first = await lab.question();
  const file = join(lab.home, 'runtime/runtime.sqlite');
  const db = new DatabaseSync(file);
  // A separate reserved action holds the only worker slot.
  db.exec("INSERT INTO action_runs VALUES ('reserved','other','another','{}',NULL)");
  const receipt = await lab.submit(first, 'Letter');
  const pending = await waiting(lab.read, s => s.queued.includes(receipt.id));
  assert.equal(pending.status, 'queued');
  await lab.disconnect();
  db.exec("DELETE FROM action_runs WHERE revision = 'reserved'");
  db.close();
  await lab.connect();
  const next = await lab.question(first.pending_question.id);
  assert.equal(next.pending_question.text, 'Orientation?');
  assert.equal(lab.inputs().length, 2);
  await lab.disconnect();
  await lab.connect();
  assert.equal((await lab.read()).pending_question.id, next.pending_question.id);
  assert.equal(lab.inputs().length, 2);
  await lab.disconnect();
});

test('DV-227 · save a note across the same reply dispatch without accepting a stale command', linux, async t => {
  const lab = await discussionLab(t, 'slow');
  lab.start();
  const first = await lab.question();
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  db.exec("INSERT INTO action_runs VALUES ('reserved','other','another','{}',NULL)");
  await lab.submit(first, 'Letter');
  const pending = await lab.read();
  assert.equal(pending.status, 'queued');
  assert.match(pending.comment_revision, /^[a-f0-9]{64}$/);
  await lab.disconnect();
  db.exec("DELETE FROM action_runs WHERE revision = 'reserved'");
  db.close();
  await lab.connect();
  const running = await waiting(lab.read, s => s.status === 'working');
  assert.notEqual(running.revision, pending.revision);
  assert.equal(running.comment_revision, pending.comment_revision);
  const post = data => lab.post(message(data, pending.comment_revision));
  assert.equal((await post({ text: 'Metric units' })).status, 201);
  assert.equal((await post({ text: 'Override', kind: 'answer' })).status, 409);
  assert.equal((await post({ text: 'Correct it', corrects: pending.messages.at(-1).id })).status, 409);
  const next = await lab.question(first.pending_question.id);
  assert.equal((await post({ text: 'Stale' })).status, 409);
  assert.equal(next.messages.filter(m => m.text === 'Metric units').length, 1);
  assert.equal(lab.inputs().length, 2);
  await lab.disconnect();
});

test('DV-292 · one review continues for twelve answers, a comment and a worker restart', linux, async t => {
  const lab = await discussionLab(t, 'long-chat');
  const before = lab.git('show-ref');
  const plan = lab.discuss();
  assert.equal(plan.discussion.authorization, 'visit');
  const start = lab.discuss(plan.revision);
  let current = await lab.question();
  const { visit_id, context_id } = current;
  for (let i = 1; i <= 12; i++) {
    assert.equal(current.pending_question.text, 'Question ' + i + '?');
    const changes = [];
    if (i === 10) {
      changes.push((await lab.note('Keep the original layout.')).id);
      await lab.disconnect();
      await lab.connect();
      current = await lab.read();
      assert.equal(lab.discuss(plan.revision).run_id, start.run_id);
      assert.equal(lab.inputs().length, 10);
    }
    const request = lab.answer(current, 'Response ' + i);
    const sent = await lab.post(request);
    assert.equal(sent.status, 201);
    const receipt = await sent.json();
    assert.deepEqual(await (await lab.post(request)).json(), receipt);
    changes.push(receipt.id);
    current = i < 12 ? await lab.question(current.pending_question.id) :
      await waiting(lab.read, s => s.status === 'awaiting_review');
    const inputs = lab.inputs();
    assert.equal(inputs.length, i + 1);
    const latest = inputs.at(-1);
    assert.equal(latest.mode, 'resume');
    assert.equal(latest.visit, visit_id);
    assert.equal(latest.context, context_id);
    assert.deepEqual(latest.changes.map(m => m.id), changes);
    assert.equal(latest.request, undefined);
  }
  assert.equal(current.messages.at(-2).kind, 'proposal');
  assert.equal(current.messages.filter(m => m.kind === 'answer').length, 12);
  const runs = lab.runs();
  assert.equal(runs.length, 13);
  assert.ok(runs.every(r => r.status === 'completed' && r.discussion.authorization === 'visit'));
  assert.doesNotMatch(JSON.stringify(runs), /"(limit|remaining|turns)":/);
  assert.equal(lab.git('show-ref'), before);
  await lab.disconnect();
});
