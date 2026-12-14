import { spawnSync } from 'node:child_process';
import { lstatSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { devNull } from 'node:os';
import { dirname, join } from 'node:path';
import { digest } from '../board.js';
import { Problem } from '../errors.js';
import { git } from '../git.js';
import { releaseRecord, writeAtomic } from '../tickets.js';
import { ranking } from '../priority.js';
import { headOf, inspect } from './revisions.js';

export const destination = (repo: string) => join(dirname(repo), 'delivery.git');

function identity(repo: string) {
  const values = [join(repo, '.git'), destination(repo)].map(dir => {
    const stat = lstatSync(dir, { bigint: true });
    const config = join(dir, 'config');
    if (!stat.isDirectory() || realpathSync(dir) !== dir || !lstatSync(config).isFile() ||
        ['hooks', 'commondir', 'objects/info/alternates', 'config.worktree'].some(file =>
          lstatSync(join(dir, file), { throwIfNoEntry: false }))) throw new Problem('labDestination');
    for (const path of ['objects', 'refs', 'refs/heads']) {
      if (!lstatSync(join(dir, path)).isDirectory()) throw new Problem('labDestination');
    }
    return [dir, stat.dev, stat.ino, stat.birthtimeNs, readFileSync(config, 'utf8')].join('\0');
  });
  return digest(values.join('\0'));
}

export function prepareDestination(repo: string, home: string) {
  const dir = destination(repo);
  mkdirSync(dir, { mode: 0o700 });
  inspect(dir, ['init', '--bare', '--template=', '-b', 'main']);
  inspect(dir, ['config', 'core.logAllRefUpdates', 'true']);
  writeAtomic(join(home, 'print-target'), identity(repo) + '\n' + headOf(repo) + '\n');
}

export function targetState(repo: string, home: string, base: string) {
  const dir = destination(repo);
  const [signature, initial] = readFileSync(join(home, 'print-target'), 'utf8').split('\n');
  if (signature !== identity(repo) || !initial || !/^[0-9a-f]{40,64}$/.test(initial) ||
      inspect(dir, ['rev-parse', '--is-bare-repository']).trim() !== 'true' ||
      inspect(dir, ['symbolic-ref', 'HEAD']).trim() !== 'refs/heads/main') throw new Problem('labDestination');
  const refs = inspect(dir, ['for-each-ref', '--format=%(refname) %(objectname) %(symref)']).trim();
  if (refs && !/^refs\/heads\/main [0-9a-f]{40,64}$/.test(refs)) throw new Problem('labDestination');
  const delivered = refs.split(' ')[1] ?? null;
  if (delivered) inspect(dir, ['cat-file', '-e', delivered + '^{commit}']);

  // Only local, untracked planning records may live beside the tested project.
  const project = { repo, knowledge: join(repo, '.vibe') };
  const order = ranking(project).data.version_order;
  function localRecord(line: string) {
    if (/^\?\? \.vibe\/(tickets|workflows\/revisions)\//.test(line) || line === '?? .vibe/planning/backlog.yaml') return true;
    const id = /^\?\? \.vibe\/releases\/([\w-]+)\.yaml$/.exec(line)?.[1];
    return !!id && order.includes(id) && !!releaseRecord(project, id);
  }
  const changes = inspect(repo, ['status', '--porcelain', '-z', '--untracked-files=all', '--ignored']).split('\0');
  if (inspect(repo, ['symbolic-ref', 'HEAD']).trim() !== 'refs/heads/main' ||
      changes.some(line => line && !localRecord(line)) ||
      inspect(repo, ['ls-files', '-v', '-z']).split('\0').some(file => file && !file.startsWith('H ')) ||
      ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply'].some(file =>
        lstatSync(join(repo, '.git', file), { throwIfNoEntry: false }))) throw new Problem('labMain');
  return { target: headOf(repo), delivered, previous: base === initial ? null : base };
}

// File transport is intentionally unavailable to the generic worker. This command has one fixed destination and ref.
export function pushLocal(repo: string, head: string) {
  if (!/^[0-9a-f]{40,64}$/.test(head)) throw new Problem('labDestination');
  const result = spawnSync('git', ['-c', 'core.hooksPath=' + devNull, '-c', 'maintenance.auto=false',
    'push', '--no-verify', '--no-follow-tags', '--recurse-submodules=no', '--', destination(repo),
    head + ':refs/heads/main'], {
    cwd: repo, timeout: 10000, stdio: 'ignore', windowsHide: true,
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, GIT_CONFIG_GLOBAL: devNull,
      GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1',
      GIT_ALLOW_PROTOCOL: 'file' }
  });
  if (result.status !== 0) throw new Problem('labPending');
}
