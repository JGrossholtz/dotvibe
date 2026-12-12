import { join } from 'node:path';

export function remoteFixture({ root, git }) {
  const remote = join(root, 'remote.git');
  git('clone', '--bare', '--local', '.', remote);
  const remoteGit = (...args) => git('--git-dir=' + remote, ...args);
  remoteGit('branch', 'release', 'trial');
  git('remote', 'add', 'origin', remote);
  git('fetch', '-q', 'origin');
  return remoteGit;
}
