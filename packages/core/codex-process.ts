import { cliMounts } from './sandbox-cli.js';
import { configHome } from './paths.js';
import { spawn, spawnSync } from 'node:child_process';
import { lstatSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import type { Writable } from 'node:stream';
import type { nativeChannel } from './native-commands.js';
import { executable, online, withLogin, withProgram, type Settings } from './provider-process.js';
import { Problem } from './errors.js';
import { bwrap, policy, requireIsolation } from './isolation.js';
import type { Project } from './tickets.js';
import { canonical, contains, privateDirectory } from './worker.js';
import { decode, readKnowledge } from './workflow.js';

const runner = '/usr/bin/codex';
const base = [...policy, '--ro-bind-fd', '3', runner, '--setenv', 'PATH', '/usr/bin',
  '--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp', '--tmpfs', '/private',
  '--dir', '/private/codex', '--setenv', 'HOME', '/private', '--setenv', 'CODEX_HOME', '/private/codex'];
const command = ['--remount-ro', '/', '--chdir', '/workspace', '--', runner];
const disabled = ['apps', 'plugins', 'hooks', 'shell_tool', 'unified_exec', 'multi_agent', 'memories',
  'shell_snapshot', 'computer_use', 'browser_use', 'image_generation'];
const noHost = ['--disable','code_mode_host'];
const companion = 'codex-code-mode-host';
const restrictions = [...disabled.flatMap(key => ['--disable', key]),
  '-c', 'web_search="disabled"', '-c', 'project_doc_max_bytes=0', '-c', 'analytics.enabled=false',
  '-c', 'model_provider="openai"'];

export function codexProgram(project: Project, home: string, model: string | undefined, offline: boolean, setup?: Settings) {
  home = canonical(home);
  if (contains(project.repo, home) || contains(canonical(project.knowledge), home)) throw new Problem('workerHome');
  if (!lstatSync(join(configHome(home), 'worker.yaml'), { throwIfNoEntry: false })) throw new Problem('providerDisabled');
  const settings = decode(readKnowledge(configHome(home), 'worker.yaml'));
  const config = setup ?? (settings.runners as { codex?: Settings } | undefined)?.codex;
  if (config?.enabled !== true) throw new Problem('providerDisabled');
  const models = config.models ?? [];
  if (!Array.isArray(models) || !models.every(m => typeof m === 'string' && /^[\w][\w.:/-]{0,159}$/.test(m))
      || (model !== undefined && !models.includes(model))) throw new Problem('modelUnavailable');
  const network = config.allow_network === true;
  if (offline && network) throw new Problem('providerOffline');
  requireIsolation();
  const path = executable(project, home, config.executable);
  return withProgram(path, (fd, identity) => {
    const check = spawnSync(bwrap, [...base, ...command, '--version'], {
      env: {}, cwd: '/', encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore', fd],
      timeout: 5000, killSignal: 'SIGKILL', maxBuffer: 1024
    });
    const version = check.status === 0 && /^codex-cli (\d+\.\d+\.\d+[\w.-]*)$/.exec(check.stdout.trim())?.[1];
    if (!version) throw new Problem('providerDisabled');
    const login = config.use_cli_login === true ? 'local_read_only' : 'worker';
    const account = withLogin(home, login === 'local_read_only', key => key);
    // Standalone Codex uses this sibling to dispatch dynamic tools for some models.
    const host = join(dirname(path), companion);
    const codeHost = basename(path) === 'codex' && lstatSync(host,{throwIfNoEntry:false})
      ? withProgram(host, (_, identity) => ({ path:host, identity })) : undefined;
    return { path, identity, version, network, home, login, account, codeHost, interactive: config.interactive === true, models: [...new Set(models)] };
  });
}

export type CodexProgram = ReturnType<typeof codexProgram>;

export function openCodex(program: CodexProgram, mounts: string[] = [], tools = false) {
  const root = join(program.home, 'providers');
  const local = program.login === 'local_read_only';
  const account = join(root, local ? 'codex-cli' : 'codex');
  for (const dir of [root, account]) {
    privateDirectory(dir);
    if (lstatSync(dir).mode & 0o077) throw new Problem('providerScope');
  }
  for (const file of ['config.toml', 'AGENTS.md', 'AGENTS.override.md', 'hooks.json']) {
    if (lstatSync(join(account, file), { throwIfNoEntry: false })) throw new Problem('providerScope');
  }
  return withProgram(program.path, (fd, identity) => {
    if (program.identity !== identity) throw new Problem('reviewChanged');
    const network = program.network ? online : [];
    return withLogin(program.home, local, (key, auth) => {
      if (key !== program.account) throw new Problem('reviewChanged');
      const login = !local || auth === undefined ? [] : ['--ro-bind-fd', '4', '/private/codex/auth.json'];
      const credentials = local && auth !== undefined ? [auth] : [];
      function launch(host?: number) {
        const bridge = host === undefined ? [] : ['--ro-bind-fd', String(4 + credentials.length), '/usr/bin/' + companion];
        return spawn(bwrap, [...base, ...network, '--bind', account, '/private/codex', ...login, ...bridge,
          ...mounts, ...(mounts.length ? cliMounts() : []), ...command, 'app-server', '--stdio', ...restrictions,
          ...(host === undefined ? noHost : [])], {
          cwd: '/', env: {}, stdio: ['pipe', 'pipe', 'ignore', fd, ...credentials, ...(host === undefined ? [] : [host])]
        });
      }
      const helper = tools && program.codeHost;
      if (!helper) return launch();
      return withProgram(helper.path, (host, identity) => {
        if (identity !== helper.identity) throw new Problem('reviewChanged');
        return launch(host);
      });
    });
  });
}

// The native process gets a fresh temporary home. Project files, personal settings and the daemon token stay outside.
export function openNativeCodex(program: CodexProgram, model: string, instructions: string, tty: number,
  channel: Awaited<ReturnType<typeof nativeChannel>>) {
  if (!program.interactive || !program.models.includes(model)) throw new Problem('providerDisabled');
  const config = [
    'developer_instructions = ' + JSON.stringify(instructions),
    'check_for_update_on_startup = false',
    '[mcp_servers.dotvibe]', 'command = "/opt/dotvibe/bin/dotvibe"', 'args = ["mcp"]', 'required = true',
    'default_tools_approval_mode = "prompt"'
  ].join('\n') + '\n';
  return withProgram(program.path, (fd, identity) => {
    if (program.identity !== identity) throw new Problem('reviewChanged');
    return withLogin(program.home, program.login === 'local_read_only', (key, auth) => {
      if (key !== program.account) throw new Problem('reviewChanged');
      const login = auth === undefined ? [] : ['--ro-bind-fd', '6', '/private/codex/auth.json'];
      const child = spawn(bwrap, [...base, ...(program.network ? online : []), ...channel.mounts(4),
        '--ro-bind-data', '5', '/private/codex/config.toml', ...login, '--setenv', 'TERM', 'xterm-256color',
        '--setenv', 'LANG', 'C.UTF-8', ...command, '--model', model, '--sandbox', 'read-only',
        '--ask-for-approval', 'on-request', ...restrictions, ...noHost], {
        cwd: '/', env: {}, stdio: [tty, tty, tty, fd, 'pipe', 'pipe', ...(auth === undefined ? [] : [auth])]
      });
      for (const [index, bytes] of [channel.client, config].entries()) {
        const writer = child.stdio[4 + index] as Writable;
        writer.on('error', () => child.kill('SIGKILL'));
        writer.end(bytes);
      }
      return child;
    });
  });
}
