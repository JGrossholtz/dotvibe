import assert from 'node:assert/strict';
import test from 'node:test';
import { hash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { approvedLab, block, impact, procedure } from './document.mjs';
import { content, leaf, rule, target } from './specs.mjs';

test('DV-SDD-04 · preview a revision with its reviewed text, impact and declaring sources', t => {
  const lab = approvedLab(t);
  const before = lab.git('status', '--porcelain');
  const { base, draft, patch, revision, ...info } = lab.propose();
  assert.equal(info.ticket, lab.ticket);
  assert.equal(info.spec, leaf);
  assert.equal(info.impact, impact);
  assert.deepEqual(base, { file: 'docs/specs/paper.md', revision: 1, raw: lab.old, sha256: hash('sha256', lab.old) });
  assert.equal(draft.revision, 2);
  assert.equal(draft.sha256, hash('sha256', draft.raw));
  assert.ok(draft.raw.endsWith(lab.body));
  const header = parse(draft.raw.split('---\n')[1]);
  assert.equal(header.id, leaf);
  assert.equal(header.status, 'draft');
  assert.equal(header.approval, undefined);
  assert.deepEqual(header.tags, ['ink', 'paper']);
  assert.deepEqual(info.requirements, [
    { id: rule, change: 'changed' }, { id: 'REQ-PAPER-002', change: 'removed' },
    { id: 'REQ-PAPER-003', change: 'added' }
  ]);
  assert.match(patch, /^-Keep \*\*13 mm/m);
  assert.match(patch, /^\+Keep \*\*17 mm/m);
  assert.match(revision, /^[a-f0-9]{64}$/);
  for (const id of [lab.ticket, block, procedure]) {
    assert.ok(info.links.some(l => l.target === rule && l.origin === id));
  }
  assert.equal(lab.propose().revision, revision);
  assert.notEqual(lab.propose({ impact: 'Adjust printer setup.' }).revision, revision);
  assert.notEqual(lab.propose({ text: content(18) }).revision, revision);
  assert.equal(readFileSync(join(lab.root, lab.first), 'utf8'), lab.old);
  assert.equal(lab.git('rev-parse', 'HEAD'), lab.sha);
  assert.equal(lab.git('status', '--porcelain'), before);
});

test('reject duplicate ownership, ambiguous bodies, missing impact and private proposal content', t => {
  const lab = approvedLab(t);
  const invalid = fields => lab.propose(fields, undefined, 1).code;
  for (const fields of [{ text: content() }, { impact: ' ' }, { text: '' }, { text: lab.old },
    { text: lab.body + '\x1b' }]) assert.equal(invalid(fields), 'invalidChange');
  for (const fields of [{ text: lab.body + 'ghp_abcdefghij' }, { impact: 'Authorization: Bearer synthetic' }]) {
    assert.equal(invalid(fields), 'privateInput');
  }
  assert.equal(invalid({ spec: rule }), 'missingSpec');
  lab.put('zoom.md', target, null, 'Preview', '## REQ-PAPER-003 — Ink density\n\nUse less ink.\n');
  assert.equal(invalid({}), 'specDuplicate');
});
