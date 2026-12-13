import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { message, connectViewer, feature } from './conversation.mjs';
import { correct, inspectSpec, proposed } from './corrections.mjs';
import { linux } from './discussion.mjs';
import { workerFixture } from './daemon.mjs';
import { decisions, evidence, manifest, queueDecisions } from './inbox.mjs';

test('DV-003 · keep separate questions, review and expiration on the same board with their original revisions', linux, async t => {
  const { lab, draft, first, other, initial, question, warning } = await queueDecisions(t);
  const inbox = await decisions(lab);
  assert.equal(inbox.incomplete, false);
  assert.equal(inbox.items.length, 4);
  const [a, b] = inbox.items.filter(d => d.kind === 'question');
  assert.equal(a.ticket, first.id);
  assert.equal(a.visit, initial.visit_id);
  assert.equal(a.message, initial.pending_question.id);
  assert.equal(a.revision, initial.revision);
  assert.equal(a.priority, 'P0');
  assert.equal(a.deadline, first.deadline);
  assert.equal(b.ticket, other.id);
  assert.equal(b.visit, question.visit_id);
  assert.equal(b.message, question.id);
  assert.equal(b.deadline, other.deadline);
  assert.notEqual(a.visit, b.visit);
  assert.ok(inbox.items.every(d => d.owner === 'local:owner'));
  const review = inbox.items.find(d => d.kind === 'review');
  assert.equal(review.ticket, lab.id);
  assert.equal(review.message, draft.id);
  assert.equal(review.revision, (await inspectSpec(lab)).latest.revision);
  assert.equal(review.deadline, null);
  const proof = inbox.items.find(d => d.kind === 'evidence');
  assert.equal(proof.artifact, warning.id);
  assert.equal(proof.ticket, lab.id);
  assert.equal(proof.revision, warning.source_revision);
  assert.equal(proof.deadline, warning.expires_at);
  assert.equal(inbox.next_change, warning.expires_at);
  assert.doesNotMatch(JSON.stringify(inbox), /private-test-label|fixture-private|native_sessions/);
  assert.deepEqual(await decisions(lab), inbox);
  assert.equal(lab.inputs().length, 4);
  await lab.disconnect();
  await lab.connect();
  assert.deepEqual(await decisions(lab), inbox);
  await lab.disconnect();
});

test('DV-003 · retire an approved or outdated draft and leave a new discussion without a proposal out of review', linux, async t => {
  const { lab, draft, answer, revise } = await proposed(t);
  const empty = feature(lab);
  lab.invoke(['ticket', 'open', empty.id]);
  assert.deepEqual((await decisions(lab)).items.map(item => item.message), [draft.id]);
  const review = await inspectSpec(lab);
  const permit = message({ decision: 'approve', proposal: draft.id }, review.latest.revision);
  assert.equal((await lab.viewer('/v1/tickets/' + lab.id + '/specification/approve', permit)).status, 201);
  assert.deepEqual((await decisions(lab)).items, []);
  await correct(lab, answer, 'A3');
  assert.deepEqual((await decisions(lab)).items, []);
  assert.equal((await inspectSpec(lab)).gate, 'stale');
  assert.ok(revise().discussion.revises);
  await lab.disconnect();
});

test('DV-003 · warn only within the configured window and reject invalid or linked manifests without losing questions', async t => {
  const lab = workerFixture(t);
  const task = feature(lab);
  lab.invoke(['ticket', 'open', task.id]);
  const daemon = await lab.start(['--offline']);
  lab.viewer = await connectViewer(lab, daemon);
  const question = lab.invoke(['ticket', 'question', task.id, '--text', 'Which color?']);
  const rev = lab.git('rev-parse', 'HEAD');
  const current = evidence(task.id, rev, 4);
  const later = { ...evidence(task.id, rev, 24), id: 'art-later' };
  const path = manifest(lab, [current, later, { ...evidence(task.id, rev, -1), id: 'art-expired' },
    { ...current, id: 'art-denied', access: 'private' }, { ...current, id: 'art-elsewhere', ticket_id: 'DV-999' }]);
  assert.equal((await decisions(lab)).items.length, 3);
  const config = join(lab.knowledge, 'project.yaml');
  const project = parse(readFileSync(config, 'utf8'));
  writeFileSync(config, stringify({ ...project, artifacts: { warn_before_hours: 6 } }));
  const items = (await decisions(lab)).items;
  assert.deepEqual(items.map(item => item.artifact ?? item.message).sort(), [question.id, current.id].sort());
  assert.equal(items.find(i => i.message === question.id).deadline, null);
  const privateValue = 'redact-local-test-name';
  writeFileSync(path, 'artifacts: [' + privateValue);
  async function partial() {
    const partial = await decisions(lab);
    assert.equal(partial.incomplete, true);
    assert.deepEqual(partial.items.map(i => i.message), [question.id]);
    assert.ok(!JSON.stringify(partial).includes(privateValue));
  }
  await partial();
  if (process.platform !== 'win32') {
    const external = join(lab.root, 'outside.yaml');
    writeFileSync(external, stringify({ artifacts: [current] }));
    unlinkSync(path);
    symlinkSync(external, path);
    await partial();
  }
  lab.invoke(['stop']);
  await daemon.closed;
});

test('DV-003 · show a portable review separately and quarantine a mismatched visit', async t => {
  const lab = workerFixture(t);
  const review = feature(lab, 'Review the written plan');
  const issue = feature(lab, 'Pick a format');
  lab.invoke(['ticket', 'open', issue.id]);
  const daemon = await lab.start(['--offline']);
  lab.viewer = await connectViewer(lab, daemon);
  const q = lab.invoke(['ticket', 'question', issue.id, '--text', 'Which format?']);
  const path = id => join(lab.knowledge, 'tickets', id, 'ticket.md');
  const change = (id, from, to) => writeFileSync(path(id), readFileSync(path(id), 'utf8').replace(from, to));
  change(review.id, 'status: planned', 'status: awaiting_review');
  change(issue.id, q.visit_id, 'visit-foreign');
  const result = await decisions(lab);
  assert.equal(result.incomplete, true);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].kind, 'review');
  assert.equal(result.items[0].ticket, review.id);
  assert.equal(result.items[0].message, undefined);
  assert.equal(result.items[0].visit, undefined);
  assert.match(result.items[0].revision, /^[0-9a-f]{64}$/);
  assert.equal((await (await daemon.request('/v1/board')).json()).inbox, undefined);
  lab.invoke(['stop']);
  await daemon.closed;
});
