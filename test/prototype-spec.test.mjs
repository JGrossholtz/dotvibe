import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { parse } from 'yaml';
import { connectViewer, message } from './conversation.mjs';
import { content, leaf, rule } from './specs.mjs';
import { child, title, criterion, behavior, proposalLab } from './prototype-spec.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const header = draft => parse(draft.raw.split('---\n')[1]);

test('preview a new child with exactly one observation, explicit provenance and an untouched parent', async t => {
  const lab = await proposalLab(t);
  const before = lab.git('show-ref');
  const plan = lab.propose();
  assert.equal(plan.ticket, lab.id);
  assert.equal(plan.spec, child);
  assert.equal(plan.base.raw, '');
  assert.equal(plan.base.revision, 0);
  assert.equal(plan.draft.file, 'docs/specs/spec-margins-001.md');
  assert.equal(plan.draft.revision, 1);
  assert.deepEqual(plan.requirements, [{ id: criterion, change: 'added' }]);
  assert.equal(plan.prototype.ticket, lab.id);
  assert.deepEqual(plan.prototype.parent, { id: leaf, revision: 3, file: 'docs/specs/paper.md', sha256: sha(lab.approved) });
  assert.deepEqual(plan.prototype.observations.map(o => [o.id, o.text, o.finding.candidate]), [[lab.a.id, lab.a.text, lab.head]]);
  assert.deepEqual(plan.prototype.artifacts.map(a => [a.id, a.sha256]), [[lab.evidence.id, lab.evidence.sha256]]);
  const origin = { ticket: lab.id, observations: [lab.a.id], artifacts: [lab.evidence.id] };
  assert.deepEqual(header(plan.draft), { id: child, title, parent: leaf, revision: 1, status: 'draft', locale: 'en-US',
    prototype_sources: [origin] });
  assert.ok(plan.draft.raw.endsWith(behavior));
  for (const id of [lab.id, lab.a.id, lab.evidence.id, criterion, leaf, child]) assert.ok(plan.patch.includes(id));
  assert.ok(!JSON.stringify(plan).includes(lab.b.text) && !JSON.stringify(plan).includes(lab.b.id));
  assert.ok(!plan.draft.raw.includes(lab.a.text) && !plan.patch.includes(lab.a.text));
  assert.ok(!JSON.stringify(plan).includes(lab.root));
  const viewer = await connectViewer(lab, lab.daemon());
  const preview = await viewer(lab.route + '/preview', message(lab.input, sha(lab.approved)));
  assert.equal(preview.status, 200);
  assert.deepEqual(await preview.json(), plan);
  assert.equal((await viewer(lab.route + '/preview', message(lab.input, sha('')))).status, 409);
  assert.equal(readFileSync(join(lab.documents.root, lab.documents.first), 'utf8'), lab.approved);
  assert.equal(existsSync(join(lab.knowledge, plan.draft.file)), false);
  assert.equal(existsSync(join(dirname(lab.ticket), 'changes')), false);
  assert.equal(lab.git('show-ref'), before);
});

test('amend a requirement from two findings and preserve the original approved revision', async t => {
  const lab = await proposalLab(t);
  const prototype = { observations: [lab.b.id, lab.a.id], artifacts: [] };
  const plan = lab.propose({ prototype, text: content(15) });
  assert.equal(plan.spec, leaf);
  assert.equal(plan.base.raw, lab.approved);
  assert.equal(plan.draft.revision, 4);
  assert.equal(header(plan.draft).approval, undefined);
  assert.equal(header(plan.draft).status, 'draft');
  assert.deepEqual(plan.requirements, [{ id: rule, change: 'changed' }]);
  assert.deepEqual(plan.prototype.observations.map(o => o.id), prototype.observations);
  assert.deepEqual(plan.prototype.artifacts, []);
  assert.ok(plan.patch.includes(lab.id) && plan.patch.includes('15 mm'));
  assert.doesNotMatch(plan.patch, /faint|clipped/);
  assert.equal(readFileSync(join(lab.documents.root, lab.documents.first), 'utf8'), lab.approved);
});

test('reject ambiguous findings, unrelated evidence and colliding child IDs, paths and requirements', async t => {
  const lab = await proposalLab(t);
  const viewer = await connectViewer(lab, lab.daemon());
  const { prototype, input, route, a, b } = lab;
  const note = lab.cli('comment', ['--text', 'Not an observation.']);
  const other = lab.invoke(['ticket', 'create', '--type', 'prototype', '--title', 'Other trial', '--branch', 'trial']);
  lab.invoke(['ticket', 'open', other.id]);
  const foreign = lab.invoke(['ticket', 'observe', other.id, '--text', 'Other finding']);
  async function reject(updates) {
    const response = await viewer(route + '/preview', message({ ...input, ...updates }, sha(lab.approved)));
    assert.equal(response.status, 409, JSON.stringify(updates));
  }
  for (const fields of [
    { observations: [] }, { observations: [a.id, a.id] }, { observations: [note.id], artifacts: [] },
    { observations: [foreign.id], artifacts: [] }, { observations: [b.id] }, { artifacts: ['art-elsewhere'] },
    { child: { id: leaf, title } }, { child: { id: 'SPEC-../hack', title } }, { child: { id: child, title: '  ' } },
    { observations: [a] }, { extra: 'untrusted' }, { artifacts: [lab.evidence.id, lab.evidence.id] }
  ]) await reject({ prototype: { ...prototype, ...fields } });
  await reject({ text: behavior.replace(criterion, rule) });
  await reject({ text: '# Missing a requirement' });
  await reject({ text: '---\nid: SPEC-OTHER\n---\n' + behavior });
  writeFileSync(join(lab.documents.root, 'SPEC-MARGINS-001.md'), 'Private draft');
  await reject({});
  assert.deepEqual(lab.history(), []);
});

test('retain prior prototype sources in an amendment and reject malformed history', async t => {
  const lab = await proposalLab(t);
  const old = { ticket: 'DV-PREVIOUS', observations: ['msg-original'], artifacts: [] };
  const path = join(lab.documents.root, lab.documents.first);
  const prototype = { observations: [lab.a.id], artifacts: [] };
  writeFileSync(path, lab.approved.replace('status: approved',
    'prototype_sources: [' + JSON.stringify(old) + ']\nstatus: approved'));
  const { draft } = lab.propose({ prototype, text: content(19) });
  assert.deepEqual(header(draft).prototype_sources, [old, { ticket: lab.id, ...prototype }]);
  writeFileSync(path, lab.approved.replace('status: approved', 'prototype_sources: invalid\nstatus: approved'));
  assert.equal(lab.propose({ prototype, text: content(19) }, undefined, undefined, 1).code, 'invalidChange');
});
