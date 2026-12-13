import assert from 'node:assert/strict';
import test from 'node:test';
import { unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { agentic, contract, coverageLab, manual, release, script, unit, untested } from './coverage.mjs';
import { margins, paper, print, size } from './trace.mjs';

const item = (matrix, id) => matrix.tests.find(c => c.id === id);
const rule = (matrix, id) => matrix.requirements.find(r => r.id === id);

test('AG-239 · a current pass becomes stale while failed, not run and uncovered stay distinct', t => {
  const { check, matrix, write, candidate, oid, git } = coverageLab(t);
  check(manual, 'print-broken', 'FAIL');
  check(unit, 'size-pass', 'PASS');
  const before = matrix();
  assert.equal(before.candidate.source_commit, candidate);
  assert.deepEqual(before.summary, { total: 3, linked: 1, covered: 2, validated: 0, exempt: 0 });
  assert.equal(item(before, manual).status, 'fail');
  assert.equal(item(before, unit).status, 'pass');
  assert.equal(item(before, agentic).status, 'not_run');
  assert.equal(rule(before, untested).status, 'no_tests');
  assert.equal(rule(before, size).commits[0].oid, oid);
  assert.deepEqual(rule(before, margins).commits, []);
  assert.ok(rule(before, margins).blockers.includes('not_run'));
  assert.ok(rule(before, size).blockers.includes('fail'));
  assert.deepEqual(before.specs.find(s => s.id === print).summary, before.summary);
  assert.equal(before.specs.find(s => s.id === paper).summary.total, 1);
  assert.equal(before.tests.length, 3, 'one procedure covering two rules is listed once');
  write(contract, 'Interface v2. Use inches.\n');
  const after = matrix();
  assert.equal(item(after, unit).status, 'rerun_required');
  assert.ok(item(after, unit).reasons.includes('contract_changed'));
  assert.equal(item(after, unit).history[0].source_commit, candidate);
  assert.equal(item(after, unit).history[0].result, 'PASS');
  assert.equal(item(after, manual).status, 'fail');
  assert.equal(item(after, agentic).status, 'not_run');
  assert.equal(after.summary.validated, 0);
  git('commit', '--allow-empty', '-qm', 'New candidate');
  const next = matrix();
  assert.equal(item(next, manual).status, 'rerun_required');
  assert.equal(item(next, manual).history[0].result, 'FAIL');
  assert.ok(item(next, manual).reasons.includes('code_changed'));
  assert.equal(item(next, agentic).status, 'not_run');
});

test('IF-05 · distinguish missing, damaged and expired evidence from the original outcome', async t => {
  const { check, runPath, matrix, repo, knowledge, home } = coverageLab(t);
  const a = check(manual, 'manual-failed', 'FAIL');
  const b = check(unit, 'size-pass', 'PASS');
  const { evidenceFor } = await import('../dist/packages/core/coverage.js');
  const later = evidenceFor({ repo, knowledge }, home, {}, [], Date.parse(b.evidence[0].expires_at) + 10);
  assert.equal(item(later, unit).status, 'missing_evidence');
  assert.ok(item(later, unit).reasons.includes('expired'));
  assert.equal(item(later, manual).status, 'fail');
  assert.ok(item(later, manual).reasons.includes('expired'));
  unlinkSync(runPath(a.run_id));
  writeFileSync(runPath(b.run_id, 'proof.txt'), 'Bad size');
  const broken = matrix();
  assert.equal(item(broken, unit).status, 'missing_evidence');
  assert.equal(item(broken, manual).status, 'fail');
  assert.ok(item(broken, manual).reasons.includes('unavailable'));
  assert.equal(item(broken, unit).history[0].result, 'PASS');
  assert.equal(broken.summary.validated, 0);
});

test('REQ-TRC-005 · bind approvals and exemptions to the exact candidate and mandatory results', async t => {
  const { check, matrix, repo, knowledge, home, git } = coverageLab(t);
  for (const id of [manual, unit, agentic]) check(id, 'current-' + id, 'PASS');
  const { evidenceFor } = await import('../dist/packages/core/coverage.js');
  const before = matrix();
  for (const req of [size, margins]) assert.equal(rule(before, req).status, 'awaiting_approval');
  assert.equal(before.summary.validated, 0);
  // Only the internal gate supplies verified decisions. There is no CLI field for declaring approval.
  const decisions = before.requirements.map(r => ({ id: 'decision-' + r.id, actor: 'local:owner',
    kind: r.id === untested ? 'exempt' : 'approve', revision: r.review_revision, reason: 'Reviewed test fixture.' }));
  const approved = () => evidenceFor({ repo, knowledge }, home, {}, decisions);
  assert.equal(approved().summary.validated, 2);
  assert.equal(approved().summary.exempt, 1);
  assert.equal(rule(approved(), untested).status, 'exempt');
  check(unit, 'new-result', 'PASS');
  assert.equal(rule(approved(), size).status, 'awaiting_approval');
  assert.equal(rule(approved(), margins).status, 'validated');
  check(unit, 'new-failure', 'FAIL');
  assert.ok(rule(approved(), size).blockers.includes('fail'));
  assert.equal(item(approved(), unit).history.length, 3);
  writeFileSync(join(repo, 'paper.txt'), 'Unsaved revision\n');
  assert.equal(approved().summary.exempt, 0);
  git('commit', '--allow-empty', '-qm', 'Change the candidate');
  assert.equal(approved().summary.validated, 0);
  assert.equal(approved().summary.exempt, 0);
});

test('MT-TRC-003 · detect edited rules, architecture interfaces and native sources even at the same HEAD', t => {
  const { check, matrix, repo, spec, save } = coverageLab(t);
  const contractFile = 'docs/arch/model/architecture.yaml';
  const edit = version => save(contractFile, { interfaces: [{ id: 'IF-1', version, requirements: [size] }] });
  edit(1);
  check(unit, 'unit-contract', 'PASS');
  assert.equal(item(matrix(), unit).status, 'pass');
  edit(2);
  assert.ok(item(matrix(), unit).reasons.includes('contract_changed'));
  edit(1);
  spec('paper', paper, print, size, 'Use Letter');
  assert.ok(item(matrix(), unit).reasons.includes('requirement_changed'));
  spec('paper', paper, print, size, 'Paper size');
  writeFileSync(join(repo, script), 'New test\n');
  assert.ok(item(matrix(), unit).reasons.includes('test_changed'));
});

test('DV-239 · keep other versions and archived requirements outside the selected rollup', t => {
  const { check, matrix, write } = coverageLab(t);
  check(unit, 'size-pass', 'PASS');
  check(unit, 'size-fail', 'FAIL', 'VER-B');
  const first = matrix(['--target-version', release, '--requirement', size]);
  assert.equal(item(first, unit).status, 'pass');
  assert.equal(item(first, unit).history.length, 1);
  assert.equal(first.summary.total, 1);
  assert.equal(item(first, agentic), undefined);
  const second = matrix(['--target-version', 'VER-B']);
  assert.equal(item(second, unit).status, 'fail');
  assert.equal(item(second, agentic), undefined);
  write('docs/specs/extra.md', '---\nid: SPEC-EXT-001\ntitle: Old\nparent: SPEC-PRT-001\nrevision: 2\nstatus: archived\n---\n## ' +
    untested + ' — Colors\n\nArchived.\n');
  assert.equal(matrix().summary.total, 2);
  assert.equal(matrix(['--requirement', 'UNKNOWN-001'], 1).code, 'missingRequirements');
});
