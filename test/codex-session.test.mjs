import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { runnerLab } from './runner.mjs';
import { codexProgram } from '../dist/packages/core/codex-process.js';
import { startCodex } from '../dist/packages/core/codex.js';

const linux = { skip: process.platform !== 'linux' || !existsSync('/usr/bin/bwrap') };

function drive(lab, resume, verify) {
  const model = 'fixture-a';
  const program = codexProgram(lab, lab.home, model, true);
  const input = JSON.stringify({ mode: resume ? 'resume' : 'fresh', changes: [{ kind: 'answer', text: 'New value' }] });
  const steps = [];
  const task = startCodex({
    program, model, instructions: 'Spec instructions. Ticket instructions.', input, session: { resume, verify }
  }, event => steps.push(event));
  return task.done.then(result => ({ steps, result }));
}

test('DV-227 · persist a thread, resume exactly that thread and keep its private handle out of results', linux, async t => {
  const lab = runnerLab(t);
  let privateId;
  const first = await drive(lab, undefined, handle => { privateId = handle; });
  assert.equal(first.result.status, 'completed');
  assert.equal(first.result.output.kind, 'question');
  assert.deepEqual(first.result.output.suggestions, ['Default', 'Custom']);
  assert.ok(privateId);
  let bound = false;
  const next = await drive(lab, privateId, handle => { bound = handle === privateId; });
  assert.equal(bound, true);
  assert.equal(next.result.output.kind, 'question');
  assert.notEqual(first.result.output.text, next.result.output.text);
  assert.doesNotMatch(JSON.stringify({ first, next }), /private|thread-id/);
  for (const mode of ['foreign', 'expired']) {
    lab.install(mode);
    const failure = await drive(lab, privateId, () => { throw Error('unverified'); });
    assert.equal(failure.result.reason, 'sessionConflict');
    assert.deepEqual(failure.steps, ['connected']);
  }
  lab.install('good');
  const unsafe = await drive(lab, undefined, () => { throw Error('reused'); });
  assert.equal(unsafe.result.reason, 'sessionConflict');
  assert.deepEqual(unsafe.steps, ['connected']);
});

test('DV-227 · reject unstructured, private, oversized and self-approving question results', linux, async t => {
  const lab = runnerLab(t);
  for (const mode of ['private-result', 'overlong', 'unstructured', 'decision']) {
    lab.install(mode);
    const bad = await drive(lab, undefined, () => {});
    assert.equal(bad.result.reason, 'invalidCompletion', mode);
    assert.ok(bad.steps.includes('turn_started'), mode);
    assert.equal(bad.result.output, undefined);
  }
});
