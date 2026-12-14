import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from './helpers.mjs';
import { remoteFixture } from './targets.mjs';

const feature = ['ticket', 'create', '--type', 'feature', '--title', 'Support a release branch',
  '--description', 'Use the explicit remote.\n\nShow a warning when unavailable.',
  '--priority', 'P1', '--remote', 'origin', '--branch', 'release', '--target-version', 'VER-003',
  '--assignee', 'local:alex', '--workflow', 'standard-sdd'];
const bug = ['ticket', 'create', '--type', 'bug', '--title', 'Handle lost input', '--priority', 'P0',
  '--remote', 'origin', '--branch', 'main', '--target-version', 'VER-001'];

test('AG-209 · typed cards retain separate Git targets and a missing live ref blocks the selected worktree', t => {
  const lab = fixture(t);
  const { root, run, git, knowledge } = lab;
  const remote = remoteFixture(lab);
  const refs = git('show-ref');
  const a = run(feature);
  const b = run(bug);
  assert.equal(git('show-ref'), refs);
  assert.deepEqual(run(['ticket', 'show', a.id]), a);
  const all = run(['ticket', 'list']);
  for (const [created, type, priority, version, branch] of [
    [a, 'feature', 'P1', 'VER-003', 'release'], [b, 'bug', 'P0', 'VER-001', 'main']
  ]) {
    const saved = all.find(x => x.id === created.id);
    assert.deepEqual(saved, created);
    assert.equal(saved.type, type);
    assert.equal(saved.priority, priority);
    assert.equal(saved.workflow_revision, 'standard-sdd@4');
    assert.equal(saved.target_version, version);
    assert.equal(saved.source.remote, 'origin');
    assert.equal(saved.source.target_branch, branch);
    assert.equal(saved.source.work_branch, null);
  }
  assert.deepEqual(a.assignees, ['local:alex']);
  const record = join(knowledge, 'tickets', a.id, 'ticket.md');
  const content = readFileSync(record, 'utf8');
  assert.match(content, /# Description\n\nUse the explicit remote\.\n\nShow a warning when unavailable\./);
  remote('update-ref', '-d', 'refs/heads/release');
  assert.equal(git('rev-parse', 'origin/release'), git('rev-parse', 'trial'));
  const open = id => ['ticket', 'open', id, '--home', join(root, 'worker')];
  const count = git('worktree', 'list', '--porcelain');
  assert.equal(run(open(a.id), 1).code, 'unverifiedTarget');
  assert.equal(readFileSync(record, 'utf8'), content);
  assert.equal(git('worktree', 'list', '--porcelain'), count);
  assert.equal(git('show-ref'), refs);
  const working = run(open(b.id));
  assert.equal(working.base, remote('rev-parse', 'main'));
  assert.equal(git('-C', working.path, 'rev-parse', 'HEAD'), working.base);
  assert.equal(working.branch, 'dotvibe/handle-lost-input');
  assert.deepEqual(run(open(b.id)), working);
  assert.equal(run(['ticket', 'show', b.id]).stage, 'spec');
  assert.equal(run(['ticket', 'show', b.id]).source.pull_request, null);
  assert.equal(git('status', '--porcelain'), '');
});

test('DV-209 · reject an implicit type, incompatible route, unknown priority, remote and branch before creating files', t => {
  const lab = fixture(t);
  const { run } = lab;
  remoteFixture(lab);
  for (const [flag, bad] of [['--type', 'unknown'], ['--priority', 'P4'], ['--workflow', 'prototype'],
    ['--remote', 'another'], ['--branch', 'missing'], ['--branch', 'HEAD'], ['--assignee', '   ']]) {
    const input = [...feature];
    input[input.indexOf(flag) + 1] = bad;
    run(input, 1);
  }
  run(['ticket', 'create', '--title', 'Undefined kind', '--branch', 'main'], 1);
  assert.deepEqual(run(['ticket', 'list']), []);
});

test('DV-209 · target movement and remote reassignment cannot reuse a workspace silently', t => {
  const lab = fixture(t);
  const { run, git, root } = lab;
  const remote = remoteFixture(lab);
  const a = run(feature);
  const open = ['ticket', 'open', a.id, '--home', join(root, 'worker')];
  remote('update-ref', 'refs/heads/release', git('rev-parse', 'main'));
  assert.equal(run(open, 1).code, 'unverifiedTarget');
  remote('update-ref', 'refs/heads/release', git('rev-parse', 'trial'));
  const folder = run(open);
  git('remote', 'set-url', 'origin', join(root, 'unavailable.git'));
  assert.equal(run(open, 1).code, 'unverifiedTarget');
  assert.equal(git('-C', folder.path, 'rev-parse', 'HEAD'), folder.base);
});

test('DV-209 · local documentation tasks work without a remote', t => {
  const { run, root, git } = fixture(t);
  const ticket = run(['ticket', 'create', '--type', 'documentation', '--title', 'Explain input modes', '--branch', 'trial']);
  assert.equal(ticket.priority, 'P2');
  assert.equal(ticket.source.remote, null);
  assert.equal(ticket.target_version, null);
  const opened = run(['ticket', 'open', ticket.id, '--home', join(root, 'worker')]);
  assert.equal(opened.base, git('rev-parse', 'trial'));
});

test('DV-TKT-06 · reassigning an alias to another repository with identical refs needs reconciliation', t => {
  const lab = fixture(t);
  const { root, run, git } = lab;
  remoteFixture(lab);
  const other = join(root, 'same-commits.git');
  git('clone', '--bare', '--local', join(root, 'remote.git'), other);
  const opened = run(feature);
  const pending = run(feature);
  const open = id => ['ticket', 'open', id, '--home', join(root, 'worker')];
  const checkout = run(open(opened.id));
  const trees = git('worktree', 'list', '--porcelain');
  const refs = git('show-ref');
  git('remote', 'set-url', 'origin', other);
  for (const id of [opened.id, pending.id]) assert.equal(run(open(id), 1).code, 'unverifiedTarget');
  assert.equal(git('worktree', 'list', '--porcelain'), trees);
  assert.equal(git('show-ref'), refs);
  assert.equal(run(['ticket', 'show', pending.id]).stage, 'backlog');
  git('remote', 'set-url', 'origin', join(root, 'remote.git'));
  assert.deepEqual(run(open(opened.id)), checkout);
  git('remote', 'set-url', '--push', 'origin', other);
  assert.equal(run(open(opened.id), 1).code, 'unverifiedTarget');
  assert.ok(!JSON.stringify(run(['ticket', 'show', opened.id])).includes(root));
});

test('DV-246 · the checkout binding protects the original destination even after editing the ticket', t => {
  const lab = fixture(t);
  const { root, run, git, knowledge } = lab;
  remoteFixture(lab);
  const a = run(feature);
  const open = ['ticket', 'open', a.id, '--home', join(root, 'worker')];
  const checkout = run(open);
  const other = join(root, 'mirror.git');
  git('clone', '--bare', '--local', join(root, 'remote.git'), other);
  git('remote', 'set-url', 'origin', other);
  const b = run(feature);
  assert.notEqual(a.source.remote_fingerprint, b.source.remote_fingerprint);
  const path = join(knowledge, 'tickets', a.id, 'ticket.md');
  writeFileSync(path, readFileSync(path, 'utf8').replace(a.source.remote_fingerprint, b.source.remote_fingerprint));
  assert.equal(run(open, 1).code, 'workspaceMismatch');
  assert.equal(git('-C', checkout.path, 'rev-parse', 'HEAD'), checkout.base);
});

test('DV-246 · an explicit offline open never contacts a remote or starts a workspace', t => {
  const lab = fixture(t);
  const { root, run, git } = lab;
  remoteFixture(lab);
  const a = run(feature);
  const before = git('worktree', 'list', '--porcelain');
  assert.equal(run(['ticket', 'open', a.id, '--home', join(root, 'worker'), '--offline'], 1).code, 'unverifiedTarget');
  assert.equal(git('worktree', 'list', '--porcelain'), before);
  assert.deepEqual(run(['ticket', 'show', a.id]), a);
});
