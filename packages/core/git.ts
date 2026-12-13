import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { devNull } from 'node:os';
import { Problem } from './errors.js';

export function git(repo: string, args: string[], read?: { input?: string; maxBuffer?: number }) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
  const verify = args[0] === 'ls-remote';
  const result = spawnSync('git', ['-c', 'core.hooksPath=' + devNull, '-c', 'core.fsmonitor=false',
    '-c', 'submodule.recurse=false', '-c', 'maintenance.auto=false', '-c', 'credential.helper=', ...args], {
    cwd: repo, encoding: 'utf8', windowsHide: true, timeout: read ? 30000 : 15000,
    input: read?.input, maxBuffer: read?.maxBuffer ?? 1024 * 1024, stdio: [read?.input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    env: { ...env, ...(read ? { GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_OPTIONAL_LOCKS: '0',
      GIT_ATTR_NOSYSTEM: '1' } : {}), GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: verify ? 'file:https:ssh' : '',
      GIT_SSH_COMMAND: 'ssh -o BatchMode=yes -o StrictHostKeyChecking=yes', GIT_NO_REPLACE_OBJECTS: '1' }
  });
  if (result.status !== 0) return null;
  return read ? result.stdout : result.stdout.trimEnd();
}

export function commonDir(repo: string) {
  const dir = git(repo, ['rev-parse', '--git-common-dir']);
  if (!dir) throw new Problem('workspaceMismatch');
  return realpathSync(resolve(repo, dir));
}

export function repositoryRoot(repo: string): string {
  const root = git(repo, ['rev-parse', '--show-toplevel']);
  if (!root || realpathSync(root) !== realpathSync(repo)) throw new Problem('invalidRepo');
  return realpathSync(root);
}

export function localBranch(repo: string, branch: string): string {
  const oid = git(repo, ['show-ref', '--verify', '--hash', 'refs/heads/' + branch]);
  if (!oid) throw new Problem('invalidBranch');
  return oid;
}

export function remoteBranch(repo: string, remote: string, branch: string, verify = false): string {
  if (typeof remote !== 'string' || !/^[\w][\w.-]*$/.test(remote)
      || branch === 'HEAD' || !git(repo, ['remote'])?.split('\n').includes(remote)) {
    throw new Problem('unverifiedTarget');
  }
  const cached = git(repo, ['show-ref', '--verify', '--hash', 'refs/remotes/' + remote + '/' + branch]);
  if (!cached) throw new Problem('unverifiedTarget');
  if (verify) {
    const ref = 'refs/heads/' + branch;
    const live = git(repo, ['ls-remote', '--exit-code', '--refs', remote, ref]);
    if (live !== cached + '\t' + ref) throw new Problem('unverifiedTarget');
  }
  return cached;
}
