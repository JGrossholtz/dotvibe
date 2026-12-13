import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { agentic, contract, coverageLab, manual, release, script, unit } from './coverage.mjs';
import { paper, repository, size } from './trace.mjs';

test('REQ-TRC-004 · retain a compact exact result and reopen the historical procedure without the report', t => {
  const { root, git, path, candidate, runPath, prepare, report, record, invoke, units } = coverageLab(t);
  const run = 'run-local-1';
  const draft = prepare(unit, run);
  assert.equal(draft.source_repository, repository);
  assert.equal(draft.source_commit, candidate);
  assert.equal(draft.knowledge_revision, candidate);
  assert.equal(draft.case_revision, 1);
  assert.equal(draft.result, 'NOT RUN');
  assert.deepEqual(draft.spec_revisions, { [paper]: 2 });
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(record(unit, run, 1).code, 'invalidResult');
  const actual = report(run, 'PASS');
  const saved = record(unit, run);
  assert.equal(saved.case, unit);
  assert.equal(saved.run_id, run);
  assert.equal(saved.release, release);
  assert.equal(saved.result, 'PASS');
  assert.equal(saved.finished_at_utc, actual.finished_at_utc);
  assert.equal(saved.source_commit, candidate);
  assert.equal(saved.definition.source, script);
  assert.equal(saved.actor, draft.actor);
  assert.ok(saved.environment.os);
  assert.match(saved.evidence[0].sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(saved.requirements, [size]);
  assert.match(saved.inputs.contracts[contract], /^[0-9a-f]{64}$/);
  const file = path('trace/results/' + run + '.yaml');
  const portable = readFileSync(file, 'utf8');
  assert.deepEqual(parse(portable), saved);
  for (const secret of [root, 'Private observation.', 'proof.txt', 'Local observation']) {
    assert.ok(!portable.includes(secret));
  }
  assert.equal(git('status', '--porcelain', '-uall'), '?? .vibe/trace/results/run-local-1.yaml');
  assert.deepEqual(record(unit, run), saved);
  report(run, 'FAIL');
  assert.equal(record(unit, run, 1).code, 'resultConflict');
  assert.equal(readFileSync(file, 'utf8'), portable);
  units({ revision: 2, setup: 'New requirements.' });
  unlinkSync(runPath(run));
  const historical = invoke(['test', 'show', unit, '--run', run]);
  assert.deepEqual(historical, saved);
  assert.equal(historical.definition.setup, 'Use the metric fixture.');
  assert.equal(invoke(['test', 'show', manual, '--run', run], 1).code, 'missingResult');
});

test('DV-239 · reject stale or unbound reports and never upgrade a bare assertion', t => {
  const { candidate, git, path, prepare, report, runPath, record, invoke, write, repo } = coverageLab(t);
  assert.equal(invoke(['test', 'prepare', unit, '--run', '../bad'], 1).code, 'invalidResult');
  prepare(unit, 'drift');
  assert.equal(invoke(['test', 'prepare', unit, '--run', 'drift'], 1).code, 'resultConflict');
  report('drift', 'PASS', { evidence: [] });
  assert.equal(record(unit, 'drift', 1).code, 'invalidResult');
  report('drift', 'PASS', { source_commit: candidate.slice(0, 9) });
  assert.equal(record(unit, 'drift', 1).code, 'invalidResult');
  report('drift', 'PASS', { source_commit: candidate });
  writeFileSync(runPath('drift', 'proof.txt'), 'replacement');
  assert.equal(record(unit, 'drift', 1).code, 'invalidResult');
  report('drift', 'PASS');
  write(contract, 'Interface v2. Use inches.\n');
  assert.equal(record(unit, 'drift', 1).code, 'staleResult');
  assert.equal(existsSync(path('trace/results/drift.yaml')), false);
  prepare(manual, 'other');
  report('other', 'FAIL');
  writeFileSync(join(repo, 'paper.txt'), 'Changed\n');
  assert.equal(record(manual, 'other', 1).code, 'staleResult');
  git('add', 'paper.txt');
  git('commit', '-qm', 'New printing behavior');
  assert.equal(record(manual, 'other', 1).code, 'staleResult');
});

test('AG-239 · allow multiple independent reports without changing the tested inputs', t => {
  const { check, git, runPath, invoke } = coverageLab(t);
  const failure = check(manual, 'manual-first', 'FAIL');
  const pass = check(unit, 'unit-pass', 'PASS');
  assert.equal(pass.source_commit, failure.source_commit);
  assert.equal(pass.inputs.workspace, failure.inputs.workspace);
  assert.equal(failure.result, 'FAIL');
  assert.equal(failure.case_revision, 2);
  assert.equal(failure.definition.steps[0], 'Print pages one and two.');
  assert.equal(failure.requirements.length, 2);
  assert.equal(existsSync(runPath('unit-pass')), true);
  assert.equal(existsSync(runPath(agentic)), false);
  assert.equal(invoke(['test', 'show', manual, '--run', 'manual-first']).result, 'FAIL');
  assert.equal(git('status', '--porcelain', '-uall').split('\n').length, 2);
});

test('DV-239 · a declared receipt size must match the verified payload', t => {
  const { prepare, report, record } = coverageLab(t);
  prepare(unit, 'bad-size');
  const current = report('bad-size', 'PASS');
  report('bad-size', 'PASS', { evidence: [{ ...current.evidence[0], size: 1 }] });
  assert.equal(record(unit, 'bad-size', 1).code, 'invalidResult');
});
