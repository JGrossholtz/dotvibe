import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { unlinkSync } from 'node:fs';
import { isolated } from './transition.mjs';
import { integrationLab } from './integration.mjs';
import { changeTicket } from './pins.mjs';

test('DV-249 · the reviewed local patch spans the selected base and the applied passing commit only', isolated, async t => {
  const lab = await integrationLab(t);
  const main = lab.git('rev-parse', 'main');
  assert.notEqual(main, lab.base);
  const candidate = lab.commit();
  const passed = lab.pass();
  const record = lab.read();
  const view = await lab.request();
  assert.equal(view.stage, 'review');
  const packet = view.integration;
  assert.equal(packet.state, 'review');
  assert.deepEqual(packet.blockers, []);
  assert.equal(packet.target, lab.target);
  assert.equal(packet.base, lab.base);
  assert.equal(packet.candidate, candidate);
  assert.deepEqual(packet.check, passed.transition.check);
  assert.deepEqual(packet.files, ['paper.txt', 'verify.mjs']);
  assert.ok(packet.patch.includes('diff --git a/paper.txt b/paper.txt') && packet.patch.includes('+A4'));
  assert.equal(packet.patch_digest, createHash('sha256').update(packet.patch).digest('hex'));
  assert.match(packet.digest, /^[0-9a-f]{64}$/);
  assert.equal(packet.decision, null);
  assert.doesNotMatch(JSON.stringify(packet), /private message|workspaces\//);
  await lab.restart();
  assert.deepEqual(lab.history().integration, packet);
  assert.deepEqual(lab.read(), record);
  assert.equal(lab.tip(), lab.base);
  assert.equal(lab.git('rev-parse', 'main'), main);
});

test('DV-249 · a pass covering a dirty or ignored input cannot approve committed bytes', isolated, async t => {
  const lab = await integrationLab(t);
  lab.edit('.gitignore', 'verify.mjs\n');
  lab.work('add', '.gitignore', 'paper.txt');
  lab.work('commit', '-qm', 'Exclude a local-only check');
  assert.equal(lab.work('status', '--porcelain'), '');
  lab.pass();
  const { integration } = lab.history();
  assert.equal(integration.state, 'blocked');
  assert.ok(integration.blockers.includes('uncommittedInputs'));
  assert.equal(integration.digest, null);
  assert.equal(lab.tip(), lab.base);
});

test('DV-249 · an edit, replaced governing evidence or uncommitted file blocks the review', isolated, async t => {
  const lab = await integrationLab(t);
  lab.commit();
  lab.pass();
  lab.edit('draft.txt', 'Local note');
  assert.ok(lab.history().integration.blockers.includes('checkStale'));
  unlinkSync(lab.input);
  assert.equal(lab.history().integration.state, 'blocked');
  lab.work('restore', '--', 'paper.txt');
  lab.work('clean', '-f', '--', 'draft.txt');
  changeTicket(lab, { title: 'Review a new goal' });
  assert.ok(lab.history().integration.blockers.includes('checkStale'));
  assert.equal(lab.tip(), lab.base);
});

test('DV-GH-02 · a checked out, symbolic, upstream-backed or moved target is never a free local destination', isolated, async t => {
  const lab = await integrationLab(t);
  const candidate = lab.commit();
  lab.pass();
  const { git, target, base } = lab;
  const ref = 'refs/heads/' + target;
  git('config', 'branch.' + target + '.remote', 'origin');
  assert.ok(lab.history().integration.blockers.includes('remoteGate'));
  git('config', '--unset', 'branch.' + target + '.remote');
  git('branch', 'alias-base', base);
  git('symbolic-ref', ref, 'refs/heads/alias-base');
  assert.ok(lab.history().integration.blockers.includes('targetChanged'));
  assert.equal(git('symbolic-ref', ref), 'refs/heads/alias-base');
  git('update-ref', '--no-deref', ref, base);
  git('update-ref', ref, candidate, base);
  assert.ok(lab.history().integration.blockers.includes('targetChanged'));
  git('update-ref', ref, base, candidate);
  git('switch', '-q', target);
  assert.ok(lab.history().integration.blockers.includes('targetOccupied'));
  assert.equal(git('rev-parse', 'HEAD'), base);
});

test('DV-249 · a hand-edited stage and a matching local head cannot invent an applied test', isolated, async t => {
  const lab = await integrationLab(t);
  lab.commit();
  lab.check();
  changeTicket(lab, { stage: 'review', status: 'awaiting_review' });
  const view = lab.history();
  assert.equal(view.integration.state, 'blocked');
  assert.ok(view.integration.blockers.includes('checkRequired'));
  assert.equal(lab.tip(), lab.base);
});
