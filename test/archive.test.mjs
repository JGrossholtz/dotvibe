import assert from 'node:assert/strict';
import test from 'node:test';
import { unlinkSync } from 'node:fs';
import { agentic, coverageLab, release, script, unit } from './coverage.mjs';
import { repository } from './trace.mjs';

test('DV-239 · read preexisting native and independent evidence at its original revision without promoting it', t => {
  const { candidate, matrix, save, define, invoke, git } = coverageLab(t);
  const old = 'AG-printer-original';
  const base = { case: agentic, case_revision: 3, run_id: old, result: 'BLOCKED',
    actor: 'Independent acceptance tester', evidence_ids: ['source-baseline'] };
  const path = 'trace/commits/' + repository + '/' + candidate + '.yaml';
  save(path, { repository, commit: candidate, code_revision: candidate, knowledge_revision: candidate,
    test_revision: candidate, author: 'agent:developer', recorded_at: '2026-01-03T00:00:00Z',
    provenance: 'git_trailers', run_id: 'native-paper', test_id: unit, result: 'PASS · 1 native check.',
    environment: { os: 'Linux', node: '22.22.1', private: 'do not export' }, test_source: script,
    agentic: base, reruns: [{ ...base, evidence_ids: ['source-retry'], result: 'PASS', run_id: 'AG-printer-retry', supersedes_run: old }] });
  define(agentic, { kind: 'agentic', revision: 4, title: 'Another layout', requirements: ['REQ-PRT-001'],
    release, setup: 'Check the preview.', steps: ['New instructions.'], expected: 'Valid dimensions.' });
  git('add', '.vibe');
  git('commit', '-qm', 'Retain the original receipt and update the test');
  const current = matrix();
  const native = current.tests.find(c => c.id === unit);
  const archived = current.tests.find(c => c.id === agentic);
  assert.equal(native.status, 'rerun_required');
  assert.equal(native.history[0].source_commit, candidate);
  assert.equal(native.history[0].result, 'PASS');
  assert.equal(archived.status, 'rerun_required');
  assert.ok(archived.reasons.includes('prior_record'));
  assert.deepEqual(archived.history.map(r => [r.case_revision, r.result]), [[3, 'PASS'], [3, 'BLOCKED']]);
  assert.equal(current.summary.validated, 0);
  assert.equal(invoke(['test', 'show', agentic]).revision, 4);
  const historical = invoke(['test', 'show', agentic, '--run', old]);
  assert.equal(historical.definition.revision, 3);
  assert.deepEqual(historical.definition.steps, ['Change the font.', 'Inspect the margins.']);
  assert.deepEqual(historical.evidence_ids, ['source-baseline']);
  assert.equal(historical.environment.os, 'Linux');
  assert.equal(historical.actor, 'Independent acceptance tester');
  assert.ok(!JSON.stringify(historical).includes('do not export'));
  assert.equal(invoke(['test', 'show', unit, '--run', 'native-paper']).definition.source, script);
  assert.equal(invoke(['test', 'show', unit, '--run', old], 1).code, 'missingResult');
});

test('DV-239 · a Git note about an existing receipt is one result and distinct attempts stay visible', t => {
  const { candidate, matrix, save, check, invoke, path } = coverageLab(t);
  const old = check(unit, 'trial-a', 'FAIL');
  const current = check(unit, 'trial-b', 'PASS');
  const dest = 'trace/commits/' + repository + '/' + candidate + '.yaml';
  const base = { repository, commit: candidate, code_revision: candidate, knowledge_revision: candidate,
    test_revision: candidate, author: 'agent:developer', recorded_at: '2026-01-03T00:00:00Z',
    provenance: 'git_trailers', run_id: current.run_id, test_id: unit, result: 'PASS · 1 native check.',
    native_receipt_digest: current.receipt_digest };
  save(dest, base);
  const history = (args = []) => matrix(args).tests.find(test => test.id === unit).history;
  for (const args of [[], ['--target-version', release]]) {
    const rows = history(args);
    assert.deepEqual(rows.map(row => row.run_id), [current.run_id, old.run_id]);
    assert.deepEqual(rows[0].evidence, current.evidence);
    assert.equal(rows[1].result, 'FAIL');
  }
  save(dest, { ...base, result: 'FAIL' });
  assert.equal(history().at(-1).prior_record, true);
  assert.equal(history().at(-1).result, 'FAIL');
  save(dest, { ...base, run_id: 'trial-c' });
  assert.equal(history().at(-1).run_id, 'trial-c');
  save(dest, base);
  unlinkSync(path('trace/results/' + current.run_id + '.yaml'));
  const historical = invoke(['test', 'show', unit, '--run', current.run_id]);
  assert.equal(historical.prior_record, true);
  assert.equal(historical.result, 'PASS');
  assert.equal(history().filter(r => r.run_id === current.run_id).length, 1);
});
