import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { transitionLab } from './transition.mjs';

test('DV-FLOW-03 · an agent can request intervention and only a viewer may resume the same visit', async t => {
  const { propose, invoke, id, request, restart, read, history } = await transitionLab(t);
  const old = read();
  const pause = invoke(['ticket', 'pause', id, '--reason', 'A different paper size is required.']);
  assert.equal(pause.transition.outcome, 'applied');
  assert.equal(pause.transition.operation, 'pause');
  assert.equal(pause.author, 'agent:cli');
  assert.equal(pause.transition.reason, 'A different paper size is required.');
  assert.equal(pause.transition.previous_status, 'queued');
  assert.equal(read().status, 'blocked');
  assert.equal(read().visit_id, old.visit_id);
  assert.equal(invoke(['ticket', 'run', id], 1).code, 'actionStage');
  assert.equal(propose('passed', 'run-forged', [], 1).transition.code, 'interventionPending');
  assert.equal(invoke(['ticket', 'resume', id, '--reason', 'Agent tries to continue.'], 1).transition.code, 'humanRequired');
  await restart();
  const pending = history();
  assert.equal(pending.intervention.id, pause.id);
  const resumed = await request({ action: 'resume', reason: 'Correct paper is now available.' }, pending.revision);
  assert.equal(resumed.author, 'local:owner');
  assert.equal(resumed.transition.operation, 'resume');
  assert.equal(resumed.transition.evidence[0].id, pause.id);
  assert.equal(resumed.transition.next_visit, old.visit_id);
  assert.deepEqual(read(), old);
  assert.equal(history().intervention, null);
  assert.equal(invoke(['ticket', 'run', id]).reason, 'review_required');
});

test('DV-224 · blocked actions need a reason, never write a credential and cannot consume an open question', async t => {
  const { request, invoke, ticket, id, history, read } = await transitionLab(t, 'spec');
  const before = history();
  for (const reason of ['', ' ', 'a'.repeat(1001), 'Authorization: Bearer synthetic-only']) {
    assert.equal((await request({ action: 'pause', reason }, before.revision, undefined, 400)).code, 'invalidRequest');
  }
  assert.equal(history().attempts.length, 0);
  assert.ok(!readFileSync(ticket, 'utf8').includes('synthetic-only'));
  const question = invoke(['ticket', 'question', id, '--text', 'Which size?']);
  const denied = await request({ action: 'pause', reason: 'Check the request.' }, history().revision);
  assert.equal(denied.transition.code, 'transitionBusy');
  assert.equal(read().pending_question.id, question.id);
  const stale = await request({ action: 'resume', reason: 'Continue.' }, before.revision);
  assert.equal(stale.transition.code, 'transitionChanged');
  assert.equal(read().status, 'waiting_input');
});

test('DV-224 · unchanged ticket bytes after pause and resume cannot revive an earlier review', async t => {
  const { request, read } = await transitionLab(t, 'design');
  const initial = await request();
  const old = read();
  const pause = await request({ action: 'pause', reason: 'Clarify the dimensions.' }, initial.revision);
  assert.equal(pause.transition.outcome, 'applied');
  const held = await request();
  const resumed = await request({ action: 'resume', reason: 'Keep A4.' }, held.revision);
  assert.equal(resumed.transition.outcome, 'applied');
  assert.deepEqual(read(), old);
  assert.notEqual((await request()).revision, initial.revision);
  assert.equal((await request({ action: 'pause', reason: 'Stale command.' }, initial.revision)).transition.code, 'transitionChanged');
});
