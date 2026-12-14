import assert from 'node:assert/strict';
import test from 'node:test';
import { discussionLab, linux } from './discussion.mjs';
import { agentProject } from './workflow-runner.mjs';

test('DV-314 · apply the first analyst name in the same sample checkout without overwriting a ref', async t => {
  const lab = await agentProject(t);
  const target = lab.git(lab.repo, 'rev-parse', 'main');
  lab.git(lab.repo, 'branch', 'dotvibe/scope-print-options', target);
  const started = await lab.send('start');
  const preparing = lab.git(started.workspace, 'branch', '--show-current');
  assert.match(preparing, /^dotvibe\/improve-the-print/);
  assert.ok(preparing.length <= 30);
  const registration = lab.git(started.workspace, 'rev-parse', '--absolute-git-dir');
  await lab.send('discuss');
  await lab.until(view => view.run.question);
  const chosen = lab.git(started.workspace, 'branch', '--show-current');
  assert.match(chosen, /^dotvibe\/scope-print-[a-f0-9]+$/);
  assert.ok(chosen.length <= 30);
  assert.notEqual(chosen, 'dotvibe/scope-print-options');
  assert.equal(lab.git(lab.repo, 'rev-parse', 'dotvibe/scope-print-options'), target);
  assert.equal(lab.git(started.workspace, 'rev-parse', '--absolute-git-dir'), registration);
  assert.equal(lab.git(started.workspace, 'rev-parse', 'HEAD'), target);
  await lab.restart();
  await lab.send('message', {text: 'Add an optional Proof label.'});
  await lab.until(view => view.changes.length);
  assert.equal((await lab.board()).tickets.find(t => t.id === lab.id).source.work_branch, chosen);
  assert.equal(lab.calls().length, 2);
  assert.equal(lab.calls()[1].resume, true);
});

test('DV-314 · the standard Spec analyst names its branch once and keeps the visit', linux, async t => {
  const lab = await discussionLab(t);
  const before = lab.invoke(['ticket', 'show', lab.id]);
  assert.match(before.source.work_branch, /^dotvibe\/choose-a-paper-size$/);
  lab.start();
  const first = await lab.question();
  const named = lab.invoke(['ticket', 'show', lab.id]);
  assert.equal(named.source.work_branch, 'dotvibe/answer-paper-size');
  assert.equal(lab.invoke(['ticket', 'open', lab.id]).path, lab.workspace.path);
  assert.equal(before.context_id, named.context_id);
  await lab.disconnect();
  await lab.connect();
  await lab.submit(first, 'A4');
  await lab.question(first.pending_question.id);
  assert.deepEqual(lab.inputs().map(input => input.mode), ['fresh', 'resume']);
  assert.equal(lab.invoke(['ticket', 'show', lab.id]).source.work_branch, named.source.work_branch);
});
