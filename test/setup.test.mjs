import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { devNull } from 'node:os';
import { delimiter, join } from 'node:path';
import { parse } from 'yaml';
import { cli, fixture } from './helpers.mjs';

const posix = { skip: process.platform === 'win32' && 'Uses a disposable POSIX tool path' };
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');

function setup(t) {
  const { root, repo, git } = fixture(t);
  const home = join(root, 'user');
  const knowledge = join(repo, '.vibe');
  const bin = join(root, 'bin');
  mkdirSync(bin);
  mkdirSync(home);
  const env = {
    PATH: bin, HOME: home, USERPROFILE: home, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1',
    DOTVIBE_HOME: join(home, 'worker'), SystemRoot: process.env.SystemRoot
  };
  const gitBin = process.platform === 'win32' ? 'git.exe' : 'git';
  const gitPath = process.env.PATH.split(delimiter).map(dir => join(dir, gitBin)).find(existsSync);
  if (process.platform !== 'win32') symlinkSync(gitPath, join(bin, 'git'));
  else env.PATH = process.env.PATH;
  const tool = (id, body) => writeFileSync(join(bin, id), '#!/bin/sh\n' + body + '\n', {mode: 0o755});
  const run = (args, expected = 0) => {
    const p = spawnSync(process.execPath, [cli, ...args, '--json'], { cwd: repo, env, encoding: 'utf8', timeout: 15000 });
    assert.ifError(p.error);
    assert.equal(p.status, expected, p.stderr || p.stdout);
    return JSON.parse(p.stdout || p.stderr);
  };
  return { root, repo, home, git, knowledge, tool, run, env };
}

test('AG-206 · preview before writing, decline a missing runner and keep custom files on repeat setup', posix, t => {
  const { repo, home, knowledge, git, tool, run } = setup(t);
  tool('codex', 'if [ "$1" = "--version" ]; then echo "codex-cli 1.2.3"; else echo attempted >> "$HOME/requests"; fi');
  tool('npm', 'echo attempted >> "$HOME/requests"');
  git('remote', 'add', 'origin', 'https://reader:fixture-private@github.com/sample/repo.git');
  git('update-ref', 'refs/remotes/origin/trial', git('rev-parse', 'trial'));
  git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/trial');
  const before = git('show-ref');
  const preview = run(['init']);
  assert.equal(preview.action, 'preview');
  assert.equal(preview.repository, repo);
  assert.equal(preview.remote, 'origin');
  assert.equal(preview.default_branch, 'trial');
  assert.equal(preview.platform, process.platform);
  assert.equal(preview.knowledge, knowledge);
  assert.ok(preview.files.some(f => f.path === 'project.yaml' && f.action === 'create'));
  const check = (d, code) => d.checks.find(c => c.code === code);
  assert.equal(check(preview, 'tool.claude').status, 'warning');
  assert.match(check(preview, 'tool.claude').install, /@anthropic-ai\/claude-code/);
  assert.equal(check(preview, 'tool.codex').version, '1.2.3');
  assert.equal(existsSync(knowledge), false);
  assert.equal(git('status', '--porcelain'), '');
  const applied = run(['init', '--apply']);
  assert.equal(applied.action, 'applied');
  const path = join(knowledge, 'project.yaml');
  const manifest = parse(readFileSync(path, 'utf8'));
  assert.equal(manifest.source.default_branch, 'trial');
  assert.equal(manifest.storage, 'embedded');
  assert.equal(manifest.automation_enabled, false);
  assert.ok(!JSON.stringify({ preview, applied, manifest }).includes('fixture-private'));
  assert.ok(!JSON.stringify(manifest).includes(home));
  writeFileSync(path, readFileSync(path, 'utf8') + '\ncustom: keep\n');
  writeFileSync(join(knowledge, 'AGENTS.md'), 'Use the local style guide.\n');
  const files = applied.files.map(f => join(knowledge, f.path));
  const baseline = files.map(hash);
  assert.ok(run(['init', '--apply']).files.every(f => f.action === 'preserve'));
  assert.deepEqual(files.map(hash), baseline);
  assert.equal(git('show-ref'), before);
  const report = run(['doctor']);
  assert.equal(report.ok, true);
  assert.equal(check(report, 'tool.git').status, 'ok');
  assert.equal(check(report, 'tool.claude').status, 'warning');
  assert.equal(check(report, 'tool.codex').status, 'ok');
  assert.equal(check(report, 'auth.codex').status, 'warning');
  assert.equal(check(report, 'auth.github').status, 'warning');
  assert.equal(check(report, 'model.codex').status, 'warning');
  assert.equal(existsSync(join(home, 'requests')), false);
  assert.deepEqual(files.map(hash), baseline);
  assert.equal(run(['ticket', 'create', '--type', 'prototype', '--branch', 'trial', '--title', 'Offline']).stage, 'backlog');
});

test('DV-206 · resolve the Git root from a subfolder and diagnose missing or malformed project metadata', t => {
  const { repo, knowledge, run } = setup(t);
  const folder = join(repo, 'src');
  mkdirSync(folder);
  const report = run(['doctor', '--repo', folder], 1);
  assert.equal(report.ok, false);
  assert.ok(report.checks.some(c => c.code === 'project.manifest' && c.status === 'error'));
  assert.equal(report.repository, repo);
  assert.equal(report.default_branch, 'main');
  assert.equal(existsSync(knowledge), false);
  const plan = run(['init', '--repo', folder, '--branch', 'trial', '--apply']);
  assert.equal(plan.default_branch, 'trial');
  assert.equal(run(['init']).default_branch, 'trial');
  const path = join(knowledge, 'project.yaml');
  writeFileSync(path, 'not: [synthetic-sensitive\n');
  const broken = run(['init', '--apply'], 1);
  assert.equal(broken.ok, false);
  assert.ok(!JSON.stringify(broken).includes('synthetic-sensitive'));
  assert.equal(readFileSync(path, 'utf8'), 'not: [synthetic-sensitive\n');
});

test('DV-206 · explicit authentication checks discard all tool output except recognized versions', posix, t => {
  const { run, tool, home } = setup(t);
  for (const id of ['gh', 'codex', 'claude']) {
    tool(id, 'if [ "$1" = "--version" ]; then echo "v2.0.0 private-marker"; exit 0; fi\n' +
      'echo "$@" >> "$HOME/probes"\necho private-marker\necho private-marker >&2\nexit ' + (id === 'claude' ? 1 : 0));
  }
  run(['init', '--apply']);
  assert.equal(existsSync(join(home, 'probes')), false);
  const report = run(['doctor', '--check-auth']);
  assert.ok(!JSON.stringify(report).includes('private-marker'));
  assert.deepEqual(readFileSync(join(home, 'probes'), 'utf8').trim().split('\n').sort(), [
    'auth status', 'auth status --hostname github.com --active --no-refresh', 'login status'
  ]);
  assert.equal(report.checks.find(c => c.code === 'auth.claude').status, 'warning');
  assert.equal(report.checks.find(c => c.code === 'auth.codex').status, 'ok');
  assert.equal(report.checks.find(c => c.code === 'auth.github').status, 'ok');
});

test('DV-206 · allow a named missing runner only on explicit installation consent', posix, t => {
  const { run, tool, home } = setup(t);
  const file = join(home, 'install');
  tool('npm', 'echo "$@" >> "$HOME/install"\nexit 1');
  run(['init', '--install', 'codex'], 1);
  run(['init', '--apply', '--install', 'something-else'], 1);
  run(['doctor', '--install', 'codex', '--apply'], 1);
  assert.equal(existsSync(file), false);
  const report = run(['init', '--apply', '--install', 'codex'], 1);
  assert.equal(readFileSync(file, 'utf8').trim(), 'install --global @openai/codex');
  assert.equal(report.checks.find(c => c.code === 'install.codex').status, 'error');
  assert.equal(run(['doctor']).ok, true);
});

test('DV-206 · a redirected project file or private root in the project prevents writes', posix, t => {
  const { root, repo, knowledge, run } = setup(t);
  const report = run(['init', '--apply', '--home', join(repo, 'unsafe')], 1);
  assert.equal(report.ok, false);
  assert.equal(existsSync(knowledge), false);
  mkdirSync(knowledge);
  symlinkSync(join(root, 'other'), join(knowledge, 'AGENTS.md'));
  run(['init', '--apply'], 1);
  assert.equal(existsSync(join(knowledge, 'project.yaml')), false);
  assert.equal(existsSync(join(root, 'other')), false);
});

test('DV-206 · check repository read access and model selection independently of credentials and inference', posix, t => {
  const { run, git, tool, home, knowledge } = setup(t);
  git('remote', 'add', 'origin', 'git@github.com:sample/project.git');
  tool('gh', 'if [ "$1" = "--version" ]; then echo "gh version 2.0.0"; exit 0; fi\n' +
    'echo "$@" >> "$HOME/probes"\n' +
    'if [ "$1" = "repo" ]; then echo \'{"nameWithOwner":"sample/project","viewerPermission":"READ"}\'; fi');
  tool('codex', 'if [ "$1" = "--version" ]; then echo "codex-cli 1.0.0"; exit 0; fi\n' +
    'echo "$@" >> "$HOME/probes"\nif [ "$1" = "--help" ]; then echo "  --model <MODEL>"; fi');
  run(['init', '--apply']);
  const registry = join(knowledge, 'agents', 'index.yaml');
  writeFileSync(registry, 'profiles:\n- {id: editor, runner: codex, model: fixture-model}\n');
  const local = run(['doctor']);
  const check = (d, code) => d.checks.find(c => c.code === code);
  assert.equal(check(local, 'model.codex').configured, 1);
  assert.equal(check(local, 'model.codex').canSelect, true);
  assert.equal(check(local, 'model.codex').status, 'warning');
  assert.equal(readFileSync(join(home, 'probes'), 'utf8').trim(), '--help');
  const online = run(['doctor', '--check-auth']);
  assert.equal(check(online, 'repo.github').status, 'ok');
  assert.equal(check(online, 'repo.github').permission, 'READ');
  assert.ok(readFileSync(join(home, 'probes'), 'utf8').includes('repo view github.com/sample/project --json nameWithOwner,viewerPermission'));
  writeFileSync(registry, 'profiles: [{id: editor, runner: codex, model: [invalid]}]\n');
  assert.equal(check(run(['doctor']), 'model.codex').configured, 0);
});

test('DV-206 · a missing Git installation is an error and does not create any project file', posix, t => {
  const { run, env, home, knowledge } = setup(t);
  env.PATH = home;
  const report = run(['init', '--apply'], 1);
  assert.ok(report.checks.some(c => c.code === 'tool.git' && c.status === 'error'));
  assert.equal(existsSync(knowledge), false);
});

test('DV-215 · a linked workflows folder prevents setup from writing through it', posix, t => {
  const { root, knowledge, run } = setup(t);
  mkdirSync(knowledge);
  symlinkSync(root, join(knowledge, 'workflows'));
  assert.equal(run(['init', '--apply'], 1).code, 'unsafePath');
  assert.equal(existsSync(join(root, 'prototype.yaml')), false);
  assert.equal(existsSync(join(knowledge, 'project.yaml')), false);
});
