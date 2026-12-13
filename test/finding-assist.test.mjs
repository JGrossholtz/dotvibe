import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runnerLab, until } from './runner.mjs';
import { connectViewer, message } from './conversation.mjs';

const linux = { skip: process.platform !== 'linux' || !existsSync('/usr/bin/bwrap') };
const instruction = 'Suggest a requirement for the print preview.';
const observed = 'A4 fits with 15 mm margins.';

async function trial(t, mode, model) {
  const lab = runnerLab(t, mode, model);
  const { id } = lab.invoke(['ticket', 'create', '--type', 'prototype', '--title', 'Trial paper sizes', '--branch', 'main']);
  const workspace = lab.invoke(['ticket', 'open', id]);
  const daemon = await lab.start(['--offline']);
  const note = lab.invoke(['ticket', 'observe', id, '--text', observed]);
  const other = lab.invoke(['ticket', 'observe', id, '--text', 'Other measurement.']);
  const ask = (ids, grant, status = 0, text = instruction) => lab.invoke(['ticket', 'ask', id,
    '--text', text, ...ids.flatMap(key => ['--observation', key]), ...(grant ? ['--authorize', grant] : [])], status);
  const runs = () => lab.invoke(['ticket', 'runs', id]);
  return { ...lab, id, note, other, ask, runs, workspace, daemon, route: '/v1/tickets/' + id + '/turns' };
}

for (const [mode, model] of [['pages', 'gpt-6.3-astra'], ['sol', 'gpt-6.2-sol']]) {
  test('simulated ' + model + ' drafts wording for one explicit selection and never submits or advances', linux, async t => {
    const lab = await trial(t, mode, model);
    const { note, other, id, route } = lab;
    const refs = lab.git('show-ref');
    const before = lab.invoke(['ticket', 'show', id]);
    assert.deepEqual(lab.runs(), []);
    const plan = lab.ask([note.id]);
    assert.equal(plan.reason, 'review_required');
    assert.equal(plan.stage, 'trial');
    assert.equal(plan.profile, 'analyst');
    assert.equal(plan.model, model);
    assert.equal(plan.access, 'read_only_text');
    assert.equal(plan.network, false);
    assert.deepEqual(plan.drafting.observations, [note.id]);
    const preview = JSON.parse(plan.draft_preview);
    assert.equal(preview.request, instruction);
    assert.deepEqual(preview.observations, [{ id: note.id, text: observed, candidate: note.finding.candidate, workspace_state: 'clean' }]);
    assert.ok(!JSON.stringify(plan).includes(other.text) && !JSON.stringify(plan).includes(lab.root));
    assert.deepEqual(lab.runs(), []);
    const viewer = await connectViewer(lab, lab.daemon);
    const body = { observations: [note.id], text: instruction };
    const denied = await viewer(route, message(body, plan.revision, plan.revision));
    assert.equal(denied.status, 403);
    assert.equal(lab.ask([other.id], plan.revision, 1).code, 'reviewChanged');
    assert.deepEqual(lab.runs(), []);
    const launched = lab.ask([note.id], plan.revision);
    const result = await until(lab, launched.run_id);
    assert.equal(result.status, 'completed', result.reason);
    assert.equal(result.model, model);
    assert.equal(result.discussion, undefined);
    assert.equal(result.draft_preview, undefined);
    assert.match(result.output.text, /^## REQ-PRINT-002 — /);
    assert.ok(!JSON.stringify(result).includes(observed) && !JSON.stringify(result).includes(instruction));
    assert.deepEqual(lab.ask([note.id], plan.revision), result);
    assert.equal(lab.ask([other.id], plan.revision, 1).code, 'requestConflict');
    assert.equal(lab.runs().length, 1);
    assert.deepEqual(lab.invoke(['ticket', 'show', id]), before);
    assert.deepEqual(lab.invoke(['ticket', 'thread', id]).messages, [note, other]);
    assert.deepEqual(lab.invoke(['spec', 'proposals', '--ticket', id]).proposals, []);
    assert.equal(lab.git('show-ref'), refs);
  });
}

test('no general trial automation, grant reuse after edits or access to superseded observations', linux, async t => {
  const lab = await trial(t, 'sol', 'gpt-6.2-sol');
  const { id, note, other } = lab;
  assert.equal(lab.ask([], undefined, 1).code, 'turnStage');
  assert.equal(lab.ask([note.id, note.id], undefined, 1).code, 'invalidFinding');
  assert.equal(lab.invoke(['ticket', 'discuss', id, '--turns', '3'], 1).code, 'turnStage');
  const plan = lab.ask([note.id]);
  writeFileSync(join(lab.workspace.path, 'scratch.txt'), 'Do not forward.');
  assert.equal(lab.ask([note.id], plan.revision, 1).code, 'reviewChanged');
  const next = lab.ask([note.id]);
  assert.ok(!JSON.stringify(next).includes('Do not forward.'));
  lab.invoke(['ticket', 'comment', id, '--text', 'Needs 18 mm.', '--corrects', note.id]);
  assert.equal(lab.ask([note.id], next.revision, 1).code, 'invalidFinding');
  lab.invoke(['ticket', 'abandon', id, '--reason', 'End trial']);
  assert.equal(lab.ask([other.id], undefined, 1).code, 'trialRequired');
  assert.deepEqual(lab.runs(), []);
  assert.ok(readFileSync(join(lab.workspace.path, 'scratch.txt'), 'utf8') === 'Do not forward.');
});
