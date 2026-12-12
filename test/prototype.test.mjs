import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cli, command, fixture } from './helpers.mjs';

const create = ['ticket', 'create', '--type', 'prototype', '--branch', 'trial', '--title', 'Prevent repeated button events'];

test('DV-200 · create and reload a manual prototype on trial without changing the source checkout', t => {
  const { run, git, knowledge } = fixture(t);
  const snapshot = () => ({
    refs: git('show-ref'), worktrees: git('worktree', 'list', '--porcelain'),
    status: git('status', '--porcelain', '--untracked-files=all'), branch: git('branch', '--show-current')
  });
  const before = snapshot();
  assert.equal(before.branch, 'main');
  assert.notEqual(git('rev-parse', 'main'), git('rev-parse', 'trial'));
  const ticket = run(create);
  assert.equal(ticket.kind, 'task');
  assert.equal(ticket.type, 'prototype');
  assert.equal(ticket.title, create.at(-1));
  assert.equal(ticket.workflow, 'prototype');
  assert.equal(ticket.workflow_revision, 'prototype@1');
  assert.equal(ticket.stage, 'backlog');
  assert.equal(ticket.target_version, null);
  assert.deepEqual(ticket.source, {
    repository: 'button-lab', remote: null, target_branch: 'trial', work_branch: null, pull_request: null
  });
  assert.deepEqual(snapshot(), before);
  assert.deepEqual(run(['ticket', 'show', ticket.id]), ticket);
  assert.deepEqual(readdirSync(join(knowledge, 'tickets')), [ticket.id]);
  const record = readFileSync(join(knowledge, 'tickets', ticket.id, 'ticket.md'), 'utf8');
  assert.match(record, /^---\n/);
  assert.match(record, /workflow_revision: prototype@1/);
  assert.deepEqual(snapshot(), before);
});

test('DV-200 · separate IDs, literal titles, logical repository ID and an explicit version survive reload', t => {
  const { run, knowledge, repo } = fixture(t);
  mkdirSync(knowledge, { recursive: true });
  writeFileSync(join(knowledge, 'project.yaml'), 'schema_version: 1\nsource: {id: sensor}\n');
  const title = 'Essai --- "on": Δ 日本語 👋 #42';
  const [a, b] = [1, 2].map(() => run([...create.slice(0, -1), title, '--target-version', 'VER-210']));
  assert.notEqual(a.id, b.id);
  assert.equal(a.title, title);
  assert.equal(a.source.repository, 'sensor');
  assert.equal(a.target_version, 'VER-210');
  assert.deepEqual(run(['ticket', 'show', a.id]), a);
  const bytes = readFileSync(join(knowledge, 'tickets', a.id, 'ticket.md'), 'utf8');
  assert.ok(!bytes.includes(repo));
  assert.ok(!bytes.includes(knowledge));
});

test('DV-200 · refuse an implicit, missing or non-branch base and a blank title before writing', t => {
  const { run, git, knowledge } = fixture(t);
  git('tag', 'only-a-tag');
  for (const bad of ['missing', 'only-a-tag', 'main~0', 'trial@{0}', '']) {
    assert.equal(run([...create.slice(0, 5), bad, ...create.slice(6)], 1).code, 'invalidBranch');
  }
  assert.equal(run([...create.slice(0, 4), ...create.slice(6)], 1).code, 'usage');
  assert.equal(run([...create.slice(0, -1), '   '], 1).code, 'invalidTitle');
  assert.equal(run(['ticket', 'show', '../escape'], 1).code, 'invalidId');
  assert.equal(run(['ticket', 'show', 'DV-999'], 1).code, 'missingTicket');
  assert.equal(existsSync(knowledge), false);
});

test('DV-200 · a redirected ticket store never receives a write', t => {
  const { root, knowledge, run } = fixture(t);
  mkdirSync(knowledge, { recursive: true });
  const outside = join(root, 'outside');
  mkdirSync(outside);
  symlinkSync(outside, join(knowledge, 'tickets'), 'junction');
  assert.equal(run(create, 1).code, 'unsafePath');
  assert.deepEqual(readdirSync(outside), []);
});

test('DV-200 · show a ticket from the default embedded root and verify its identity', t => {
  const { repo } = fixture(t);
  const a = JSON.parse(command(repo, process.execPath, [cli, ...create, '--json']).stdout);
  const show = [cli, 'ticket', 'show', a.id];
  const summary = command(repo, process.execPath, show).stdout;
  assert.ok(summary.includes(a.id) && summary.includes('trial') && summary.includes('Unscheduled'));
  const file = join(repo, '.vibe', 'tickets', a.id, 'ticket.md');
  const bytes = readFileSync(file, 'utf8');
  for (const bad of [bytes.replace(a.id, 'DV-999'), bytes.replace('button-lab', 'different'), '---\ninvalid']) {
    writeFileSync(file, bad);
    const result = command(repo, process.execPath, [...show, '--json'], 1);
    assert.equal(JSON.parse(result.stderr).code, 'invalidTicket');
    assert.equal(readFileSync(file, 'utf8'), bad);
  }
});

test('AG-200 · observe the executable and network boundaries during creation and reload', async t => {
  const { repo, knowledge } = fixture(t);
  const actual = childProcess.spawnSync;
  const calls = [];
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  for (const name of ['spawn', 'exec', 'execFile', 'execSync', 'execFileSync', 'fork']) {
    t.mock.method(childProcess, name, () => assert.fail('Unexpected process via ' + name));
  }
  t.mock.method(childProcess, 'spawnSync', (file, args, options) => {
    calls.push(file);
    assert.equal(file, 'git');
    return actual(file, args, options);
  });
  const network = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected network request'));
  syncBuiltinESMExports();
  const { createPrototype, readTicket } = await import('../dist/packages/core/tickets.js');
  const project = { repo, knowledge };
  const ticket = createPrototype(project, { branch: 'trial', title: 'No run' });
  assert.deepEqual(readTicket(project, ticket.id), ticket);
  assert.ok(calls.includes('git'));
  assert.equal(calls.filter(file => ['gh', 'codex', 'claude'].includes(file)).length, 0);
  assert.equal(network.mock.callCount(), 0);
});
