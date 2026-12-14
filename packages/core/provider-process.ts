import { closeSync, constants, fstatSync, lstatSync, openSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { digest } from './board.js';
import { Problem } from './errors.js';
import type { Project } from './tickets.js';
import { contains } from './worker.js';

export type Settings = { enabled?: boolean; interactive?: boolean; executable?: string; models?: string[]; allow_network?: boolean; use_cli_login?: boolean };

export const online = ['--share-net', '--ro-bind-try', '/etc/ssl/certs', '/etc/ssl/certs',
  '--ro-bind-try', '/etc/resolv.conf', '/etc/resolv.conf', '--ro-bind-try', '/etc/hosts', '/etc/hosts'];

export function executable(project: Project, home: string, setting?: string, runner: 'codex' | 'claude' = 'codex') {
  if (!setting || !isAbsolute(setting)) throw new Problem('providerDisabled');
  try {
    let path = realpathSync(setting);
    // The npm launcher delegates to a native binary. Mount only that binary in the private namespace.
    if (runner === 'codex' && basename(path) === 'codex.js' && basename(dirname(dirname(path))) === 'codex') {
      const target = process.arch === 'arm64' ? 'aarch64' : 'x86_64';
      path = realpathSync(join(dirname(dirname(path)), 'node_modules', '@openai', 'codex-linux-' + process.arch,
        'vendor', target + '-unknown-linux-musl', 'bin', 'codex'));
    }
    if ([project.repo, project.knowledge, join(home, 'workspaces')].some(root => contains(root, path))) {
      throw new Problem('providerScope');
    }
    return path;
  } catch (error) {
    if (error instanceof Problem) throw error;
    throw new Problem('providerDisabled');
  }
}

export function withProgram<T>(path: string, fn: (fd: number, identity: string) => T) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd, { bigint: true });
    if (!stat.isFile() || (stat.mode & 0o111n) === 0n || (stat.mode & 0o022n)) throw new Problem('providerScope');
    return fn(fd, digest([path, stat.dev, stat.ino, stat.ctimeNs, stat.size].join(':')));
  } finally { closeSync(fd); }
}

// Bind the review to the same login file without reading its contents or recording its path.
export function withLogin<T>(home: string, local: boolean, fn: (identity: string, fd?: number) => T, runner: 'codex' | 'claude' = 'codex') {
  const dir = local ? join(homedir(), '.' + runner) : join(home, 'providers', runner);
  const file = join(dir, runner === 'codex' ? 'auth.json' : '.credentials.json');
  if (!local && !lstatSync(file, { throwIfNoEntry: false })) return fn('empty');
  let fd: number;
  try {
    if (!lstatSync(dir).isDirectory()) throw Error();
    fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  } catch { throw new Problem('providerAuth'); }
  try {
    const stat = fstatSync(fd, { bigint: true });
    if (!stat.isFile() || stat.nlink !== 1n || Number(stat.uid) !== process.getuid?.()
        || (stat.mode & 0o077n)) throw new Problem('providerAuth');
    return fn(digest([stat.dev, stat.ino, stat.ctimeNs, stat.size].join(':')), fd);
  } finally { closeSync(fd); }
}
