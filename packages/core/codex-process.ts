import { spawn, spawnSync } from 'node:child_process';
import { closeSync, constants, fstatSync, lstatSync, openSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join } from 'node:path';
import type { Writable } from 'node:stream';
import type { nativeChannel } from './native-commands.js';
import { digest } from './board.js';
import { Problem } from './errors.js';
import { bwrap, policy, requireIsolation } from './isolation.js';
import type { Project } from './tickets.js';
import { canonical, contains, privateDirectory } from './worker.js';
import { decode, readKnowledge } from './workflow.js';

type Settings = { enabled?: boolean; interactive?: boolean; executable?: string; models?: string[]; allow_network?: boolean; use_cli_login?: boolean };
const runner = '/usr/bin/codex';
const base = [...policy, '--ro-bind-fd', '3', runner, '--setenv', 'PATH', '/usr/bin',
  '--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp', '--tmpfs', '/private',
  '--dir', '/private/codex', '--setenv', 'HOME', '/private', '--setenv', 'CODEX_HOME', '/private/codex'];
const command = ['--remount-ro', '/', '--chdir', '/workspace', '--', runner];
const online = ['--share-net', '--ro-bind-try', '/etc/ssl/certs', '/etc/ssl/certs',
  '--ro-bind-try', '/etc/resolv.conf', '/etc/resolv.conf', '--ro-bind-try', '/etc/hosts', '/etc/hosts'];
const disabled = ['apps', 'plugins', 'hooks', 'shell_tool', 'unified_exec', 'multi_agent', 'memories',
  'shell_snapshot', 'computer_use', 'browser_use', 'image_generation', 'code_mode_host'];
const restrictions = [...disabled.flatMap(key => ['--disable', key]),
  '-c', 'web_search="disabled"', '-c', 'project_doc_max_bytes=0', '-c', 'analytics.enabled=false',
  '-c', 'model_provider="openai"'];

function executable(project: Project, home: string, setting?: string) {
  if (!setting || !isAbsolute(setting)) throw new Problem('providerDisabled');
  try {
    let path = realpathSync(setting);
    // The npm launcher delegates to a native binary. Mount only that binary in the private namespace.
    if (basename(path) === 'codex.js' && basename(dirname(dirname(path))) === 'codex') {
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

function withProgram<T>(path: string, fn: (fd: number, identity: string) => T) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd, { bigint: true });
    if (!stat.isFile() || (stat.mode & 0o111n) === 0n || (stat.mode & 0o022n)) throw new Problem('providerScope');
    return fn(fd, digest([path, stat.dev, stat.ino, stat.ctimeNs, stat.size].join(':')));
  } finally { closeSync(fd); }
}

// Bind the review to the same login file without reading its contents or recording its path.
function withLogin<T>(home: string, local: boolean, fn: (identity: string, fd?: number) => T) {
  const dir = local ? join(homedir(), '.codex') : join(home, 'providers', 'codex');
  const file = join(dir, 'auth.json');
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

export function codexProgram(project: Project, home: string, model: string | undefined, offline: boolean) {
  home = canonical(home);
  if (contains(project.repo, home) || contains(canonical(project.knowledge), home)) throw new Problem('workerHome');
  if (!lstatSync(join(home, 'worker.yaml'), { throwIfNoEntry: false })) throw new Problem('providerDisabled');
  const settings = decode(readKnowledge(home, 'worker.yaml'));
  const config = (settings.runners as { codex?: Settings } | undefined)?.codex;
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
    return { path, identity, version, network, home, login, account, interactive: config.interactive === true, models: [...new Set(models)] };
  });
}

export type CodexProgram = ReturnType<typeof codexProgram>;

export function openCodex(program: CodexProgram) {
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
      return spawn(bwrap, [...base, ...network, '--bind', account, '/private/codex', ...login, ...command, 'app-server', '--stdio', ...restrictions], {
        cwd: '/', env: {}, stdio: ['pipe', 'pipe', 'ignore', fd, ...(!local || auth === undefined ? [] : [auth])]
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
    '[mcp_servers.dotvibe]', 'command = "/usr/bin/dotvibe"', 'args = ["mcp"]', 'required = true',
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
        '--ask-for-approval', 'on-request', ...restrictions], {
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
