import { spawn, spawnSync } from 'node:child_process';
import { lstatSync } from 'node:fs';
import { join } from 'node:path';
import type { Writable } from 'node:stream';
import { supportsEffort, type Effort } from './agent-options.js';
import { sensitive, type Progress, type Outcome, type TurnOutput } from './codex.js';
import { Problem } from './errors.js';
import { bwrap, policy, requireIsolation } from './isolation.js';
import { executable, online, withLogin, withProgram, type Settings } from './provider-process.js';
import type { Project } from './tickets.js';
import { canonical, contains } from './worker.js';
import { decode, readKnowledge } from './workflow.js';

export const claudeModel = (model: string) => /^claude-[a-z0-9-]+-\d+(?:-\d+)*$/.test(model);
const runner = '/usr/bin/claude';
const base = [...policy, '--ro-bind-fd', '3', runner, '--setenv', 'PATH', '/usr/bin',
  '--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp', '--tmpfs', '/private',
  '--dir', '/private/.claude', '--setenv', 'HOME', '/private',
  '--setenv', 'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC', '1'];
const login = ['--ro-bind-fd', '4', '/private/.claude/.credentials.json'];
const command = ['--remount-ro', '/', '--chdir', '/workspace', '--', runner];
const verdicts = ['approved', 'architecture', 'coverage', 'code'];
const schema = JSON.stringify({ type: 'object', additionalProperties: false, required: ['action', 'message'],
  properties: { action: { type: 'string', enum: verdicts }, message: { type: 'string' } } });

function account<T>(home: string, local: boolean, read: (identity: string, fd: number) => T) {
  try {
    return withLogin(home, local, (identity, fd) => {
      if (fd === undefined) throw new Problem('claudeLogin');
      return read(identity, fd);
    }, 'claude');
  } catch (error) {
    if (error instanceof Problem && error.code !== 'providerAuth') throw error;
    throw new Problem('claudeLogin');
  }
}

// Both checks use a networkless namespace. No credentials, account names or CLI paths enter a ticket.
export function claudeProgram(project: Project, home: string, model: string) {
  home = canonical(home);
  if (contains(project.repo, home) || contains(canonical(project.knowledge), home)) throw new Problem('workerHome');
  if (!lstatSync(join(home, 'worker.yaml'), { throwIfNoEntry: false })) throw new Problem('claudeDisabled');
  const config = (decode(readKnowledge(home, 'worker.yaml')).runners as { claude?: Settings } | undefined)?.claude;
  if (config?.enabled !== true) throw new Problem('claudeDisabled');
  if (!claudeModel(model) || !Array.isArray(config.models) ||
      !config.models.includes(model)) throw new Problem('claudeModel');
  requireIsolation();
  const local = config.use_cli_login === true;
  try {
    const path = executable(project, home, config.executable, 'claude');
    return withProgram(path, (fd, identity) => {
      const probe = (args: string[], auth?: number) => spawnSync(bwrap, [...base,
        ...(auth === undefined ? [] : login), ...command, ...args], {
        env: {}, cwd: '/', encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore', fd, ...(auth === undefined ? [] : [auth])],
        timeout: 5000, killSignal: 'SIGKILL', maxBuffer: 8192
      });
      const result = probe(['--version']);
      const version = result.status === 0 && /^(\d+\.\d+\.\d+) \(Claude Code\)$/.exec(result.stdout.trim())?.[1];
      if (!version) throw new Problem('claudeDisabled');
      return account(home, local, (key, auth) => {
        const check = probe(['auth', 'status', '--json'], auth);
        if (check.status !== 0) throw new Problem('claudeLogin');
        const status = JSON.parse(check.stdout);
        if (status.loggedIn !== true || status.apiProvider !== 'firstParty' || status.authMethod !== 'claude.ai') {
          throw new Problem('claudeLogin');
        }
        return { path, identity, version, model, home, local, account: key, network: config.allow_network === true };
      });
    });
  } catch (error) {
    if (error instanceof Problem && error.code !== 'providerDisabled') throw error;
    throw new Problem('claudeDisabled');
  }
}

type Program = ReturnType<typeof claudeProgram>;
type Request = { input: string; instructions: string; effort?: Effort };

function launch(program: Program, request: Request) {
  return withProgram(program.path, (fd, identity) => {
    if (program.identity !== identity) throw new Problem('reviewChanged');
    return account(program.home, program.local, (key, auth) => {
      if (key !== program.account) throw new Problem('reviewChanged');
      const child = spawn(bwrap, [...base, ...(program.network ? online : []), ...login,
        '--ro-bind-data', '5', '/private/role.md', ...command, '--safe-mode', '--print', '--verbose',
        '--input-format', 'stream-json', '--output-format', 'stream-json', '--no-session-persistence',
        '--model', program.model, ...(request.effort ? ['--effort', request.effort] : []),
        '--tools', '', '--disable-slash-commands', '--strict-mcp-config', '--permission-mode', 'dontAsk',
        '--setting-sources', '', '--system-prompt-file', '/private/role.md', '--json-schema', schema], {
        cwd: '/', env: {}, stdio: ['pipe', 'pipe', 'ignore', fd, auth, 'pipe']
      });
      const file = child.stdio.at(5) as Writable;
      file.on('error', () => child.kill('SIGKILL'));
      file.end(request.instructions);
      return child;
    });
  });
}

type Row = Record<string, unknown>;
function row(value: unknown): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Problem('invalidCompletion');
  return value as Row;
}

// Wait for the CLI's actual catalog before sending sample data. The only allowed tool is the
// CLI's response formatter. Never surface a transcript, token, hidden reasoning or session handle.
export function startClaudeReview(program: Program, request: Request, progress: (event: Progress) => void) {
  if (Object.keys(request).some(k => !['input', 'instructions', 'effort'].includes(k))) throw new Problem('providerScope');
  if (request.effort !== undefined && !supportsEffort('claude', request.effort)) throw new Problem('invalidEffort');
  if (sensitive(request.input) || sensitive(request.instructions)) throw new Problem('privateInput');
  const child = launch(program, request);
  const writer = child.stdin!;
  const send = (payload: unknown) => writer.write(JSON.stringify(payload) + '\n');
  const { model } = program;
  let sent = false;
  let session = '';
  let generated = false;
  let output: TurnOutput | undefined;
  let reason: Problem['code'] | undefined;
  let cancelled = false;
  const privateValues = new Set<string>();

  function receive(frame: Row) {
    if (frame.type === 'control_request') throw new Problem('providerScope');
    if (frame.type === 'control_response') {
      const response = row(frame.response);
      if (sent || response.request_id !== 'review' || response.subtype !== 'success') throw new Problem('invalidCompletion');
      const info = row(response.response);
      if (info.current_permission_mode !== 'dontAsk') throw new Problem('providerScope');
      progress('connected');
      const capability = Array.isArray(info.models) && info.models.map(row).find(m => (m.resolvedModel ?? m.value) === model);
      if (!capability) throw new Problem('claudeModel');
      if (request.effort && (!capability.supportsEffort || !Array.isArray(capability.supportedEffortLevels) ||
          !capability.supportedEffortLevels.includes(request.effort))) throw new Problem('invalidEffort');
      sent = true;
      send({ type: 'user', session_id: '', message: { role: 'user', content: request.input }, parent_tool_use_id: null });
      return;
    }
    if (frame.type === 'system' && frame.subtype !== 'init') return;
    if (!sent || output || typeof frame.session_id !== 'string' || !frame.session_id ||
        (session && frame.session_id !== session)) throw new Problem('invalidCompletion');
    if (frame.type === 'system') {
      if (session || frame.model !== model) throw new Problem('claudeModel');
      if (frame.permissionMode !== 'dontAsk' || !Array.isArray(frame.tools) || frame.tools.some(t => t !== 'StructuredOutput') ||
          !Array.isArray(frame.mcp_servers) || frame.mcp_servers.length) throw new Problem('providerScope');
      session = frame.session_id;
      privateValues.add(session);
      progress('model_verified');
      progress('turn_started');
      return;
    }
    if (!session) throw new Problem('invalidCompletion');
    if (frame.type === 'assistant') {
      if (frame.error || frame.is_api_error_message) throw new Problem('providerFailed');
      const message = row(frame.message);
      if (message.model !== model) throw new Problem('claudeModel');
      if (typeof message.id === 'string') privateValues.add(message.id);
      if (!Array.isArray(message.content)) throw new Problem('invalidCompletion');
      for (const part of message.content.map(row)) {
        if (part.type === 'tool_use' && part.name === 'StructuredOutput') {
          if (typeof part.id === 'string') privateValues.add(part.id);
        } else if (!['text', 'thinking', 'redacted_thinking'].includes(String(part.type))) throw new Problem('providerScope');
      }
      if (!generated) progress('responding');
      generated = true;
      return;
    }
    if (frame.type === 'result') {
      if (frame.subtype !== 'success' || frame.is_error !== false) throw new Problem('providerFailed');
      if (!generated || Object.keys(row(frame.modelUsage)).join() !== model) throw new Problem('claudeModel');
      if (!Array.isArray(frame.permission_denials) || frame.permission_denials.length) throw new Problem('providerScope');
      const data = row(frame.structured_output);
      const { action, message } = data;
      if (Object.keys(data).length !== 2 || typeof action !== 'string' || !verdicts.includes(action) ||
          typeof message !== 'string' || !message.trim() || message.length > 1500 || message.includes('\0') ||
          sensitive(message) || [...privateValues].some(value => message.includes(value))) throw new Problem('invalidCompletion');
      output = { kind: 'message', text: message, suggestions: [], fields: { action, message } };
      writer.end();
      return;
    }
    if (!['user', 'rate_limit_event'].includes(String(frame.type))) throw new Problem('invalidCompletion');
  }

  function fail(code: Problem['code']) {
    reason ??= code;
    child.kill('SIGKILL');
  }
  function cancel() {
    if (cancelled || reason) return;
    cancelled = true;
    progress('cancelling');
    child.kill('SIGKILL');
  }
  let pending = '';
  const timer = setTimeout(() => fail('providerFailed'), 120000);
  child.stdout!.setEncoding('utf8');
  child.stdout!.on('data', (chunk: string) => {
    if (cancelled || reason) return;
    pending += chunk;
    if (pending.length > 2 * 1024 * 1024) return fail('invalidCompletion');
    const lines = pending.split('\n');
    pending = lines.pop()!;
    for (const line of lines) {
      if (cancelled || reason) break;
      try { receive(row(JSON.parse(line))); }
      catch (error) { fail(error instanceof Problem ? error.code : 'invalidCompletion'); }
    }
  });
  const done = new Promise<Outcome>(resolve => {
    child.once('error', () => fail('providerFailed'));
    writer.on('error', () => fail('providerFailed'));
    child.once('close', exit_code => {
      clearTimeout(timer);
      if (cancelled) resolve({ status: 'cancelled', exit_code });
      else if (exit_code === 0 && !reason && output && !pending.trim()) resolve({ status: 'completed', exit_code, output });
      else resolve({ status: 'failed', reason: reason ?? 'providerFailed', exit_code });
    });
  });
  send({ type: 'control_request', request_id: 'review', request: { subtype: 'initialize' } });
  return { done, cancel };
}
