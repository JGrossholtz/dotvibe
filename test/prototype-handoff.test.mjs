import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { choosePaper } from './prepare.mjs';
import { message } from './conversation.mjs';
import { file, both } from './selection.mjs';
import { isolated } from './transition.mjs';

function confirm(view) {
  return { action: 'handoff', candidate: view.preparation.candidate, workflow: view.handoff.revision };
}

test('only an explicit viewer selection moves this prototype into a fresh specification visit', isolated, async t => {
  const lab = await choosePaper(t);
  writeFileSync(join(lab.trial.path, 'memo'), 'keep my notes');
  const note = lab.cli('comment', ['--text', 'Keep the paper change.']);
  const from = lab.cli('show');
  lab.prepare();
  const result = lab.cli('run', ['--authorize', lab.cli('run').revision]);
  const source = lab.view();
  assert.equal(source.handoff.revision, 'standard-sdd@4');
  assert.deepEqual(source.handoff.stages, ['spec', 'design', 'dev', 'test', 'review', 'validation', 'merge']);
  assert.deepEqual(source.handoff.recheck, source.review.required);
  const body = confirm(source);
  const denied = await lab.daemon().request(lab.route, message(body, source.revision));
  assert.equal(denied.status, 409);
  assert.equal((await denied.json()).code, 'humanRequired');
  assert.equal(lab.cli('show').workflow, 'prototype');
  const saved = await lab.request(body, source.revision, 'adopt');
  assert.equal(saved.stage, 'spec');
  assert.equal(saved.candidate, body.candidate);
  const ticket = lab.cli('show');
  assert.equal(ticket.id, from.id);
  assert.equal(ticket.type, 'prototype');
  assert.equal(ticket.workflow, 'standard-sdd');
  assert.equal(ticket.workflow_revision, body.workflow);
  assert.equal(ticket.status, 'awaiting_review');
  assert.equal(ticket.source.base_oid, source.preparation.base);
  assert.equal(ticket.source.work_branch, source.preparation.branch);
  assert.equal(ticket.prototype_handoff.actor, 'local:owner');
  assert.equal(ticket.prototype_handoff.from, from.workflow_revision);
  assert.equal(ticket.prototype_handoff.candidate, body.candidate);
  assert.equal(ticket.prototype_handoff.selection, source.selection.id);
  assert.deepEqual(ticket.prototype_handoff.source, from.source);
  assert.ok(ticket.visit_id && ticket.context_id);
  assert.ok(!readFileSync(lab.ticket, 'utf8').includes(lab.root));
  await lab.restart();
  assert.deepEqual(await lab.request(body, source.revision, 'adopt'), saved);
  assert.equal(lab.cli('show').visit_id, ticket.visit_id);
  assert.equal(lab.cli('thread').messages.find(m => m.id === note.id).text, 'Keep the paper change.');
  const folder = lab.cli('open');
  assert.equal(folder.path, source.preparation.path);
  assert.equal(folder.trial_path, lab.trial.path);
  assert.equal(readFileSync(join(folder.trial_path, file), 'utf8'), both);
  assert.equal(readFileSync(join(folder.trial_path, 'memo'), 'utf8'), 'keep my notes');
  const history = lab.cli('transitions');
  assert.equal(history.stage, 'spec');
  assert.equal(history.check, null);
  assert.equal(history.approval, null);
  assert.equal(history.candidate_revision, result.candidate);
  assert.equal(lab.cli('complete-stage', ['--result', 'approved'], 1).transition.outcome, 'blocked');
  assert.equal(lab.cli('run', [], 1).code, 'actionStage');
  assert.equal(lab.git('rev-parse', 'trial'), lab.trial.base);
});

test('a revised workflow, target or candidate requires another preview and invalid destinations stay closed', async t => {
  const lab = await choosePaper(t);
  lab.prepare();
  const view = lab.view();
  const body = confirm(view);
  for (const fields of [{ candidate: lab.head }, { workflow: 'standard-sdd@99' }, { approved: true }]) {
    await lab.request({ ...body, ...fields }, view.revision, undefined, 400);
  }
  const path = join(lab.knowledge, 'workflow.yaml');
  const original = readFileSync(path, 'utf8');
  const next = parse(original);
  next.version++;
  writeFileSync(path, stringify(next));
  assert.equal((await lab.request(body, view.revision, undefined, 409)).code, 'selectionChanged');
  assert.equal(lab.view().handoff.revision, 'standard-sdd@5');
  next.stages.find(s => s.id === 'review').transitions.ready = 'merge';
  writeFileSync(path, stringify(next));
  assert.equal(lab.view().handoff, null);
  writeFileSync(path, original);
  writeFileSync(join(view.preparation.path, file), 'partial edit');
  assert.equal((await lab.request(body, view.revision, undefined, 409)).code, 'selectionChanged');
  assert.equal(lab.view().handoff, null);
  lab.move();
  assert.equal(lab.view().handoff, null);
  assert.equal(lab.cli('show').workflow, 'prototype');
});
