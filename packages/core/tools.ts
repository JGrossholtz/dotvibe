import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { exists } from './tickets.js';
import text from '../../locales/en-US.json' with { type: 'json' };

export type Diagnostic = {
  code: string; status: 'ok' | 'warning' | 'error'; message: string;
  version?: string; missing?: boolean; install?: string; connect?: string;
  configured?: number; canSelect?: boolean; permission?: string;
};

const runners = {
  codex: { package: '@openai/codex', login: 'codex login', status: ['login', 'status'] },
  claude: { package: '@anthropic-ai/claude-code@latest', login: 'claude auth login', status: ['auth', 'status'] }
};

export type Runner = keyof typeof runners;
export const externalEnv = () => ({
  ...process.env, NO_UPDATE_NOTIFIER: '1', DISABLE_AUTOUPDATER: '1',
  GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', GIT_TERMINAL_PROMPT: '0'
});

function probe(name: string, args: string[], capture = false) {
  return spawnSync(name, args, {
    cwd: homedir(), env: externalEnv(), windowsHide: true, encoding: 'utf8',
    stdio: ['ignore', capture ? 'pipe' : 'ignore', 'ignore'], timeout: 5000, maxBuffer: 128 * 1024
  });
}

function version(name: string): Diagnostic {
  const result = probe(name, ['--version'], true);
  const number = result.status === 0 && result.stdout?.match(/v?(\d+\.\d+(?:\.\d+)?)\b/)?.[1];
  if (number) return { code: 'tool.' + name, status: 'ok', message: text['setup.detected'], version: number };
  const missing = !!result.error && 'code' in result.error && result.error.code === 'ENOENT';
  return {
    code: 'tool.' + name, status: name === 'git' ? 'error' : 'warning', missing,
    message: missing ? text['setup.missing'] : text['setup.unverified']
  };
}

function account(tool: Diagnostic, command: string, args: string[], check: boolean): Diagnostic {
  const name = command === 'gh' ? 'github' : command;
  const attempted = check && tool.status === 'ok';
  const ok = attempted && probe(command, args).status === 0;
  return {
    code: 'auth.' + name, status: ok ? 'ok' : 'warning',
    message: ok ? text['setup.signedIn'] : attempted ? text['setup.loginFailed'] : text['setup.authSkipped']
  };
}

export function inspectTools(checkAuth: boolean): Diagnostic[] {
  const github = version('gh');
  const checks: Diagnostic[] = [
    { code: 'tool.node', status: 'ok', version: process.versions.node, message: text['setup.detected'] },
    version('git'), { ...github, connect: 'gh auth login', install: 'https://cli.github.com/' },
    account(github, 'gh', ['auth', 'status', '--hostname', 'github.com', '--active', '--no-refresh'], checkAuth)
  ];
  for (const name of Object.keys(runners) as Runner[]) {
    const runner = runners[name];
    const tool = version(name);
    checks.push({
      ...tool, connect: runner.login, install: 'npm install --global ' + runner.package
    }, account(tool, name, runner.status, checkAuth));
  }
  return checks;
}

export function inspectModels(knowledge: string, checks: Diagnostic[]) {
  const dir = join(knowledge, 'agents');
  const registry = join(dir, 'index.yaml');
  let profiles: { runner?: string; model?: string }[] = [];
  if (exists(dir, 'directory') && exists(registry, 'file')) {
    try {
      const data = parse(readFileSync(registry, 'utf8'), { maxAliasCount: 0 });
      if (!Array.isArray(data?.profiles)) throw new Error();
      profiles = data.profiles;
    } catch {
      checks.push({ code: 'profile.registry', status: 'warning', message: text['setup.badProfiles'] });
    }
  }
  for (const name of Object.keys(runners)) {
    const configured = profiles.filter(p => p?.runner === name && typeof p.model === 'string' && p.model.trim()).length;
    const available = checks.some(c => c.code === 'tool.' + name && c.status === 'ok');
    const help = configured && available ? probe(name, ['--help'], true) : null;
    const canSelect = help?.status === 0 && /(?:^|\s)--model(?:\s|=)/m.test(help.stdout);
    checks.push({ code: 'model.' + name, status: 'warning', configured, canSelect,
      message: canSelect ? text['setup.selection'] : text['setup.modelUnverified'] });
  }
}

export function gitHubProject(url: string) {
  return /^(?:git@github\.com:|https:\/\/github\.com\/|ssh:\/\/git@github\.com\/)([\w-]+\/[\w.-]+?)(?:\.git)?$/i.exec(url)?.[1];
}

export function inspectGitHub(url: string, checks: Diagnostic[]) {
  const project = gitHubProject(url);
  if (!project || !checks.some(c => c.code === 'auth.github' && c.status === 'ok')) return;
  const response = probe('gh', ['repo', 'view', 'github.com/' + project, '--json', 'nameWithOwner,viewerPermission'], true);
  try {
    const data = response.status === 0 && JSON.parse(response.stdout);
    if (data?.nameWithOwner?.toLowerCase() === project.toLowerCase()
        && ['READ', 'TRIAGE', 'WRITE', 'MAINTAIN', 'ADMIN'].includes(data.viewerPermission)) {
      checks.push({ code: 'repo.github', status: 'ok', permission: data.viewerPermission, message: text['setup.readable'] });
      return;
    }
  } catch {
    // Drop unknown output without disclosing any account data.
  }
  checks.push({ code: 'repo.github', status: 'warning', message: text['setup.noRead'] });
}

export function installRunner(name: Runner): Diagnostic {
  const args = ['install', '--global', runners[name].package];
  // The list of packages and arguments is fixed. Never interpolate project data.
  const windows = process.platform === 'win32';
  const installed = spawnSync(windows ? 'cmd.exe' : 'npm', windows ? ['/d', '/c', 'npm.cmd', ...args] : args, {
    cwd: homedir(), env: externalEnv(), stdio: 'ignore', timeout: 120000, windowsHide: true
  });
  const ok = installed.status === 0 && version(name).status === 'ok';
  return { code: 'install.' + name, status: ok ? 'ok' : 'error',
    message: ok ? text['setup.detected'] : text['setup.installFailed'] };
}
