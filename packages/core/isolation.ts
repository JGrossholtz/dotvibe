import { spawn, spawnSync } from 'node:child_process';
import { hash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Writable } from 'node:stream';
import { Problem } from './errors.js';

// Every input is captured once. Pass these same bytes to the child, never a second lookup by name.
export function actionFile(root: string, name: unknown) {
  if (typeof name !== 'string' || name.length > 240) throw new Problem('actionInputs');
  const parts = name.split('/');
  try {
    let path = root;
    for (const [index, part] of parts.entries()) {
      if (!/^[\w-][\w.-]*$/.test(part)) throw new Problem('actionInputs');
      path = join(path, part);
      if (index < parts.length - 1 && !lstatSync(path).isDirectory()) throw new Problem('actionInputs');
    }
    const before = lstatSync(path);
    if (!before.isFile() || before.nlink !== 1 || before.size > 1024 * 1024) throw new Problem('actionInputs');
    const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const current = fstatSync(fd);
      if (current.dev !== before.dev || current.ino !== before.ino || current.size !== before.size
          || !current.isFile() || current.nlink !== 1) throw new Problem('actionInputs');
      const bytes = readFileSync(fd);
      if (bytes.length !== current.size || current.ctimeMs !== fstatSync(fd).ctimeMs) throw new Problem('actionInputs');
      return { path: name, sha256: hash('sha256', bytes), bytes };
    } finally { closeSync(fd); }
  } catch {
    throw new Problem('actionInputs');
  }
}

export const bwrap = '/usr/bin/bwrap';
const runtime = '/usr/bin/node';
export const policy = [
  '--unshare-all', '--unshare-user', '--disable-userns', '--assert-userns-disabled',
  '--die-with-parent', '--new-session', '--cap-drop', 'ALL', '--hostname', 'dotvibe', '--clearenv',
  '--ro-bind', process.execPath, runtime, '--ro-bind', '/usr/lib', '/usr/lib',
  '--ro-bind-try', '/usr/lib64', '/usr/lib64', '--ro-bind-try', '/usr/share/nodejs', '/usr/share/nodejs',
  '--symlink', 'usr/lib', '/lib', '--symlink', 'usr/lib64', '/lib64', '--dir', '/workspace'
];
const command = ['--remount-ro', '/', '--chdir', '/workspace', '--', runtime];
const options = ['--permission', '--allow-fs-read=/workspace', '--max-old-space-size=128'];

const checkArguments = (script: string, report?: 'tap' | 'output') =>
  [...options, ...(report === 'tap' ? ['--test-reporter=tap'] : []), './' + script];
export const checkCommand = (script: string, report?: 'tap') => ['node', ...checkArguments(script, report)];

export function requireIsolation() {
  if (process.platform !== 'linux') throw new Problem('isolationUnavailable');
  const fd = openSync('/dev/null', 'r');
  try {
    const check = spawnSync(bwrap, [...policy, '--ro-bind-data', '3', '/workspace/probe.mjs',
      ...command, ...options, 'probe.mjs'], {
      env: {}, cwd: '/', stdio: ['ignore', 'ignore', 'ignore', fd], timeout: 3000, killSignal: 'SIGKILL'
    });
    if (check.status !== 0) throw new Problem('isolationUnavailable');
  } finally { closeSync(fd); }
}

export async function isolatedCheck(files: ReturnType<typeof actionFile>[]) {
  return (await runIsolated(files)).code;
}

// Run only in-memory inputs. Omit stdout unless the caller will verify a bounded result.
export function runIsolated(files: { path: string; bytes: Buffer }[], report?: 'tap' | 'output') {
  if (!files.length || files.some(f => !f.path.split('/').every(part => /^[\w-][\w.-]*$/.test(part)))) {
    throw new Problem('actionInputs');
  }
  const mounts = files.flatMap((f, index) => ['--ro-bind-data', String(index + 3), '/workspace/' + f.path]);
  const child = spawn(bwrap, [...policy, ...mounts, ...command, ...checkArguments(files[0]!.path, report)], {
    env: {}, cwd: '/', stdio: ['ignore', report ? 'pipe' : 'ignore', 'ignore', ...files.map(() => 'pipe' as const)],
    timeout: 10000, killSignal: 'SIGKILL'
  });
  return new Promise<{ code: number | null; stdout: string }>(resolve => {
    let failed = false;
    const chunks: Buffer[] = [];
    let length = 0;
    child.stdout?.on('data', (data: Buffer) => {
      length += data.length;
      if (length <= 128 * 1024) chunks.push(data);
      else {
        failed = true;
        child.kill('SIGKILL');
      }
    });
    child.once('error', () => { failed = true; });
    child.once('close', code => resolve({ code: failed ? null : code, stdout: Buffer.concat(chunks).toString('utf8') }));
    for (const [i, file] of files.entries()) {
      const writer = child.stdio[i + 3] as Writable | undefined;
      writer?.on('error', () => { failed = true; });
      writer?.end(file.bytes);
    }
  });
}
