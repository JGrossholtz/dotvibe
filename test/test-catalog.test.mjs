import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { agentic, contract, coverageLab, manual, script, unit } from './coverage.mjs';
import { margins, size } from './trace.mjs';

test('DV-SDD-02 · reopen the native, manual and agentic procedures without executing them', t => {
  const { invoke, inspect, repo, git, root } = coverageLab(t);
  const index = invoke(['test', 'list']);
  assert.deepEqual(index.map(d => d.id), [agentic, manual, unit]);
  const native = inspect(unit);
  assert.equal(native.kind, 'unit');
  assert.equal(native.revision, 1);
  assert.deepEqual(native.requirements, [size]);
  assert.equal(native.source, script);
  assert.deepEqual(native.contracts, [contract]);
  assert.match(native.digest, /^[0-9a-f]{64}$/);
  assert.equal(native.setup, 'Use the metric fixture.');
  assert.deepEqual(inspect(manual).requirements, [margins, size]);
  assert.deepEqual(inspect(manual).steps, ['Print pages one and two.']);
  assert.equal(inspect(agentic).expected, 'Margins stay constant.');
  assert.equal(inspect(agentic).evidence, 'Preview comparison');
  assert.equal(inspect('MISSING-1', 1).code, 'missingTest');
  assert.equal(git('status', '--porcelain'), '');
  assert.ok(!JSON.stringify(index).includes(root));
  writeFileSync(join(repo, script), 'throw Error("new version");\n');
  assert.notEqual(inspect(unit).digest, native.digest);
});

test('REQ-TRC-004 · read existing procedure tables and native Markdown registrations by stable ID', t => {
  const { write, inspect } = coverageLab(t);
  write('tests/manual/legacy.md', [
    '| ID | Requirements | Procedure |', '|---|---|---|',
    '| MT-PRT-009 | ' + size + ', ' + margins + ' | Compare both formats. |',
    '| UT-PRT-008 | ' + size + ' | Verify the conversion. |'
  ].join('\n'));
  write('tests/unit/README.md', [
    '## IT-PRT-008 · Dimensions', '', '[DV-300](../../tickets/DV-300/ticket.md) · ' + size,
    '', 'Read [the native check](../../../' + script + ') without running it.', '',
    '## IT-OTHER-001 · Format', '', margins
  ].join('\n'));
  assert.deepEqual(inspect('MT-PRT-009').steps, ['Compare both formats.']);
  assert.equal(inspect('UT-PRT-008').kind, 'unit');
  const imported = inspect('IT-PRT-008');
  assert.equal(imported.kind, 'integration');
  assert.equal(imported.source, script);
  assert.deepEqual(imported.requirements, [size]);
  assert.equal(imported.title, 'Dimensions');
  assert.ok(!imported.steps.join('').includes('IT-OTHER'));
});

test('DV-239 · reject duplicate registrations, unsafe native paths and links without disclosing file contents', t => {
  const { define, inspect, repo, units, path } = coverageLab(t);
  units({ source: '../private.txt' });
  assert.equal(inspect(unit, 1).code, 'unsafePath');
  units({ source: '.git/config' });
  assert.equal(inspect(unit, 1).code, 'unsafePath');
  if (process.platform !== 'win32') {
    symlinkSync(join(repo, script), join(repo, 'linked'));
    units({ source: 'linked' });
    assert.equal(inspect(unit, 1).code, 'unsafePath');
  }
  units({ source: 'missing.js' });
  assert.equal(inspect(unit).missing_source, true);
  assert.equal(existsSync(path('trace/results')), false);
  units();
  define(unit, { kind: 'manual', revision: 2, requirements: [size], steps: ['Inspect.'], expected: 'OK' });
  assert.equal(inspect(unit, 1).code, 'invalidTest');
});

test('DV-239 · dotvibe can reopen its task, release and experimental cases alongside older procedures', async () => {
  const { testCatalog } = await import('../dist/packages/core/test-catalog.js');
  const tests = testCatalog({ repo: process.cwd(), knowledge: join(process.cwd(), '.vibe') });
  assert.equal(tests.get('AG-239').scope, 'task');
  assert.equal(tests.get('AG-R1').scope, 'release');
  assert.ok([...tests.values()].some(entry => entry.scope === 'experiment'));
  assert.equal(tests.get('IT-TRC-001').kind, 'integration');
  assert.deepEqual(tests.get('IT-BLG-002').requirements, tests.get('AG-232').requirements);
  assert.ok(tests.get('MT-TRC-003').requirements.includes('REQ-TRC-005'));
  assert.equal(tests.get('UT-TRC-001').kind, 'unit');
});
