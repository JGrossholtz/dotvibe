import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { request } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { discussionLab, linux, waiting } from './discussion.mjs';
import { message } from './conversation.mjs';
import { linkSpec } from './pins.mjs';

function journal(lab) {
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  db.exec('PRAGMA busy_timeout=2000');
  return db;
}

async function loseReceipt(lab, delivery) {
  const daemon = lab.connection();
  const url = new URL(lab.invoke(['view']).url);
  const code = new URLSearchParams(url.hash.slice(1)).get('connect');
  const login = await fetch(daemon.status.url + '/v1/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code })
  });
  const { token } = await login.json();
  const db = journal(lab);
  const key = delivery.headers['Idempotency-Key'];
  const read = db.prepare('SELECT result FROM commands WHERE id = ?');
  let acknowledged = false;
  const req = request(daemon.status.url + '/v1/tickets/' + lab.id + '/messages', {
    method: 'POST', agent: false, headers: { ...delivery.headers, authorization: 'Bearer ' + token }
  }, () => { acknowledged = true; });
  req.on('socket', socket => socket.pause());
  req.on('error', () => {});
  req.end(delivery.body);
  const receipt = JSON.parse((await waiting(() => read.get(key), row => !!row?.result)).result);
  daemon.child.kill('SIGKILL');
  await daemon.closed;
  req.destroy();
  assert.equal(acknowledged, false);
  assert.equal(db.prepare('DELETE FROM native_sessions').run().changes, 1);
  db.close();
  await lab.connect();
  return receipt;
}

test('AG-213 · recover the committed effect after losing the acknowledgment and the native handle', linux, async t => {
  const lab = await discussionLab(t);
  const { save, pin } = linkSpec(lab);
  const before = lab.git('show-ref');
  const initial = lab.start();
  const first = await lab.question();
  const checkpoint = first.messages.at(-1);
  lab.legacy();
  const delivery = lab.answer(first, 'Letter');
  const receipt = await loseReceipt(lab, delivery);
  const retried = await lab.post(delivery);
  assert.equal(retried.status, 201);
  assert.deepEqual(await retried.json(), receipt);
  const blocked = await waiting(lab.read, s => s.continuation_error === 'discussionReview');
  assert.deepEqual(blocked.queued, [receipt.id]);
  assert.equal(lab.inputs().length, 1);
  assert.equal(lab.runs().length, 1);
  const stale = lab.recover();
  assert.equal(stale.reason, 'review_required');
  assert.equal(stale.discussion.mode, 'fresh');
  assert.equal(stale.discussion.recovery.checkpoint.id, checkpoint.id);
  assert.equal(stale.discussion.recovery.source_run, initial.run_id);
  assert.equal(stale.discussion.answer, receipt.id);
  assert.doesNotMatch(JSON.stringify(stale), /Letter|private-thread|Leave at least/);
  save(3, 25);
  assert.equal(lab.recover(undefined, 1).code, 'missingRequirements');
  pin(3);
  assert.equal(lab.recover(stale.revision, 1).code, 'reviewChanged');
  const review = lab.recover();
  assert.ok(review.discussion.recovery.refreshed.includes('knowledge'));
  assert.equal((await lab.viewer(lab.route, message({ discussion: 'recover' }, review.revision, review.revision))).status, 403);
  const launched = lab.recover(review.revision);
  assert.equal(lab.recover(review.revision).run_id, launched.run_id);
  assert.equal(lab.discuss(review.revision, 1).code, 'requestConflict');
  const next = await lab.question(first.pending_question.id);
  assert.equal(next.context_id, first.context_id);
  assert.equal(next.visit_id, first.visit_id);
  const all = lab.inputs();
  assert.deepEqual(all.map(i => i.mode), ['fresh', 'fresh']);
  assert.match(all[1].requirements[0].text, /25 mm/);
  assert.equal(all[1].request.title, 'Choose a paper size');
  assert.equal(all[1].recovery.question.id, first.pending_question.id);
  assert.equal(all[1].recovery.candidate_revision, lab.workspace.base);
  assert.deepEqual(all[1].changes.map(c => c.id), [receipt.id]);
  assert.equal(all[1].changes[0].text, 'Letter');
  assert.equal(next.messages.filter(m => m.kind === 'answer').length, 1);
  assert.equal(next.messages.filter(m => m.kind === 'handoff').length, 2);
  assert.equal(lab.git('show-ref'), before);
  const db = journal(lab);
  assert.equal(db.prepare('SELECT count(*) n FROM seen_handles').get().n, 2);
  assert.equal(db.prepare('SELECT count(*) n FROM continuations').get().n, 1);
  assert.equal(db.prepare('SELECT state FROM continuations').get().state, 'delivered');
  db.close();
  await lab.disconnect();
  await lab.connect();
  assert.equal(lab.recover(review.revision).run_id, launched.run_id);
  assert.deepEqual((await lab.post(delivery)).status, 201);
  assert.deepEqual(await lab.read(), next);
  assert.equal(lab.inputs().length, 2);
  await lab.disconnect();
});

test('DV-213 · an expired native thread requires a new review and a distinct session', linux, async t => {
  const lab = await discussionLab(t, 'expired');
  lab.start();
  const first = await lab.question();
  const answer = await lab.submit(first, 'Letter');
  await waiting(lab.read, s => s.continuation_error === 'sessionConflict');
  const preview = lab.recover();
  assert.equal(preview.discussion.recovery.reason, 'sessionConflict');
  assert.equal(lab.inputs().length, 1);
  lab.recover(preview.revision);
  const next = await lab.question(first.pending_question.id);
  await lab.submit(next, 'Portrait');
  await waiting(lab.read, s => s.continuation_error === 'sessionConflict');
  const recovered = lab.recover();
  lab.recover(recovered.revision);
  await lab.question(next.pending_question.id);
  const input = lab.inputs()[2];
  assert.equal(input.recovery.decisions[0].answer.id, answer.id);
  assert.equal(input.recovery.decisions[0].answer.text, 'Letter');
  assert.equal(input.recovery.decisions[0].question.id, first.pending_question.id);
  assert.equal(input.changes.length, 1);
  assert.equal(input.changes[0].text, 'Portrait');
  assert.doesNotMatch(JSON.stringify(input), /private-thread|provider:run|providerFailed/);
  await lab.disconnect();
});

for (const missing of ['tracked', 'untracked', 'checkpoint', 'claim']) {
  test('DV-213 · pause recovery on missing or uncertain ' + missing, linux, async t => {
    const lab = await discussionLab(t);
    const file = join(lab.workspace.path, missing === 'tracked' ? 'button.txt' : 'unsaved.md');
    if (missing === 'tracked' || missing === 'untracked') writeFileSync(file, 'local edits');
    lab.start();
    const first = await lab.question();
    lab.legacy();
    await lab.submit(first, 'A4');
    await waiting(lab.read, s => s.continuation_error === 'discussionReview');
    const before = lab.recover();
    if (missing === 'tracked') lab.git('-C', lab.workspace.path, 'restore', '--', 'button.txt');
    if (missing === 'untracked') unlinkSync(file);
    if (missing === 'checkpoint') {
      const path = join(lab.knowledge, 'tickets', lab.id, 'messages', first.messages.at(-1).id + '.md');
      writeFileSync(path, readFileSync(path, 'utf8') + '\nChanged secretly.\n');
    }
    if (missing === 'claim') {
      const db = journal(lab);
      db.prepare("INSERT INTO action_runs VALUES ('uncertain','other',?,'{}',NULL)").run(before.worktree);
      db.close();
    }
    assert.equal(lab.recover(before.revision, 1).code, missing === 'claim' ? 'runReserved' :
      missing === 'checkpoint' ? 'threadConflict' : 'missingWorkspaceEdits');
    assert.equal(lab.inputs().length, 1);
    assert.equal(lab.runs().length, 1);
    await lab.disconnect();
  });
}

test('DV-213 · distinguish fresh recovery from a new visit and reject ambiguous owner requests', linux, async t => {
  const lab = await discussionLab(t);
  const api = lab.connection().request;
  const preview = data => api(lab.route + '/preview', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data)
  });
  for (const body of [{ turns: 4 }, { turns: '4' }, { discussion: 'start', turns: 1 }, {}, { discussion: 'automatic' },
    { discussion: 'recover', extra: true }, { discussion: 'start', text: 'Start a turn' }]) {
    assert.equal((await preview(body)).status, 400);
  }
  assert.equal((await preview({ text: 'Start a turn', recover: true })).status, 400);
  assert.equal((await preview({ turns: 2, recover: false })).status, 400);
  assert.equal((await preview({ turns: 2, recover: true, extra: true })).status, 400);
  assert.equal(lab.recover(undefined, 1).code, 'checkpointPending');
  lab.start();
  await lab.question();
  assert.equal(lab.recover(undefined, 1).code, 'turnStage');
  assert.equal(lab.inputs().length, 1);
  await lab.disconnect();
});
