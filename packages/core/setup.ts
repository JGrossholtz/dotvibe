import { randomUUID } from 'node:crypto';
import { accessSync, constants, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { parse, stringify } from 'yaml';
import text from '../../locales/en-US.json' with { type: 'json' };
import { Problem } from './errors.js';
import { git } from './git.js';
import { exists } from './tickets.js';
import { type Diagnostic, inspectGitHub, inspectModels, inspectTools, installRunner, type Runner } from './tools.js';
import { canonical, contains } from './worker.js';

type SetupOptions = {
  repo: string; home: string; branch?: string; remote?: string;
  doctor: boolean; apply?: boolean; install?: Runner; checkAuth?: boolean;
};

function writable(path: string) {
  while (!exists(path, 'directory')) {
    if (dirname(path) === path) return false;
    path = dirname(path);
  }
  try {
    accessSync(path, constants.R_OK | constants.W_OK | constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function inspectManifest(path: string) {
  if (!exists(path, 'file')) return undefined;
  try {
    const data = parse(readFileSync(path, 'utf8'), { maxAliasCount: 0 });
    if (data?.schema_version === 1 && data.storage === 'embedded' && typeof data.id === 'string'
        && typeof data.source?.id === 'string' && typeof data.source.default_branch === 'string') {
      return { id: data.id as string, branch: data.source.default_branch as string };
    }
  } catch {
    // A parse error can quote sensitive data. Return only the diagnostic code.
  }
  return null;
}

function source(repo: string, branch?: string, preferred?: string) {
  const remotes = git(repo, ['remote'])?.split('\n').filter(Boolean) ?? [];
  const remote = preferred ?? (remotes.includes('origin') ? 'origin' : remotes.length === 1 ? remotes[0] : null) ?? null;
  if ((remote && (!remotes.includes(remote) || !/^[\w][\w.-]*$/.test(remote))) || (!remote && remotes.length)) {
    throw new Problem('selectRemote');
  }
  const prefix = 'refs/remotes/' + remote + '/';
  const head = remote && git(repo, ['symbolic-ref', '-q', prefix + 'HEAD']);
  const target = branch ?? (head?.startsWith(prefix) ? head.slice(prefix.length) : git(repo, ['symbolic-ref', '-q', '--short', 'HEAD']));
  const found = target && (git(repo, ['show-ref', '--verify', '--hash', 'refs/heads/' + target])
    || (remote && git(repo, ['show-ref', '--verify', '--hash', prefix + target])));
  return { remote, default_branch: found ? target : null };
}

export function setup(options: SetupOptions) {
  const { doctor, apply, install } = options;
  const checks = inspectTools(!!options.checkAuth);
  const discovered = git(options.repo, ['rev-parse', '--show-toplevel']);
  const repository = discovered ? realpathSync(discovered) : null;
  const knowledge = repository && join(repository, '.vibe');
  const files: { path: string; action: 'preserve' | 'create' }[] = [];
  const report = {
    action: doctor ? 'doctor' : 'preview', platform: process.platform, repository, knowledge,
    storage: 'embedded', remote: null as string | null, default_branch: null as string | null, files, checks,
    get ok() { return checks.every(check => check.status !== 'error'); }
  };
  if (!repository || !knowledge) {
    checks.push({ code: 'path.repository', status: 'error', message: text['error.invalidRepo'] });
    return report;
  }
  const root = canonical(options.home);
  const privateOk = !contains(repository, root) && writable(root);
  checks.push({ code: 'path.worker', status: privateOk ? 'ok' : 'error',
    message: privateOk ? text['setup.writable'] : text['error.workerHome'] });
  const access = writable(knowledge);
  checks.push({ code: 'path.knowledge', status: access ? 'ok' : 'error',
    message: access ? text['setup.writable'] : text['error.storage'] });
  const current = inspectManifest(join(knowledge, 'project.yaml'));
  if (current === null || (doctor && !current)) {
    checks.push({ code: 'project.manifest', status: 'error', message: text['error.invalidProject'] });
  }
  const target = source(repository, options.branch ?? current?.branch, options.remote);
  Object.assign(report, target);
  inspectModels(knowledge, checks);
  if (options.checkAuth && target.remote) {
    inspectGitHub(git(repository, ['remote', 'get-url', target.remote]) ?? '', checks);
  }
  if (!target.default_branch || (current && options.branch && options.branch !== current.branch)) {
    checks.push({ code: 'source.branch', status: 'error', message: text['error.invalidBranch'] });
  }

  const name = basename(repository);
  const contents: Record<string, string> = {
    'project.yaml': stringify({
      schema_version: 1, id: 'project-' + randomUUID(), name, storage: report.storage,
      source: { id: /^[a-zA-Z0-9][\w-]*$/.test(name) ? name : 'repo-' + randomUUID(), ...target },
      knowledge: { path: '.vibe' }, locale: { source: 'en-US', fallback: 'en-US' }, automation_enabled: false
    }, { compat: 'yaml-1.1' }),
    '.gitignore': '.local/\n',
    'AGENTS.md': text['setup.instructions'] + '\n'
  };
  for (const path of Object.keys(contents)) {
    files.push({ path, action: exists(join(knowledge, path), 'file') ? 'preserve' : 'create' });
  }
  if (!apply || !report.ok) return report;
  mkdirSync(knowledge, { recursive: true });
  for (const file of files) {
    if (file.action === 'create') {
      writeFileSync(join(knowledge, file.path), contents[file.path]!, { flag: 'wx', flush: true, mode: 0o600 });
    }
  }
  report.action = 'applied';
  if (install && checks.some(c => c.code === 'tool.' + install && c.missing)) {
    checks.push(installRunner(install));
  }
  return report;
}
