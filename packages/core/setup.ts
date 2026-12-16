import { configHome } from './paths.js';
import { inventory } from './inventory.js';
import { randomUUID } from 'node:crypto';
import { accessSync, constants, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { parse, stringify } from 'yaml';
import text from '../../locales/en-US.json' with { type: 'json' };
import { Problem } from './errors.js';
import { commonDir, git } from './git.js';
import { exists, validId } from './tickets.js';
import { checkLocation, register, registration, type Storage } from './projects.js';
import { type Diagnostic, inspectGitHub, inspectModels, inspectTools, installRunner, type Runner } from './tools.js';
import { canonical, contains } from './worker.js';

type SetupOptions = {
  repo: string; home: string; branch?: string; remote?: string;
  storage?: Storage; knowledge?: string; projectId?: string; knowledgeBranch?: string;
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

function inspectManifest(path: string, storage: Storage) {
  if (!exists(path, 'file')) return undefined;
  try {
    const data = parse(readFileSync(path, 'utf8'), { maxAliasCount: 0 });
    if (data?.schema_version === 1 && data.storage === storage && typeof data.id === 'string' && validId(data.id)
        && typeof data.source?.id === 'string' && validId(data.source.id) && typeof data.source.default_branch === 'string') {
      return { id: data.id as string, branch: data.source.default_branch as string,
        mapping: data.knowledge?.branch_mapping?.[data.source.default_branch] };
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
  const checkout = discovered ? realpathSync(discovered) : null;
  const root = canonical(options.home);
  const saved = checkout ? registration(root, checkout) : undefined;
  const repository = saved?.repository ?? checkout;
  const storage = options.storage ?? saved?.storage ?? 'embedded';
  if (storage !== 'embedded' && !options.knowledge && !saved) throw new Problem('knowledgeRequired');
  const knowledge = options.knowledge ? canonical(options.knowledge) : saved?.knowledge ?? (repository && join(repository, '.vibe'));
  if (saved && (storage !== saved.storage || knowledge !== saved.knowledge)) throw new Problem('projectMismatch');
  const files: { path: string; action: 'preserve' | 'create' }[] = [];
  const report = {
    action: doctor ? 'doctor' : 'preview', platform: process.platform, repository, knowledge,
    inventory: undefined as ReturnType<typeof inventory> | undefined,
    registry: { path: join(configHome(root), 'projects.yaml'), action: saved ? 'preserve' : 'register' },
    knowledge_branch: null as string | null, storage, remote: null as string | null, default_branch: null as string | null, files, checks,
    get ok() { return checks.every(check => check.status !== 'error'); }
  };
  if (!repository || !knowledge) {
    checks.push({ code: 'path.repository', status: 'error', message: text['error.invalidRepo'] });
    return report;
  }
  checkLocation(repository, knowledge, root, storage);
  const privateOk = !contains(repository, root) && writable(root) && writable(configHome(root));
  checks.push({ code: 'path.worker', status: privateOk ? 'ok' : 'error',
    message: privateOk ? text['setup.writable'] : text['error.workerHome'] });
  const access = writable(knowledge);
  checks.push({ code: 'path.knowledge', status: access ? 'ok' : 'error',
    message: access ? text['setup.writable'] : text['error.storage'] });
  const current = inspectManifest(join(knowledge, 'project.yaml'), storage);
  if ((saved && current === undefined) || (saved && current && current.id !== saved.id)
      || (options.projectId !== undefined && (!validId(options.projectId) || (current && options.projectId !== current.id)))) {
    throw new Problem('projectMismatch');
  }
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

  const knowledgeConfig: Record<string, unknown> = { path: storage === 'external-local' ? '.' : '.vibe' };
  if (storage === 'external-git' && target.default_branch) {
    const docs = dirname(knowledge);
    const branch = git(docs, ['symbolic-ref', '-q', '--short', 'HEAD']);
    if (!branch || (options.knowledgeBranch && options.knowledgeBranch !== branch) || (current && current.mapping !== branch)) {
      throw new Problem('knowledgeBranch');
    }
    const remotes = git(docs, ['remote'])?.split('\n').filter(Boolean) ?? [];
    knowledgeConfig.remote = remotes.includes('origin') ? 'origin' : remotes.length === 1 ? remotes[0] : null;
    report.knowledge_branch = branch;
    knowledgeConfig.default_branch = branch;
    knowledgeConfig.branch_mapping = { [target.default_branch]: branch };
  }
  const id = current?.id ?? options.projectId ?? 'project-' + randomUUID();
  const name = basename(repository);
  const contents: Record<string, string> = {
    'project.yaml': stringify({
      schema_version: 1, id, name, storage,
      source: { id: /^[a-zA-Z0-9][\w-]*$/.test(name) ? name : 'repo-' + randomUUID(), ...target },
      workflow: 'workflow.yaml', agent_registry: 'agents/index.yaml', ticket_types: 'ticket-types.yaml',
      knowledge: knowledgeConfig, locale: { source: 'en-US', fallback: 'en-US' }, automation_enabled: false
    }, { compat: 'yaml-1.1' }),
    '.gitignore': '.local/\n',
    'AGENTS.md': text['setup.instructions'] + '\n'
  };
  for (const folder of ['agents', 'workflows', 'stages']) exists(join(knowledge, folder), 'directory');
  for (const path of ['workflow.yaml', 'workflows/prototype.yaml', 'ticket-types.yaml', 'agents/index.yaml',
    ...['agents', 'stages'].flatMap(dir => readdirSync(new URL('../../../templates/' + dir, import.meta.url))
      .filter(name => /^[a-z_]+(?:\.agent)?\.md$/.test(name)).map(name => dir + '/' + name))]) {
    contents[path] = readFileSync(new URL('../../../templates/' + path, import.meta.url), 'utf8');
  }
  for (const path of Object.keys(contents)) {
    files.push({ path, action: exists(join(knowledge, path), 'file') ? 'preserve' : 'create' });
  }
  if (report.ok) report.inventory = inventory({ repo: repository, knowledge });
  if (!apply || !report.ok) return report;
  const initialize = () => {
    mkdirSync(knowledge, { recursive: true });
    for (const file of files) {
      if (file.action === 'create') {
        const path = join(knowledge, file.path);
        if (!exists(dirname(path), 'directory')) mkdirSync(dirname(path));
        writeFileSync(path, contents[file.path]!, { flag: 'wx', flush: true, mode: 0o600 });
      }
    }
  };
  if (saved) initialize();
  else register(root, { id, repository, knowledge, storage, common: commonDir(repository) }, initialize);
  report.action = 'applied';
  if (install && checks.some(c => c.code === 'tool.' + install && c.missing)) {
    checks.push(installRunner(install));
  }
  return report;
}
