import { execFile, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { devNull } from 'node:os';
import { Problem } from './errors.js';

type GitRead = { input?: string; maxBuffer?: number; index?: string; noMatch?: boolean };
export function git(repo: string, args: string[], read: GitRead & { binary: true }): Buffer | null;
export function git(repo: string, args: string[], read?: GitRead): string | null;
export function git(repo: string, args: string[], read?: GitRead & { binary?: boolean }): string | Buffer | null {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
  const verify = args[0] === 'ls-remote';
  const result = spawnSync('git', ['-c', 'core.hooksPath=' + devNull, '-c', 'core.fsmonitor=false',
    '-c', 'submodule.recurse=false', '-c', 'maintenance.auto=false', '-c', 'credential.helper=', ...args], {
    cwd: repo, encoding: read?.binary ? 'buffer' : 'utf8', windowsHide: true, timeout: read ? 30000 : 15000,
    input: read?.input, maxBuffer: read?.maxBuffer ?? 1024 * 1024, stdio: [read?.input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    env: { ...env, ...(read?.index && { GIT_INDEX_FILE: read.index }), ...(read ? { GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_OPTIONAL_LOCKS: '0',
      GIT_ATTR_NOSYSTEM: '1' } : {}), GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: verify ? 'file:https:ssh' : '',
      GIT_SSH_COMMAND: 'ssh -o BatchMode=yes -o StrictHostKeyChecking=yes', GIT_NO_REPLACE_OBJECTS: '1' }
  });
  // Comparing two ordinary files returns 1 for a successful comparison with differences.
  if (result.status !== 0 && !(result.status === 1 && ((args[0] === 'diff' && args[1] === '--no-index')
      || (args[0] === 'grep' && read?.noMatch)))) return null;
  return read ? result.stdout : result.stdout.toString().trimEnd();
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

export function gitHubProject(url: string) {
  return /^(?:git@github\.com:|https:\/\/github\.com\/|ssh:\/\/git@github\.com\/)([\w-]+\/[\w.-]+?)(?:\.git)?$/i.exec(url)?.[1];
}

export function destination(repo: string, remote: string) {
  if (typeof remote !== 'string' || !/^[\w][\w.-]*$/.test(remote)) throw new Problem('unverifiedTarget');
  const fetch = git(repo, ['remote', 'get-url', '--all', remote]);
  const push = git(repo, ['remote', 'get-url', '--push', '--all', remote]);
  if (!fetch || !push || /[\r\n]/.test(fetch + push)) throw new Problem('unverifiedTarget');
  // SSH and HTTPS can identify the same GitHub repository on different workers.
  const key = [fetch, push].map(url => {
    const name = gitHubProject(url);
    return name ? ['github', name.toLowerCase()] : ['git', url];
  });
  const fingerprint = createHash('sha256').update(JSON.stringify(key)).digest('hex');
  return { fetch, push, fingerprint };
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

// Keep remote I/O outside the checkout lock and the daemon's event loop.
export async function transport(repo: string, args: string[], allowLocalRead = false) {
  const keys = git(repo, ['config', '--name-only', '--list'], {});
  if (keys === null || /^url\..*\.(?:push)?insteadof$/im.test(keys)) throw new Problem('unverifiedTarget');
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  const { stdout } = await promisify(execFile)('git', ['-c', 'core.hooksPath=' + devNull,
    '-c', 'credential.helper=', '-c', 'http.followRedirects=false', '-c', 'push.pushOption=', ...args], {
    cwd: repo, timeout: 15000, windowsHide: true, maxBuffer: 4096,
    env: { ...env, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_ALLOW_PROTOCOL: allowLocalRead && ['ls-remote', 'fetch'].includes(args[0]!) ? 'file:ssh:https' : 'ssh:https',
      GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1',
      GIT_SSH_COMMAND: 'ssh -o BatchMode=yes -o StrictHostKeyChecking=yes' }
  }).catch(() => { throw new Problem('unverifiedTarget'); });
  return stdout;
}
