import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { connectViewer, message } from './conversation.mjs';
import { content, leaf, rule } from './specs.mjs';
import { changeTicket } from './pins.mjs';
import { criterion, behavior, proposalLab } from './prototype-spec.mjs';

async function submit(t) {
  const lab = await proposalLab(t);
  const refs = lab.git('show-ref');
  const source = join(lab.documents.root, lab.documents.first);
  const ticket = readFileSync(lab.ticket);
  const plan = lab.propose();
  const receipt = lab.propose({}, plan.revision, 'first');
  assert.equal(receipt.revision, plan.revision);
  assert.deepEqual(readFileSync(lab.ticket), ticket);
  const [proposal] = lab.history();
  assert.equal(proposal.id, receipt.id);
  assert.equal(proposal.state, 'pending');
  assert.equal(proposal.decision, null);
  assert.deepEqual(proposal.prototype, plan.prototype);
  assert.equal(proposal.patch, plan.patch);
  return { ...lab, source, plan, refs, receipt, proposal };
}

test('AG-203 · reject one proposal, explicitly resubmit and recover both records after abandoning the trial', async t => {
  const lab = await submit(t);
  const { receipt, proposal, plan } = lab;
  const reject = { action: 'reject', proposal: receipt.id, reason: 'Restrict this to print previews.' };
  const denied = await lab.daemon().request(lab.route, message(reject, proposal.review_revision));
  assert.equal((await denied.json()).code, 'humanRequired');
  const viewer = await connectViewer(lab, lab.daemon());
  const rejected = await viewer(lab.route, message(reject, proposal.review_revision));
  assert.equal(rejected.status, 200);
  assert.equal((await rejected.json()).action, 'reject');
  assert.deepEqual(lab.propose({}, plan.revision, 'first'), receipt);
  const next = lab.propose({}, plan.revision, 'second');
  assert.notEqual(next.id, receipt.id);
  assert.equal(lab.cli('show').stage, 'trial');
  lab.cli('abandon', ['--reason', 'Keep the measurements only.']);
  await lab.restart();
  const [newer, older] = lab.history();
  assert.deepEqual([older.id, older.state, newer.id, newer.state], [receipt.id, 'rejected', next.id, 'pending']);
  assert.equal(older.decision.reason, reject.reason);
  assert.deepEqual(newer.prototype, plan.prototype);
  assert.equal(newer.patch, plan.patch);
  assert.equal(lab.propose({}, plan.revision, 'third', 1).code, 'trialRequired');
  assert.deepEqual(lab.propose({}, plan.revision, 'second'), next);
  assert.equal(lab.cli('show').stage, 'abandoned');
  assert.equal(lab.git('show-ref'), lab.refs);
  assert.equal(lab.work('status', '--porcelain'), '');
  assert.equal(readFileSync(lab.source, 'utf8'), lab.approved);
  assert.equal(existsSync(join(lab.knowledge, plan.draft.file)), false);
  const stored = readFileSync(join(dirname(lab.ticket), 'changes', next.id + '.yaml'), 'utf8');
  assert.ok(!stored.includes(lab.root) && !stored.includes(lab.b.text) && !stored.includes(lab.b.id));
});

test('a submitted amendment can be reviewed after abandonment without delivering the experiment', async t => {
  const lab = await proposalLab(t);
  changeTicket(lab, { specs: [leaf], requirements: [rule], spec_revisions: { [leaf]: 3 } });
  const refs = lab.git('show-ref');
  const updates = { text: content(18), prototype: { observations: [lab.a.id], artifacts: [] } };
  const plan = lab.propose(updates);
  const receipt = lab.propose(updates, plan.revision);
  lab.cli('abandon', ['--reason', 'The decision is about documentation only.']);
  await lab.restart();
  const [entry] = lab.history();
  assert.equal(entry.state, 'pending');
  const viewer = await connectViewer(lab, lab.daemon());
  const body = { action: 'approve', proposal: receipt.id, reason: 'Synthetic reviewer checked only the wording.' };
  assert.equal((await viewer(lab.route, message(body, entry.review_revision))).status, 200);
  const [approved] = lab.history();
  assert.equal(approved.state, 'approved');
  assert.equal(approved.decision.revision, plan.revision);
  assert.equal(approved.decision.draft, plan.draft.sha256);
  assert.equal(lab.git('show-ref'), refs);
  assert.equal(lab.cli('show').stage, 'abandoned');
  assert.equal(readFileSync(join(lab.documents.root, lab.documents.first), 'utf8'), lab.approved);
});

test('retire a draft when its reviewed parent or chosen evidence changes, even after restoration', async t => {
  const lab = await submit(t);
  const viewer = await connectViewer(lab, lab.daemon());
  const { plan, proposal } = lab;
  const body = { action: 'reject', proposal: proposal.id, reason: 'Synthetic reviewer' };
  const wrong = { ...lab.evidence, sha256: 'b'.repeat(64) };
  lab.manifest(wrong);
  assert.equal(lab.propose({}, plan.revision, 'another', 1).code, 'staleChange');
  assert.equal((await viewer(lab.route, message(body, proposal.review_revision))).status, 409);
  lab.manifest(lab.evidence);
  assert.equal(lab.history()[0].state, 'stale');
  const second = lab.propose({}, plan.revision, 'again');
  assert.equal(lab.history()[0].state, 'pending');
  writeFileSync(lab.source, lab.approved.replace('13 mm', '19 mm'));
  assert.equal(lab.propose({}, plan.revision, 'moved', 1).code, 'staleChange');
  assert.equal(lab.history()[0].state, 'stale');
  writeFileSync(lab.source, lab.approved);
  await lab.restart();
  const entries = lab.history();
  assert.deepEqual(entries.map(row => row.id), [second.id, proposal.id]);
  assert.ok(entries.every(row => row.state === 'stale' && !row.decision));
  assert.equal(lab.git('show-ref'), lab.refs);
});

test('only corrections to selected observations invalidate a pending proposal', async t => {
  const lab = await submit(t);
  lab.cli('comment', ['--text', 'Another result', '--corrects', lab.b.id]);
  assert.equal(lab.history()[0].state, 'pending');
  lab.cli('comment', ['--text', 'Only 10 mm clipped', '--corrects', lab.a.id]);
  assert.equal(lab.history()[0].state, 'stale');
  assert.equal(lab.propose({}, lab.plan.revision, 'unused', 1).code, 'invalidFinding');
  assert.equal(lab.history()[0].prototype.observations[0].text, lab.a.text);
});

test('a proposed child reserves its new spec and requirement IDs against competing drafts', async t => {
  const lab = await submit(t);
  const disjoint = { text: behavior.replace(criterion, 'REQ-MARGIN-002') };
  const another = { prototype: { ...lab.prototype, child: { id: 'SPEC-SIZE-001', title: 'Paper size' } } };
  const sameSpec = lab.propose(disjoint, lab.propose(disjoint).revision);
  const sameRule = lab.propose(another, lab.propose(another).revision);
  const records = lab.history();
  assert.ok(records.every(row => row.state === 'conflict'));
  const original = records.find(row => row.id === lab.receipt.id);
  assert.deepEqual(new Set(original.conflicts.map(row => row.proposal)), new Set([sameSpec.id, sameRule.id]));
  assert.equal(original.conflicts.find(row => row.proposal === sameSpec.id).spec, lab.plan.spec);
  assert.deepEqual(original.conflicts.find(row => row.proposal === sameRule.id).requirements, [criterion]);
  const viewer = await connectViewer(lab, lab.daemon());
  const response = await viewer(lab.route, message({ action: 'approve', proposal: original.id, reason: 'Synthetic' },
    original.review_revision));
  assert.equal((await response.json()).code, 'proposalConflict');
});
