import test from 'node:test';
import assert from 'node:assert/strict';
import { criteria } from '../dist/packages/core/requirements.js';

test('DV-320 · bracketed definitions, legacy rows and unbracketed headings keep their IDs', () => {
  const rules = [...criteria([
    '# [SPEC-TAX-001] Tax', '## [REQ-TAX-001] — Rounding',
    'See [REQ-TAX-002] and [REQ-TAX-001].', '## REQ-TAX-002 — Legacy',
    '## [REQ-TAX-003 — Invalid', '## REQ-TAX-004] — Invalid', '| DV-TAX-01 | M | Text |'
  ].join('\n'))];
  assert.deepEqual(rules.map(r => r.id), ['REQ-TAX-001', 'REQ-TAX-002', 'DV-TAX-01']);
});
