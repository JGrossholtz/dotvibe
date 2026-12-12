// Local demo. Only operate on the marked lab repository and its worktrees.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, realpathSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { devNull } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';

const exists = p => lstatSync(p, { throwIfNoEntry: false });
const read = p => readFileSync(p, 'utf8').trim();
const create = (p, value) => writeFileSync(p, value, { flag: 'wx', mode: 0o600 });
function requireCondition(ok, message) {
  if (!ok) throw new Error(message);
}
function directory(p) {
  requireCondition(exists(p)?.isDirectory(), 'Missing or redirected demo directory: ' + p);
}
function validateID(id) {
  requireCondition(typeof id === 'string' && /^DV-[0-9]{3,12}$/.test(id), 'Invalid ticket ID.');
}
const oid = value => /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value);

// Ignore the calling process’s Git directory, index, hooks, and configuration.
function git(cwd, args, { preview = false, check = false } = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
  Object.assign(env, {
    GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_ATTR_NOSYSTEM: '1',
    GIT_ALLOW_PROTOCOL: '', GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1',
    GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C'
  });
  const result = spawnSync('git', [
    '-c', 'core.hooksPath=' + devNull, '-c', 'core.fsmonitor=false',
    '-c', 'submodule.recurse=false', '-c', 'maintenance.auto=false', ...args
  ], { cwd, env, encoding: 'utf8', timeout: 15000, maxBuffer: preview ? 131072 : 4194304,
       windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  if (preview && result.error?.code === 'ENOBUFS') return (result.stdout || '').slice(0, 24000) + '\n… Diff truncated.';
  if (check && !result.error && result.status === 1) return false;
  if (result.error || result.status !== 0) {
    const reason = result.error?.code === 'ENOENT' ? 'Git not found' :
      (result.stderr || result.error?.message || 'Command interrupted').trim().slice(0, 400);
    throw new Error('Git command failed (' + args[0] + '): ' + reason);
  }
  return check ? true : result.stdout.trimEnd();
}

const rev = (path, name = 'HEAD') => git(path, ['rev-parse', '--verify', name]);
const changes = path => git(path, ['status', '--porcelain=v1', '--untracked-files=all']);
function verifyCheckout(path, branch, gitDir) {
  directory(path);
  const localGit = join(path, '.git');
  if (path !== resolve(gitDir, '..')) {
    requireCondition(exists(localGit)?.isFile(), 'This worktree is missing or belongs to another repository.');
    const pointer = read(localGit);
    const admin = join(gitDir, 'worktrees', branch.split('/')[1]);
    directory(join(gitDir, 'worktrees'));
    directory(admin);
    requireCondition(pointer.startsWith('gitdir: ') && resolve(path, pointer.slice(8)) === admin &&
      resolve(admin, read(join(admin, 'commondir'))) === gitDir &&
      resolve(admin, read(join(admin, 'gitdir'))) === localGit, 'This worktree does not belong to the demo repository.');
  }
  requireCondition(realpathSync(git(path, ['rev-parse', '--show-toplevel'])) === path &&
    git(path, ['symbolic-ref', '-q', 'HEAD']) === 'refs/heads/' + branch,
    'The directory or branch changed. Restore ' + branch + ' before continuing.');
}

export function createLab(root) {
  requireCondition(typeof root === 'string' && isAbsolute(root), 'Use an absolute path for the demo directory.');
  mkdirSync(root, { recursive: true, mode: 0o700 });
  directory(root);
  root = realpathSync(root);
  const repo = join(root, 'repo');
  const trees = join(root, 'worktrees');
  const gitDir = join(repo, '.git');
  const stamp = join(root, '.dotvibe-lab-v1');
  const state = join(gitDir, 'dotvibe-lab');
  const key = join(state, 'id');
  const lock = join(root, '.dotvibe-writing');
  const refuse = 'Unrecognized repository. Use a dedicated demo directory.';
  requireCondition(!exists(join(root, '.git')), refuse);

  function exclusive(fn) {
    try { mkdirSync(lock, { mode: 0o700 }); }
    catch (e) {
      if (e.code === 'EEXIST') throw new Error('The demo directory is locked. Check for another active process or a stale lock.');
      throw e;
    }
    try { return fn(); } finally { rmdirSync(lock); }
  }
  function verifyLab() {
    directory(repo); directory(gitDir); directory(state); directory(trees);
    requireCondition(exists(stamp)?.isFile() && exists(key)?.isFile() &&
      read(stamp) === read(key) && /^[a-f0-9-]{36}$/.test(read(key)) &&
      !exists(join(gitDir, 'commondir')), refuse);
    verifyCheckout(repo, 'main', gitDir);
  }
  exclusive(() => {
    if (!exists(stamp)) {
      requireCondition(!exists(repo) && !exists(trees), refuse);
      mkdirSync(repo, { mode: 0o700 });
      mkdirSync(trees, { mode: 0o700 });
      git(repo, ['init', '--template=', '--initial-branch=main', '.']);
      git(repo, ['config', '--local', 'user.name', 'dotvibe demo']);
      git(repo, ['config', '--local', 'user.email', 'demo@dotvibe.invalid']);
      create(join(repo, 'README.md'), '# Demo button\n\nSet the debounce interval in milliseconds in settings.txt.\n');
      create(join(repo, 'settings.txt'), 'button_debounce_ms=40\n');
      git(repo, ['add', '--', 'README.md', 'settings.txt']);
      git(repo, ['commit', '-m', 'Initialize the demo button']);
      mkdirSync(state, { mode: 0o700 });
      const id = randomUUID();
      create(key, id); create(stamp, id);
    }
    verifyLab();
  });

  function info(id) {
    validateID(id);
    verifyLab();
    return { path: join(trees, id), branch: 'prototype/' + id,
      origin: join(state, id + '.base'), closed: join(state, id + '.closed') };
  }
  function inspect({ path, branch, origin }) {
    requireCondition(exists(origin)?.isFile(), 'Unknown prototype. Start this ticket before checking its status.');
    verifyCheckout(path, branch, gitDir);
    const base = read(origin);
    requireCondition(oid(base), 'Invalid base revision.');
    const head = rev(path);
    const pending = changes(path);
    const changed = rev(path, 'HEAD^{tree}') !== rev(repo, 'HEAD^{tree}');
    const commits = Number(git(path, ['rev-list', '--count', base + '..' + head]));
    const detail = git(path, ['diff', '--no-ext-diff', '--no-textconv', '--no-color', base, '--'], { preview: true });
    const text = [pending ? 'Working tree status\n' + pending : '', detail].filter(Boolean).join('\n\n');
    const diff = text.length > 24000 ? text.slice(0, 24000) + '\n… Diff truncated.' : text;
    return { path, branch, base, head, dirty: Boolean(pending), changed, diff, commits };
  }
  function status(id) { return inspect(info(id)); }
  function start(id) {
    return exclusive(() => {
      const trial = info(id);
      if (!exists(trial.origin)) {
        requireCondition(!exists(trial.path), 'The ticket directory is already in use. No files were changed.');
        const base = rev(repo);
        git(repo, ['worktree', 'add', '-b', trial.branch, trial.path, base]);
        create(trial.origin, base);
      }
      const result = inspect(trial);
      if (exists(trial.closed)) unlinkSync(trial.closed);
      return result;
    });
  }
  function abandon(id) {
    return exclusive(() => {
      const trial = info(id);
      const result = inspect(trial);
      if (!exists(trial.closed)) create(trial.closed, result.head);
      return result;
    });
  }
  function integrate(id, expectedHead) {
    return exclusive(() => {
      const trial = info(id);
      requireCondition(!exists(trial.closed), 'This prototype is closed. Reopen it before integrating.');
      const { head, path, branch, dirty, changed } = inspect(trial);
      requireCondition(expectedHead === head, 'The revision has changed. Review the diff and confirm the new commit.');
      requireCondition(!dirty, 'The worktree has uncommitted changes. Commit them before integrating.');
      requireCondition(!changes(repo), 'Integration paused. The main repository has uncommitted changes.');
      requireCondition(git(repo, ['merge-base', '--is-ancestor', 'HEAD', head], { check: true }),
        'The branches have diverged. Git cannot fast-forward main. Your changes are intact.');
      requireCondition(changed, 'There are no committed changes to integrate into main.');
      git(repo, ['merge', '--ff-only', '--no-edit', head]);
      requireCondition(rev(repo) === head, 'The main branch has changed. Check its history.');
      return { head, path, branch };
    });
  }
  return { repo, start, status, integrate, abandon };
}
