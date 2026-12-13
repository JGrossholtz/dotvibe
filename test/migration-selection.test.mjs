import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { message } from './conversation.mjs';
import { connectMigration } from './migration.mjs';
import { selectionLab, both, file, paper } from './selection.mjs';
import { changeTicket } from './pins.mjs';

async function diverted(t, policy, linked = false) {
  const lab = await selectionLab(t, { type: 'bug', policy });
  if (linked) changeTicket(lab, { source: { ...lab.cli('show').source, pull_request: 44 } });
  const initial = lab.cli('show');
  const view = await connectMigration(lab, lab.daemon());
  await view.control.request({ action: 'pause' }, await view.control.check());
  await view.submit(await view.read());
  const selection = lab.view();
  lab.cli('select', ['--revision', selection.revision, '--hunk', selection.hunks[0].id]);
  lab.cli('prepare-integration', ['--revision', lab.view().revision]);
  return { lab, initial };
}

test('DV-205 · returning only a selected part of a bug keeps its original workflow snapshot', async t => {
  const { lab, initial } = await diverted(t);
  const workflow = join(lab.knowledge, 'workflow.yaml');
  const flow = parse(readFileSync(workflow, 'utf8'));
  flow.version++;
  writeFileSync(workflow, stringify(flow));
  const review = lab.view();
  assert.equal(review.handoff.revision, initial.workflow_revision);
  const { candidate } = review.preparation;
  const approve = { action: 'handoff', candidate, workflow: review.handoff.revision };
  const receipt = await lab.request(approve, review.revision, 'selected');
  assert.equal(receipt.stage, 'spec');
  await lab.restart();
  assert.deepEqual(await lab.request(approve, review.revision, 'selected'), receipt);
  const current = lab.cli('show');
  assert.equal(current.type, 'bug');
  assert.equal(current.prototype_origin, null);
  assert.equal(current.workflow_snapshot, initial.workflow_snapshot);
  assert.equal(current.workflow_revision, initial.workflow_revision);
  assert.notEqual(current.visit_id, initial.visit_id);
  assert.equal(current.prototype_handoff.source.work_branch, lab.trial.branch);
  const opened = lab.cli('open');
  assert.equal(opened.trial_path, lab.trial.path);
  assert.equal(readFileSync(join(opened.trial_path, file), 'utf8'), both);
  assert.equal(readFileSync(join(opened.path, file), 'utf8'), paper);
  assert.equal(lab.git('rev-parse', 'trial'), lab.trial.base);
  const stage = lab.cli('transitions');
  assert.equal(stage.stage, 'spec');
  assert.equal(stage.approval, null);
  assert.equal(stage.check, null);
});

test('DV-205 · a prepared branch cannot substitute an unverified origin', async t => {
  const { lab } = await diverted(t);
  const previous = lab.cli('show');
  changeTicket(lab, { prototype_origin: { ...previous.prototype_origin, stage: 'validation' } });
  assert.equal(lab.view(1).code, 'workflowSnapshot');
  assert.equal(lab.cli('show').workflow, 'prototype');
  assert.equal(lab.git('rev-parse', 'trial'), lab.trial.base);
});

test('DV-205 · returning a selection spends the same transition budget as a direct return', async t => {
  const { lab } = await diverted(t, { max_attempts_per_stage: 3, max_total_transitions: 3 });
  const plan = lab.view();
  await lab.request({ action: 'handoff', candidate: plan.preparation.candidate, workflow: plan.handoff.revision }, plan.revision);
  changeTicket(lab, { stage: 'dev', status: 'awaiting_review' });
  const route = '/v1/tickets/' + lab.id + '/transition-requests';
  const client = lab.daemon().request;
  const { revision } = await (await client(route)).json();
  const response = await client(route, message({ result: 'completed', reason: 'Existing changes.' }, revision));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).transition.code, 'transitionLimit');
});

test('MT-PROTO-006 · a linked PR stays on its original branch and cannot follow a selection', async t => {
  const { lab, initial: { source } } = await diverted(t, undefined, true);
  const selected = lab.view();
  assert.equal(selected.handoff, null);
  lab.cli('return-trial', ['--revision', selected.revision]);
  const view = await connectMigration(lab, lab.daemon());
  await view.submit(await view.read());
  assert.deepEqual(lab.cli('show').source, source);
  assert.deepEqual(lab.cli('open'), lab.trial);
  assert.deepEqual(lab.cli('runs'), []);
});
