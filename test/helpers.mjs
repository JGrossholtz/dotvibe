import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const cli = fileURLToPath(new URL('../dist/apps/cli/dotvibe.js', import.meta.url));

export function command(cwd, executable, args, expected = 0) {
  const result = spawnSync(executable, args, {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000,
    env: { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k))),
      GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' }
  });
  assert.ifError(result.error);
  assert.equal(result.status, expected, result.stderr || result.stdout);
  return result;
}

export function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'dotvibe test '));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  const project = fileURLToPath(new URL('..', import.meta.url));
  command(project, python, ['-c', 'from tools.fixture import create; import sys; create(sys.argv[1])', root]);
  const repo = join(root, 'button-lab');
  const knowledge = join(root, 'knowledge', '.vibe');
  const git = (...args) => command(repo, 'git', args).stdout.trimEnd();
  const run = (args, status = 0) => {
    const p = command(root, process.execPath, [cli, ...args, '--repo', repo, '--knowledge', knowledge, '--json'], status);
    return JSON.parse(status ? p.stderr : p.stdout);
  };
  return { root, repo, knowledge, git, run };
}
