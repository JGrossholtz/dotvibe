import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { message } from './conversation.mjs';
import { draftLab, transport } from './draft.mjs';

const effects = lab => lab.calls().filter(call => call === 'push' || call.startsWith('POST'));

test('AG-246 · an abrupt worker exit and a delayed list response never resend the draft', transport, async t => {
  const lab = await draftLab(t);
  lab.commit();
  const { revision } = lab.draft();
  lab.save({ ...lab.host(), hold: true });
  const result = lab.daemon().request(lab.route, { ...message({}, revision, revision),
    signal: AbortSignal.timeout(20000) }).then(response => response.status, () => 'interrupted');
  const end = Date.now() + 18000;
  while (!existsSync(join(lab.root, 'held')) && Date.now() < end) await delay(25);
  assert.ok(existsSync(join(lab.root, 'held')));
  assert.equal((await lab.daemon().request('/v1/status')).status, 200);
  await lab.restart();
  assert.equal(await result, 'interrupted');
  const accepted = lab.host();
  assert.equal(accepted.pulls.length, 1);
  lab.save({ ...accepted, hide: true });
  assert.equal(lab.draft(revision, 1).code, 'draftUncertain');
  assert.equal(lab.draft(null, 1).code, 'draftUncertain');
  assert.equal(lab.read().source.pull_request, null);
  lab.save(accepted);
  assert.equal(lab.draft(revision).pull_request, 31);
  assert.deepEqual(effects(lab), ['push', 'POST repos/sample/lab/pulls']);
});

test('DV-246 · a concurrent branch creation wins even if a normal push could fast-forward it', transport, async t => {
  const lab = await draftLab(t);
  lab.commit();
  const { revision } = lab.draft();
  writeFileSync(join(lab.root, 'race'), lab.workspace.branch);
  assert.equal(lab.draft(revision, 1).code, 'unverifiedTarget');
  assert.equal(lab.remote('rev-parse', lab.workspace.branch), lab.remote('rev-parse', 'main'));
  assert.equal(lab.read().source.pull_request, null);
  assert.deepEqual(effects(lab), ['push']);
});

test('DV-TKT-06 · a changed GitHub repository ID after the push blocks the POST', transport, async t => {
  const lab = await draftLab(t);
  lab.commit();
  const { revision } = lab.draft();
  lab.save({ ...lab.host(), replace: true });
  const failed = lab.draft(revision, 1);
  assert.deepEqual(effects(lab), ['push']);
  assert.equal(failed.code, 'draftChanged');
  assert.equal(lab.read().source.pull_request, null);
});

test('DV-TKT-06 · authorization to reuse a branch cannot recreate a deleted ref on retry', transport, async t => {
  const lab = await draftLab(t);
  const sha = lab.commit();
  lab.work('push', '--quiet', join(lab.root, 'bare.git'), sha + ':refs/heads/' + lab.workspace.branch);
  const before = lab.draft();
  assert.equal(before.push, false);
  lab.save({ ...lab.host(), drop: lab.workspace.branch });
  assert.equal(lab.draft(before.revision, 1).code, 'unverifiedTarget');
  assert.equal(lab.draft(before.revision, 1).code, 'draftChanged');
  assert.deepEqual(effects(lab), []);
  assert.equal(lab.read().source.pull_request, null);
});
