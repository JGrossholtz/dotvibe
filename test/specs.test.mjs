import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { base, content, leaf, nested, rule, specLab, target } from './specs.mjs';

test('DV-233 · resolve the same IDs after a physical move and a new parent', t => {
  const lab = specLab(t);
  const head = lab.commit();
  const view = lab.spec(['show', rule]);
  assert.equal(view.id, leaf);
  assert.equal(view.number, '1.1');
  assert.equal(view.requirement, rule);
  assert.equal(view.raw, lab.original);
  assert.deepEqual(view.breadcrumb.map(x => x.id), [base, leaf]);
  assert.deepEqual(view.children.map(x => x.id), [nested]);
  assert.equal(lab.spec(['show', 'DV-PRINT-01']).id, base);
  assert.deepEqual(view.requirements.map(x => x.id), [rule, 'REQ-PAPER-002']);
  const before = lab.spec(['list']);
  assert.deepEqual(before.specs.map(d => d.number), ['1', '1.1', '1.1.1', '2']);
  const raw = lab.move();
  const status = lab.git('status', '--porcelain');
  const next = lab.spec(['show', leaf]);
  assert.equal(next.id, view.id);
  assert.equal(next.file, 'docs/specs/print/setup.md');
  assert.equal(next.raw, raw);
  assert.equal(next.revision, 2);
  assert.deepEqual(next.breadcrumb.map(x => x.id), [target, leaf]);
  assert.equal(lab.spec(['show', nested]).number, '2.1.1');
  assert.equal(lab.spec(['show', rule]).file, next.file);
  const match = lab.spec(['list', '--text', 'paper MARGIN']).matches;
  assert.deepEqual(match.map(m => [m.id, m.requirement]), [[leaf, rule]]);
  assert.equal(lab.spec(['list', '--text', 'printable area']).matches[0].requirement, rule);
  assert.equal(lab.spec(['list', '--text', 'Bleed']).matches[0].id, nested);
  assert.equal(lab.spec(['show', 'REQ-FALSE-001'], 1).code, 'missingSpec');
  assert.equal(lab.git('rev-parse', 'HEAD'), head);
  assert.equal(lab.git('status', '--porcelain'), status);
});

test('preview a parent change without edits and reject a cycle with its path', t => {
  const lab = specLab(t);
  const path = join(lab.root, lab.first);
  const bytes = readFileSync(path);
  const valid = lab.spec(['check-parent', leaf, target]);
  assert.deepEqual(valid.breadcrumb.map(x => x.id), [target, leaf]);
  assert.deepEqual(readFileSync(path), bytes);
  for (const root of [leaf, nested]) {
    const denied = lab.spec(['check-parent', leaf, root], 1);
    assert.equal(denied.code, 'specCycle');
    assert.ok(denied.message.includes(root === leaf ? leaf + ' → ' + leaf : leaf + ' → ' + nested + ' → ' + leaf));
  }
  assert.equal(lab.spec(['check-parent', leaf, 'SPEC-NONE-001'], 1).code, 'specParent');
  assert.deepEqual(readFileSync(path), bytes);
  lab.put(lab.first, leaf, nested, 'Paper setup', content());
  assert.equal(lab.spec(['list'], 1).code, 'specCycle');
});

test('reject duplicate owners, invalid metadata and unresolved IDs without scanning through links', t => {
  const lab = specLab(t);
  lab.put('another.md', base, null, 'Impostor');
  assert.equal(lab.spec(['list'], 1).code, 'specDuplicate');
  lab.put('another.md', 'SPEC-SECOND-001', null, 'Conflict', content());
  assert.equal(lab.spec(['show', rule], 1).code, 'specDuplicate');
  lab.put('another.md', 'SPEC-SECOND-001', null, 'Invalid revision', 'Text', 0);
  assert.equal(lab.spec(['list'], 1).code, 'specInvalid');
  lab.put('another.md', 'SPEC-SECOND-001', null, 'Ordinary notes');
  if (process.platform !== 'win32') {
    symlinkSync(lab.knowledge, join(lab.root, 'outside'));
    symlinkSync(join(lab.root, 'paper.md'), join(lab.root, 'shadow.md'));
  }
  assert.equal(lab.spec(['list']).specs.length, 5);
  assert.equal(lab.spec(['show', '../project.yaml'], 1).code, 'missingSpec');
});
