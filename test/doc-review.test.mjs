import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { approvedLab } from './document.mjs';
import { connectViewer, message } from './conversation.mjs';

async function pending(t) {
  const lab = approvedLab(t);
  const plan = lab.propose();
  const refs = lab.git('show-ref');
  const source = join(lab.root, lab.first);
  const daemon = await lab.start(['--offline']);
  const receipt = lab.propose({}, plan.revision);
  const viewer = await connectViewer(lab, daemon);
  const route = '/v1/tickets/' + lab.ticket + '/changes';
  const dir = join(lab.knowledge, 'tickets', lab.ticket, 'changes');
  const history = () => lab.spec(['proposals', '--ticket', lab.ticket]).proposals;
  const [proposal] = history();
  assert.equal(proposal.state, 'pending');
  assert.match(proposal.review_revision, /^[a-f0-9]{64}$/);
  const body = { action: 'approve', proposal: receipt.id, reason: 'Reviewed the paper margin and ink change.' };
  const submit = message(body, proposal.review_revision);
  const request = async (data = submit, status = 200) => {
    const response = await viewer(route, data);
    assert.equal(response.status, status);
    return response.json();
  };
  return { ...lab, plan, refs, source, daemon, receipt, viewer, route, dir, history, proposal, body, submit, request };
}

test('DV-SDD-04 · bind a synthetic reviewer decision to one diff and leave delivery separate', async t => {
  const lab = await pending(t);
  const { proposal, plan, body } = lab;
  const denied = await lab.daemon.request(lab.route, lab.submit);
  assert.equal(denied.status, 409);
  assert.equal((await denied.json()).code, 'humanRequired');
  for (const invalid of [{ ...body, reason: '' }, { ...body, actor: 'local:owner' }, { ...body, action: 'merge' }]) {
    await lab.request(message(invalid, proposal.review_revision), 409);
  }
  await lab.request(message(body, plan.revision), 409);
  const [first, retry] = await Promise.all([lab.request(), lab.request()]);
  assert.deepEqual(retry, first);
  assert.equal(first.actor, 'local:owner');
  assert.equal(first.action, 'approve');
  assert.equal(first.reason, body.reason);
  assert.equal(first.proposal, proposal.id);
  assert.equal(first.revision, plan.revision);
  assert.equal(first.review_revision, proposal.review_revision);
  assert.equal(first.base, plan.base.sha256);
  assert.equal(first.draft, plan.draft.sha256);
  const file = join(lab.dir, proposal.id + '.decision.yaml');
  assert.deepEqual(parse(readFileSync(file, 'utf8')), { schema_version: 1, ...first });
  await lab.request(message({ ...body, action: 'reject' }, proposal.review_revision), 409);
  lab.invoke(['stop']);
  await lab.daemon.closed;
  await lab.start(['--offline']);
  const [record] = lab.history();
  assert.equal(record.state, 'approved');
  assert.deepEqual(record.decision, first);
  assert.equal(readFileSync(lab.source, 'utf8'), lab.old);
  assert.equal(lab.git('show-ref'), lab.refs);
  assert.equal(readdirSync(lab.dir).length, 2);
  lab.architecture.blocks[0].name = 'New requirements';
  lab.save();
  const [stale] = lab.history();
  assert.equal(stale.state, 'stale');
  assert.deepEqual(stale.decision, first);
});

test('AG-235 · refuse a stale diff on submit and after the original bytes return', async t => {
  const lab = await pending(t);
  const concurrent = lab.old.replace('13 mm', '25 mm');
  writeFileSync(lab.source, concurrent);
  assert.equal((await lab.request(lab.submit, 409)).code, 'staleChange');
  assert.equal(readFileSync(lab.source, 'utf8'), concurrent);
  writeFileSync(lab.source, lab.old);
  lab.invoke(['stop']);
  await lab.daemon.closed;
  await lab.start(['--offline']);
  const [record] = lab.history();
  assert.equal(record.state, 'stale');
  assert.equal(record.decision, null);
  assert.equal(record.base.raw, lab.old);
  assert.deepEqual(readdirSync(lab.dir), [record.id + '.yaml']);
  const next = lab.spec(['propose', lab.plan.spec, '--ticket', lab.ticket, '--impact', lab.plan.impact,
    '--text=' + lab.input.text, '--authorize', lab.plan.revision, '--request-id', 'fresh-request']);
  assert.notEqual(record.id, next.id);
  const renewed = lab.history().find(p => p.id === next.id);
  assert.equal(renewed.state, 'pending');
  assert.notEqual(renewed.review_revision, record.review_revision);
});

test('keep reviewed text available when the baseline disappears', async t => {
  const lab = await pending(t);
  renameSync(lab.source, lab.source + '.removed');
  const [record] = lab.history();
  assert.equal(record.state, 'stale');
  assert.equal(record.base.raw, lab.old);
  assert.deepEqual(record.links, lab.plan.links);
  assert.equal((await lab.request(lab.submit, 409)).code, 'staleChange');
});

test('portable author fields and decision files cannot confer local review authority', async t => {
  const lab = await pending(t);
  const original = lab.proposal;
  const fake = { ...lab.plan, schema_version: 1, id: 'doc-aaaaaaaa', at: original.at,
    actor: 'local:owner', verified: true, state: 'approved', decision: { action: 'approve' } };
  writeFileSync(join(lab.dir, fake.id + '.yaml'), stringify(fake));
  const [imported] = lab.history().filter(p => p.id === fake.id);
  assert.equal(imported.state, 'unverified');
  assert.equal(imported.verified, false);
  assert.equal(imported.decision, null);
  const forged = { schema_version: 1, ...lab.body, at: original.at, actor: 'local:owner', ticket: lab.ticket,
    revision: lab.plan.revision, review_revision: original.review_revision, base: lab.plan.base.sha256,
    draft: lab.plan.draft.sha256 };
  writeFileSync(join(lab.dir, original.id + '.decision.yaml'), stringify(forged));
  const record = lab.history().find(p => p.id === original.id);
  assert.equal(record.state, 'unverified');
  assert.equal(record.decision, null);
  await lab.request(lab.submit, 409);
  assert.equal(readFileSync(lab.source, 'utf8'), lab.old);
});
