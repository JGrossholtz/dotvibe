import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { devNull } from 'node:os';
import { join } from 'node:path';
import { cli, fixture } from './helpers.mjs';

function experiment(t) {
  const { root, repo, knowledge, git, run } = fixture(t);
  const home = join(root, 'worker');
  const { id } = run(['ticket', 'create', '--type', 'prototype', '--branch', 'trial',
    '--title', 'Stop safely', '--target-version', 'VER-001']);
  const args = action => ['ticket', action, id, '--home', home];
  const saved = () => run(['ticket', 'show', id]);
  const open = run(args('open'));
  const close = reason => run([...args('abandon'), '--reason', reason]);
  return { root, repo, knowledge, git, run, args, saved, open, close };
}

test('AG-202 · an exclusive terminal, abandonment and explicit reopen keep all work and decisions', t => {
  const { root, repo, knowledge, git, run, args, saved, open, close } = experiment(t);
  const { path, id, base } = open;
  const control = join(root, 'exercise.cjs');
  writeFileSync(control, [
    "const fs = require('node:fs');",
    "const { spawnSync } = require('node:child_process');",
    "fs.writeFileSync('button.txt', 'scratch');",
    "fs.writeFileSync('notes.txt', 'findings');",
    "fs.mkdirSync('build');",
    "fs.writeFileSync('build/log', 'evidence');",
    'const refusal = ' + JSON.stringify(['run', 'terminal', 'cleanup', 'abandon'].map(action =>
      [cli, ...args(action), '--repo', repo, '--knowledge', knowledge, '--json', '--reason', 'unused'])) +
    ".map(args => JSON.parse(spawnSync(process.execPath, args, {encoding: 'utf8'}).stderr).code);",
    "const {DOTVIBE_TICKET_ID: id, DOTVIBE_BASE_OID: base, DOTVIBE_TICKET_FILE: ticket} = process.env;",
    "console.log(JSON.stringify({id, base, title: fs.readFileSync(ticket, 'utf8').includes('Stop safely'), refusal}));"
  ].join('\n'));
  const before = git('show-ref');
  const shell = spawnSync(process.execPath, [cli, ...args('terminal'), '--repo', repo, '--knowledge', knowledge], {
    cwd: root, encoding: 'utf8', timeout: 15000,
    env: { ...process.env, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1' },
    input: 'node "' + control + '"\nexit\n'
  });
  assert.equal(shell.status, 0, shell.stderr);
  assert.ok(shell.stdout.includes(JSON.stringify({ id, base, title: true, refusal: Array(4).fill('workspaceBusy') })), shell.stdout);
  assert.equal(run(args('run'), 1).code, 'manualOnly');
  const files = ['button.txt', 'notes.txt', 'build/log'];
  const digests = () => files.map(file => createHash('sha256').update(readFileSync(join(path, file))).digest('hex'));
  const state = () => git('-C', path, 'status', '--porcelain', '--ignored');
  const hashes = digests();
  const status = state();
  for (const pattern of [/ M button.txt/, /\?\? notes.txt/, /!! build\//]) assert.match(status, pattern);
  const reason = 'Timing still unstable --- keep the notes.';
  const closed = close(reason);
  assert.equal(closed.id, id);
  assert.equal(closed.stage, 'abandoned');
  assert.equal(closed.status, 'abandoned');
  assert.deepEqual(closed, saved());
  assert.equal(closed.target_version, 'VER-001');
  assert.equal(closed.source.pull_request, null);
  const [decision] = closed.prototype_history;
  assert.equal(decision.reason, reason);
  assert.equal(decision.action, 'abandon');
  assert.match(decision.actor, /^local:.+/);
  assert.equal(new Date(decision.at).toISOString(), decision.at);
  assert.equal(run(args('open'), 1).code, 'abandoned');
  assert.equal(run([...args('cleanup'), '--confirm'], 1).code, 'unsavedWork');
  assert.deepEqual(saved(), closed);
  assert.deepEqual(run(args('reopen')), open);
  const active = saved();
  assert.equal(active.stage, 'trial');
  assert.equal(active.status, 'manual');
  assert.deepEqual(active.prototype_history[0], decision);
  assert.equal(active.prototype_history[1].action, 'reopen');
  assert.deepEqual(run(args('open')), open);
  assert.deepEqual(digests(), hashes);
  assert.equal(state(), status);
  assert.equal(git('show-ref'), before);
  assert.equal(git('status', '--porcelain'), '');
});

test('DV-202 · closing requires a reason and reopening requires an abandoned trial', t => {
  const { run, args, saved, close } = experiment(t);
  const start = saved();
  assert.equal(run([...args('abandon'), '--reason', '  '], 1).code, 'missingReason');
  assert.equal(run(args('reopen'), 1).code, 'notAbandoned');
  assert.equal(run([...args('cleanup'), '--confirm'], 1).code, 'notAbandoned');
  assert.deepEqual(saved(), start);
  close('No benefit');
  assert.equal(run([...args('abandon'), '--reason', 'replace'], 1).code, 'abandoned');
  run(args('reopen'));
  close('Second attempt');
  assert.deepEqual(saved().prototype_history.map(row => row.reason), ['No benefit', undefined, 'Second attempt']);
});

for (const kind of ['ignored', 'untracked', 'staged', 'hidden', 'committed']) {
  test('DV-202 · cleanup preserves ' + kind + ' work in isolation', t => {
    const { run, args, git, open, close } = experiment(t);
    const wt = (...commands) => git('-C', open.path, ...commands);
    let file = 'button.txt';
    if (kind === 'ignored') {
      mkdirSync(join(open.path, 'build'));
      file = 'build/trace';
    }
    if (kind === 'untracked') file = 'trace';
    if (kind === 'hidden') wt('update-index', '--assume-unchanged', file);
    writeFileSync(join(open.path, file), 'retain');
    if (['staged', 'committed'].includes(kind)) wt('add', file);
    if (kind === 'committed') wt('commit', '-qm', 'Unintegrated edit');
    close('Keep this');
    const before = git('worktree', 'list', '--porcelain');
    assert.equal(run([...args('cleanup'), '--confirm'], 1).code, 'unsavedWork');
    assert.equal(git('worktree', 'list', '--porcelain'), before);
    assert.equal(readFileSync(join(open.path, file), 'utf8'), 'retain');
  });
}

test('DV-202 · preview and confirm a clean removal separately, keep the branch and register a new checkout on reopen', t => {
  const { root, run, args, git, open, saved, close } = experiment(t);
  const registry = join(root, 'worker', 'worktrees', open.id + '.json');
  const identity = () => JSON.parse(readFileSync(registry, 'utf8')).worktreeId;
  const old = identity();
  close('Finished');
  assert.equal(run(args('cleanup')).removed, false);
  assert.equal(existsSync(open.path), true);
  assert.equal(run([...args('cleanup'), '--confirm']).removed, true);
  assert.equal(existsSync(open.path), false);
  assert.equal(git('rev-parse', open.branch), open.base);
  assert.equal(saved().stage, 'abandoned');
  assert.deepEqual(run(args('reopen')), open);
  assert.notEqual(identity(), old);
  assert.equal(saved().prototype_history[0].reason, 'Finished');
  assert.equal(git('-C', open.path, 'rev-parse', 'HEAD'), open.base);
});

test('DV-202 · an external Git lock blocks cleanup and preserves the usable registration', t => {
  const { root, run, args, git, open, close } = experiment(t);
  close('Paused');
  const registry = join(root, 'worker', 'worktrees', open.id + '.json');
  const prior = readFileSync(registry, 'utf8');
  git('worktree', 'lock', '--reason', 'Somebody is using this directory', open.path);
  assert.equal(run([...args('cleanup'), '--confirm'], 1).code, 'workspaceBusy');
  assert.equal(readFileSync(registry, 'utf8'), prior);
  git('worktree', 'unlock', open.path);
  assert.deepEqual(run(args('reopen')), open);
});
