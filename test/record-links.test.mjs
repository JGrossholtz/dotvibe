import assert from 'node:assert/strict';
import test from 'node:test';
import { renameSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { base, leaf, rule } from './specs.mjs';
import { block, documentLab, port, procedure } from './document.mjs';
import { connectViewer } from './conversation.mjs';

test('REQ-DOC-003 · both ends show a single declared relationship and its source', async t => {
  const lab = documentLab(t);
  const a = lab.commit();
  const status = () => [lab.git('status', '--porcelain'), lab.git('show-ref')];
  const before = status();
  const view = lab.related(rule);
  assert.equal(view.record?.kind, 'requirement');
  assert.equal(view.record.parent, leaf);
  assert.equal(view.links.length, 4);
  for (const [origin, relation, source] of [
    [block, 'implements', lab.model], [port, 'expresses', lab.model],
    [lab.ticket, 'changes', 'tickets/' + lab.ticket + '/ticket.md'],
    [procedure, 'verifies', 'tests/manual/' + procedure + '.yaml']
  ]) {
    const link = view.links.find(edge => edge.origin === origin);
    assert.deepEqual([link.relation, link.target, link.source], [relation, rule, source]);
    assert.match(link.revision, /^[a-f0-9]{64}$/);
    const reverse = lab.related(origin);
    assert.deepEqual(reverse.links.filter(edge => edge.target === rule), [link]);
    assert.ok(reverse.records.some(row => row.id === rule && row.title === 'Printable area' && row.direct));
  }
  const daemon = await lab.start(['--offline']);
  const request = await connectViewer(lab, daemon);
  const response = await request('/v1/specs/' + block + '/related');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), lab.related(block));
  assert.equal(lab.git('rev-parse', 'HEAD'), a);
  assert.deepEqual(status(), before);
});

test('MT-DOC-002 · distinguish direct and inherited links while counting shared records once', t => {
  const lab = documentLab(t);
  const sibling = 'SPEC-BIND-001';
  lab.put('binding.md', sibling, base, 'Binding');
  const a = lab.commit('Print changes\n\nSpec: ' + leaf + '\nSpec: ' + sibling + '\nRequirement: ' + rule);
  const own = lab.related(base);
  assert.equal(own.records?.some(r => r.id === block), false);
  assert.equal(own.records.find(r => r.id === port).direct, true);
  const all = lab.related(base, true);
  const press = all.records.filter(r => r.id === block);
  assert.equal(press.length, 1);
  assert.equal(press[0].direct, false);
  assert.deepEqual(press[0].references.sort(), [rule, leaf].sort());
  assert.equal(all.tickets.filter(row => row.id === lab.ticket).length, 1);
  assert.equal(all.tests.filter(row => row.id === procedure).length, 1);
  assert.equal(lab.invoke(['trace', 'links', base]).commits.length, 0);
  assert.deepEqual(lab.invoke(['trace', 'links', base, '--subtree']).commits.map(c => c.oid), [a]);
});

test('unresolved links remain identifiable without reading outside the knowledge tree', t => {
  const lab = documentLab(t);
  lab.architecture.blocks[0].requirements.push('REQ-ABSENT-001');
  lab.save();
  const view = lab.related(block);
  const missing = view.records.find(row => row.id === 'REQ-ABSENT-001');
  assert.equal(missing.missing, true);
  assert.equal(view.links.find(link => link.target === missing.id).source, lab.model);
  const file = join(lab.knowledge, lab.model);
  renameSync(file, file + '.data');
  symlinkSync(file + '.data', file);
  assert.equal(lab.spec(['related', rule], 1).code, 'unsafePath');
});
