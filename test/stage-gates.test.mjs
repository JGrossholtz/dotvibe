import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { message } from './conversation.mjs';
import { correct, inspectSpec, proposed } from './corrections.mjs';
import { transitionLab, isolated } from './transition.mjs';

// All viewer decisions are simulated in disposable projects with a synthetic protocol peer.
async function specificationFixture(t) {
  const { lab, answer } = await proposed(t);
  const route = '/v1/tickets/' + lab.id;
  const review = await inspectSpec(lab);
  const initial = await (await lab.viewer(route + '/transition-requests')).json();
  const response = await lab.viewer(route + '/specification/approve',
    message({ decision: 'approve', proposal: review.latest.id }, review.latest.revision));
  assert.equal(response.status, 201);
  const decision = await response.json();
  const request = async (body, revision) => {
    const response = await lab.viewer(route + '/transition-requests', body && message(body, revision));
    assert.equal(response.status, 200);
    return response.json();
  };
  return { lab, initial, decision, request, answer };
}

test('DV-224 · carry a valid specification decision into a separate human step, then queue a check', isolated, async t => {
  const { lab, initial, request, decision } = await specificationFixture(t);
  const { id, invoke } = lab;
  const approved = await request();
  assert.equal(approved.approval.id, decision.id);
  assert.notEqual(approved.revision, initial.revision);
  const attempt = { result: 'approved' };
  const propose = (result, code = 0) => invoke(['ticket', 'complete-stage', id, '--result', result], code);
  assert.equal(propose('approved', 1).transition.code, 'humanRequired');
  assert.equal((await request(attempt, initial.revision)).transition.code, 'transitionChanged');
  const moved = await request(attempt, approved.revision);
  assert.equal(moved.transition.to, 'design');
  assert.equal(moved.transition.evidence[0].id, decision.id);
  assert.equal(moved.author, 'local:owner');
  const manual = await request();
  assert.equal(manual.status, 'manual');
  const replay = invoke(['ticket', 'complete-stage', id, '--result', 'approved', '--run', moved.run_id], 1);
  assert.equal(replay.transition.code, 'humanRequired');
  assert.equal((await request()).stage, 'design');
  assert.equal(propose('completed', 1).transition.code, 'humanRequired');
  assert.equal((await request({ result: 'completed' }, manual.revision)).transition.code, 'reasonRequired');
  const design = await request({ result: 'completed', reason: 'Use the existing page setup.' }, manual.revision);
  assert.equal(design.transition.to, 'dev');
  assert.deepEqual(invoke(['ticket', 'open', id]), { ...lab.workspace, branch: 'dotvibe/answer-paper-size' });
  writeFileSync(join(lab.workspace.path, 'paper.txt'), 'Letter');
  const work = invoke(['ticket', 'complete-stage', id, '--result', 'completed', '--reason', 'Added paper support.']);
  assert.equal(work.transition.to, 'test');
  assert.equal(work.transition.evidence[0].sha256, work.transition.workspace_digest);
  const queued = await request();
  assert.equal(queued.status, 'queued');
  assert.equal(queued.check, null);
  assert.equal(new Set([initial, manual, queued].map(view => view.visit_id)).size, 3);
  assert.equal(lab.inputs().length, 3);
  await lab.disconnect();
});

test('DV-FLOW-03 · a corrected proposal cannot advance with an old or fabricated decision', isolated, async t => {
  const { lab, request, answer } = await specificationFixture(t);
  const before = await request();
  await correct(lab, answer, 'A4');
  assert.equal((await request({ result: 'approved' }, before.revision)).transition.code, 'transitionChanged');
  const stale = await request();
  assert.equal(stale.approval, null);
  assert.equal((await request({ result: 'approved' }, stale.revision)).transition.code, 'gatePending');
  assert.equal((await request()).stage, 'spec');
  await lab.disconnect();
});

test('DV-FLOW-05 · return decisions require a human reason and cannot claim approval or integration', async t => {
  for (const [result, stage] of [['rejected', 'fix'], ['revise_spec', 'spec']]) {
    const lab = await transitionLab(t, 'validation');
    const before = await lab.request();
    assert.equal(lab.propose(result, undefined, [], 1).transition.code, 'humanRequired');
    assert.equal((await lab.request({ result: 'approved' }, before.revision)).transition.code, 'gatePending');
    assert.equal((await lab.request({ result }, before.revision)).transition.code, 'reasonRequired');
    const returned = await lab.request({ result, reason: 'Use metric dimensions.' }, before.revision);
    assert.equal(returned.transition.to, stage);
    assert.equal(returned.transition.reason, 'Use metric dimensions.');
    assert.notEqual(returned.transition.next_visit, before.visit_id);
    assert.equal(lab.read().status, 'awaiting_review');
  }
  const merge = await transitionLab(t, 'merge');
  assert.equal((await merge.request({ result: 'merged' }, merge.history().revision)).transition.code, 'gatePending');
  assert.equal(merge.read().stage, 'merge');
});

test('AT-06 · both retry ceilings stop a correction without spending visits on pauses or duplicates', isolated, async t => {
  for (const policy of [
    { max_attempts_per_stage: 1, max_total_transitions: 30 },
    { max_attempts_per_stage: 3, max_total_transitions: 2 }
  ]) {
    const lab = await transitionLab(t, 'test', flow => { flow.retry_policy = policy; });
    writeFileSync(lab.input, 'Letter');
    const run = lab.check(1);
    const failed = lab.propose('failed', run.run_id);
    assert.equal(failed.transition.to, 'fix');
    assert.equal(lab.propose('failed', run.run_id).transition.outcome, 'duplicate');
    const now = await lab.request();
    await lab.request({ action: 'pause', reason: 'Measure the fixture.' }, now.revision);
    await lab.request({ action: 'resume', reason: 'Measurement complete.' }, (await lab.request()).revision);
    writeFileSync(lab.input, 'A4');
    const correction = lab.propose('completed', undefined, ['--reason', 'Changed the fixture.'], 1);
    assert.equal(correction.transition.code, 'transitionLimit');
    assert.equal(lab.read().stage, 'fix');
    assert.equal(lab.read().status, 'blocked');
    assert.equal(lab.read().visit_id, failed.transition.next_visit);
    const latest = await lab.request();
    assert.equal(latest.intervention, null);
    assert.equal((await lab.request({ action: 'resume', reason: 'Try again.' }, latest.revision)).transition.outcome, 'blocked');
    assert.equal(lab.read().status, 'blocked');
  }
});
