import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { parse, stringify } from 'yaml';
import { correctionLoop } from './correction-loop.mjs';
import { isolated, transitionLab } from './transition.mjs';

test('AG-250 · keep both tested revisions and their commands after a late failure in Review', isolated, async t => {
  const { lab, git, old, corrected, initial, visits, failed, passed, fix, review } = await correctionLoop(t);
  assert.notEqual(old, corrected);
  assert.equal(git('rev-parse', corrected + '^'), old);
  assert.deepEqual([failed.exit_code, passed.exit_code], [7, 0]);
  assert.equal(new Set(visits).size, 4);
  const snapshot = () => ({
    refs: git('show-ref'), status: git('status', '--porcelain'), trees: git('worktree', 'list', '--porcelain'),
    ticket: readFileSync(lab.ticket, 'utf8')
  });
  const before = snapshot();
  assert.equal(before.status, '');
  assert.equal(lab.read().stage, 'review');
  assert.equal(lab.read().visit_id, visits[3]);
  await lab.restart();
  const late = lab.propose('failed', failed.run_id);
  assert.equal(late.transition.outcome, 'duplicate');
  assert.equal(late.transition.original, fix.id);
  assert.equal(late.visit_id, visits[3]);
  const view = lab.history();
  const applied = view.attempts.filter(m => m.transition.outcome === 'applied');
  assert.deepEqual(applied.map(m => m.transition.to), ['fix', 'test', 'review']);
  assert.deepEqual(applied.map(m => m.visit_id), visits.slice(0, 3));
  assert.deepEqual(snapshot(), before);

  const folder = join(lab.knowledge, 'tickets', lab.id, 'messages');
  for (const [message, run, visit, oid, result] of [
    [fix, failed, visits[0], old, 'FAIL'], [review, passed, visits[2], corrected, 'PASS']
  ]) {
    const { check, evidence } = message.transition;
    assert.ok(check, 'Keep a readable check receipt on every verified Test exit.');
    assert.equal(check.run_id, run.run_id);
    assert.equal(check.test, 'project.checks');
    assert.equal(check.visit_id, visit);
    assert.equal(check.source_commit, oid);
    assert.equal(check.target_version, initial.target_version);
    assert.equal(check.source_repository, initial.source.repository);
    assert.equal(check.worker, run.worker);
    assert.equal(check.knowledge_revision, run.knowledge_digest);
    assert.equal(check.workspace_digest, message.transition.workspace_digest);
    assert.equal(check.result, result);
    assert.equal(check.exit_code, run.exit_code);
    assert.equal(check.started_at, run.started_at);
    assert.equal(check.finished_at, run.finished_at);
    assert.deepEqual(check.environment, { os: 'linux', arch: process.arch, node: process.versions.node,
      isolation: 'linux-bwrap-read-only' });
    assert.deepEqual(check.command, ['node', '--permission', '--allow-fs-read=/workspace', '--max-old-space-size=128', './verify.mjs']);
    assert.deepEqual(check.command, run.command);
    assert.equal(check.test_revision, hash('sha256', git('show', oid + ':verify.mjs')));
    assert.equal(check.inputs[1].sha256, hash('sha256', git('show', oid + ':paper.txt')));
    assert.deepEqual(check.inputs, run.files);
    assert.equal(evidence[0].sha256, hash('sha256', JSON.stringify(check)));
    const record = parse(readFileSync(join(folder, message.id + '.md'), 'utf8').split(/^---$/m)[1]);
    assert.deepEqual(record.transition.check, check);
    const bytes = JSON.stringify(check);
    for (const hidden of [lab.workspace.path, lab.home, run.revision, run.worktree, 'Letter']) assert.ok(!bytes.includes(hidden));
  }
  assert.equal(late.transition.check.visit_id, visits[0]);
  assert.equal(late.transition.check.source_commit, old);
  assert.equal(view.check, null);
  assert.equal(readdirSync(folder).length, 4);
  await lab.restart();
  assert.deepEqual((await lab.request()).attempts, view.attempts);
  assert.deepEqual(snapshot(), before);
});

test('REQ-TRC-004 · retain a reviewed command and its input digests across changes without recording script output', isolated, async t => {
  const lab = await transitionLab(t);
  const path = join(lab.workspace.path, 'verify.mjs');
  writeFileSync(path, 'console.log("do-not-publish-this-fixture");process.exit(3);');
  const preview = lab.invoke(['ticket', 'run', lab.id]);
  assert.equal(preview.command?.at(-1), './verify.mjs');
  const result = lab.invoke(['ticket', 'run', lab.id, '--authorize', preview.revision], 1);
  const done = lab.propose('failed', result.run_id);
  const receipt = done.transition.check;
  assert.equal(receipt.test_revision, hash('sha256', readFileSync(path)));
  writeFileSync(path, 'process.exit(0)');
  assert.notEqual(hash('sha256', readFileSync(path)), receipt.test_revision);
  const historical = lab.history();
  assert.deepEqual(historical.attempts[0].transition.check, receipt);
  assert.ok(!JSON.stringify(historical).includes('do-not-publish-this-fixture'));
  assert.ok(!JSON.stringify(lab.invoke(['ticket', 'thread', lab.id])).includes(result.revision));
});

test('DV-250 · a credential-like file name cannot enter a portable command receipt', isolated, async t => {
  const lab = await transitionLab(t);
  const marker = 'sk-' + 'synthetic'.repeat(2);
  const path = join(lab.knowledge, 'project.yaml');
  const definition = parse(readFileSync(path, 'utf8'));
  const name = marker + '.txt';
  definition.actions['project.checks'].inputs.push(name);
  writeFileSync(path, stringify(definition));
  writeFileSync(join(lab.workspace.path, name), 'fixture');
  const denied = lab.invoke(['ticket', 'run', lab.id], 1);
  assert.equal(denied.code, 'privateInput');
  assert.ok(!JSON.stringify(denied).includes(marker));
  assert.equal(lab.history().check, null);
});
