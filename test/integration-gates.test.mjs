import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { isolated } from './transition.mjs';
import { integrationLab, recommend, approveFixture } from './integration.mjs';
import { changeTicket } from './pins.mjs';

// Viewer actions here exercise the gate in a disposable, offline repository only.
test('DV-249 · failed and unreviewed candidates cannot request integration or impersonate the reviewer', isolated, async t => {
  const lab = await integrationLab(t);
  lab.commit('Letter');
  const failure = lab.check(1);
  assert.equal(lab.propose('merged', failure.run_id, [], 1).transition.outcome, 'blocked');
  assert.equal(lab.tip(), lab.base);
  const candidate = lab.commit();
  lab.pass();
  const view = await lab.request();
  assert.equal(view.integration.candidate, candidate);
  const ready = { result: 'ready', candidate: view.integration.digest, reason: 'Reviewed the A4 change.' };
  for (const result of ['merged', 'approved']) {
    assert.equal((await lab.request({ ...ready, result }, view.revision)).transition.outcome, 'blocked');
  }
  assert.equal(lab.propose('ready', undefined, ['--reason', 'I reviewed this.'], 1).transition.code, 'humanRequired');
  assert.equal((await lab.request({ result: 'ready' }, view.revision)).transition.code, 'gatePending');
  assert.equal((await lab.request({ ...ready, candidate: 'e'.repeat(64) }, view.revision)).transition.code, 'gatePending');
  await lab.request({ ...ready, candidate: candidate }, view.revision, undefined, 400);
  const missing = await lab.request({ result: 'ready', candidate: ready.candidate }, view.revision);
  assert.equal(missing.transition.code, 'reasonRequired');
  assert.equal(lab.read().stage, 'review');
  assert.equal(lab.tip(), lab.base);
});

test('DV-GH-02 · an explicit review and a separate viewer decision bind the exact checked inputs', isolated, async t => {
  const lab = await integrationLab(t);
  const candidate = lab.commit();
  const checked = lab.pass();
  const initial = await lab.request();
  const packet = initial.integration;
  const reviewed = await recommend(lab);
  assert.equal(reviewed.author, 'local:owner');
  assert.equal(reviewed.transition.to, 'validation');
  assert.equal(reviewed.transition.review.revision, packet.digest);
  assert.equal(reviewed.transition.review.patch_digest, packet.patch_digest);
  assert.equal(reviewed.transition.review.candidate, candidate);
  assert.equal(reviewed.transition.approval, undefined);
  const validation = await lab.request();
  assert.equal(validation.integration.state, 'validation');
  assert.equal(validation.integration.review.id, reviewed.id);
  assert.equal(validation.integration.decision, null);
  assert.equal(validation.integration.digest, packet.digest);
  assert.equal(lab.propose('approved', undefined, [], 1).transition.code, 'humanRequired');
  const proposal = { result: 'approved', candidate: packet.digest, reason: 'A4 is the requested size.' };
  assert.equal((await lab.request(proposal, initial.revision)).transition.code, 'transitionChanged');
  assert.equal((await lab.request({ result: 'approved' }, validation.revision)).transition.code, 'gatePending');
  const key = randomUUID();
  const decision = await lab.request(proposal, validation.revision, key);
  assert.equal(decision.transition.to, 'merge');
  assert.equal(decision.author, 'local:owner');
  const { approval } = decision.transition;
  assert.equal(approval.scope, 'candidate_revisions');
  assert.equal(approval.review, reviewed.id);
  assert.equal(approval.revision, packet.digest);
  assert.equal(approval.base, lab.base);
  assert.equal(approval.candidate, candidate);
  assert.equal(approval.test_run, checked.run_id);
  assert.equal(approval.knowledge_revision, checked.transition.check.knowledge_revision);
  assert.equal(approval.patch_digest, packet.patch_digest);
  assert.match(approval.digest, /^[0-9a-f]{64}$/);
  assert.ok(decision.transition.evidence.some(e => e.id === reviewed.id));
  assert.doesNotMatch(JSON.stringify(decision), /diff --git/);
  assert.equal(lab.tip(), lab.base);
  await lab.restart();
  assert.deepEqual(await lab.request(proposal, validation.revision, key), decision);
  await lab.request({ ...proposal, candidate: 'f'.repeat(64) }, validation.revision, key, 409);
  const merge = await lab.request();
  assert.equal(merge.status, 'manual');
  assert.equal(merge.integration.state, 'merge');
  assert.equal(merge.integration.decision.id, decision.id);
  assert.equal(merge.integration.decision.digest, approval.digest);
  assert.equal(merge.integration.decision.author, decision.author);
  assert.equal(lab.tip(), lab.base);
});

test('DV-GH-02 · observed code drift retires the grant across a restart and exact restoration', isolated, async t => {
  const lab = await integrationLab(t);
  const reviewed = await approveFixture(lab);
  const changed = lab.commit('Letter');
  const stale = await lab.request();
  assert.equal(stale.integration.state, 'blocked');
  assert.ok(stale.integration.blockers.includes('checkStale'));
  await lab.restart();
  lab.work('switch', '-q', '--detach', reviewed.integration.candidate);
  lab.work('update-ref', 'refs/heads/' + lab.workspace.branch, reviewed.integration.candidate, changed);
  lab.work('switch', '-q', lab.workspace.branch);
  const restored = await lab.request();
  assert.ok(restored.integration.blockers.includes('decisionExpired'));
  assert.equal(restored.integration.decision, null);
  assert.notEqual(restored.revision, reviewed.revision);
  assert.equal(lab.tip(), lab.base);
});

test('DV-249 · a return to Fix issues no decision and never reuses a previous recommendation', isolated, async t => {
  const lab = await integrationLab(t);
  lab.commit();
  lab.pass();
  const first = await lab.request();
  const request = { result: 'changes_requested', reason: 'Add a margin check.' };
  const returned = await lab.request(request, first.revision);
  assert.equal(returned.transition.to, 'fix');
  assert.equal(returned.transition.approval, undefined);
  lab.propose('completed', undefined, ['--reason', 'Checked margins.']);
  lab.pass();
  const next = await lab.request();
  assert.notEqual(next.integration.digest, first.integration.digest);
  await recommend(lab);
  const current = await lab.request();
  assert.equal(current.integration.state, 'validation');
  changeTicket(lab, { stage: 'merge', status: 'manual' });
  assert.equal((await lab.request()).integration.state, 'blocked');
  assert.equal(lab.tip(), lab.base);
});

test('DV-249 · missing review scope or extra validation requirements close the gate', isolated, async t => {
  for (const configure of [
    flow => { flow.stages.find(s => s.id === 'review').allowed_context = ['test_evidence']; },
    flow => { flow.stages.find(s => s.id === 'validation').gates.push({ type: 'required_test_results' }); }
  ]) {
    const lab = await integrationLab(t, 'trial', configure);
    lab.commit();
    lab.pass();
    assert.ok((await lab.request()).integration.blockers.includes('gatePending'));
    assert.equal(lab.tip(), lab.base);
  }
});
