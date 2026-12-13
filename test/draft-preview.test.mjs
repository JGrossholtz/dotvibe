import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { connectViewer, message } from './conversation.mjs';
import { draftLab, repository, target, transport } from './draft.mjs';

test('AT-03 · preview only a committed tree difference on the verified nondefault target', transport, async t => {
  const lab = await draftLab(t);
  const { workspace, work, git, remote, draft } = lab;
  const before = lab.read();
  assert.equal(before.priority, 'P1');
  assert.equal(work('rev-parse', 'HEAD'), remote('rev-parse', target));
  assert.notEqual(workspace.base, remote('rev-parse', 'main'));
  assert.deepEqual(await lab.open(), workspace);
  const trees = git('worktree', 'list', '--porcelain');
  const refs = remote('show-ref');
  const calls = lab.calls();
  for (const change of [() => {}, () => work('commit', '--allow-empty', '-qm', 'Empty'),
    () => writeFileSync(join(workspace.path, 'notes.txt'), 'Not committed')]) {
    change();
    const plan = draft();
    assert.equal(plan.status, 'empty');
    assert.equal(plan.revision, undefined);
    assert.deepEqual(lab.calls(), calls);
  }
  const candidate = lab.commit();
  const plan = draft();
  assert.equal(plan.status, 'ready');
  assert.equal(plan.ticket, lab.id);
  assert.equal(plan.repository, repository);
  assert.equal(plan.remote, 'origin');
  assert.equal(plan.target_branch, target);
  assert.equal(plan.base_oid, workspace.base);
  assert.equal(plan.work_branch, workspace.branch);
  assert.equal(plan.candidate, candidate);
  assert.equal(plan.changed_files, 1);
  assert.equal(plan.account, 'github:64');
  assert.equal(plan.push, true);
  assert.equal(plan.title, 'Prepare release notes');
  assert.equal(plan.body, 'Ticket: ' + lab.id);
  assert.match(plan.revision, /^[a-f0-9]{64}$/);
  assert.deepEqual(draft(), plan);
  assert.ok(!JSON.stringify(plan).includes(lab.root));
  assert.ok(!JSON.stringify(plan).includes('Private text'));
  assert.equal(remote('show-ref'), refs);
  assert.equal(git('worktree', 'list', '--porcelain').replace(candidate, workspace.base), trees);
  assert.deepEqual(lab.read(), before);
  assert.ok(!lab.calls().some(call => call === 'push' || call.startsWith('POST')));
});

test('DV-246 · refuse changed destinations and ambiguous GitHub identities before publication', transport, async t => {
  const lab = await draftLab(t);
  lab.commit();
  const before = lab.remote('show-ref');
  const calls = lab.calls();
  lab.git('remote', 'set-url', '--push', 'origin', 'git@github.com:other/lab.git');
  assert.equal(lab.draft(null, 1).code, 'unverifiedTarget');
  assert.deepEqual(lab.calls(), calls);
  lab.git('config', '--unset', 'remote.origin.pushurl');
  const data = lab.host();
  lab.save({ ...data, repository: { id: 33, full_name: 'other/lab' } });
  assert.equal(lab.draft(null, 1).code, 'unverifiedTarget');
  lab.save({ ...data, offline: true });
  const denied = lab.draft(null, 1);
  assert.equal(denied.code, 'githubUnavailable');
  assert.ok(!JSON.stringify(denied).includes('private host error'));
  assert.equal(lab.remote('show-ref'), before);
  lab.save(data);
  lab.remote('update-ref', 'refs/heads/' + target, lab.git('rev-parse', 'main'));
  assert.equal(lab.draft(null, 1).code, 'unverifiedTarget');
  assert.equal(lab.read().source.pull_request, null);
});

test('DV-246 · manual experiments, viewer grants and an offline worker cannot initiate a remote draft', transport, async t => {
  const lab = await draftLab(t, 'prototype');
  lab.commit();
  const calls = lab.calls();
  assert.equal(lab.draft(null, 1).code, 'manualOnly');
  const viewer = await connectViewer(lab, lab.daemon());
  assert.equal((await viewer(lab.route)).status, 403);
  const fake = 'a'.repeat(64);
  assert.equal((await viewer(lab.route, message({}, fake, fake))).status, 403);
  assert.deepEqual(lab.calls(), calls);
  await lab.restart(['--offline']);
  assert.equal(lab.draft(null, 1).code, 'unverifiedTarget');
  assert.deepEqual(lab.calls(), calls);
  assert.equal(lab.read().stage, 'trial');
  assert.equal(lab.read().source.pull_request, null);
});
