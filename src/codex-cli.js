import { execFile, spawn } from 'node:child_process'
import { homedir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { runSignal } from './run-signal.js'
import { codexThreadId } from './session-links.js'

// Login shells can put an older global installation first. Never interpolate
// shell metacharacters from the installation path into agent commands.
const bin = fileURLToPath(new URL('../bin/dotvibe', import.meta.url))
export const supervisorCli = /^[a-zA-Z0-9_./-]+$/.test(bin) ? bin : 'dotvibe'

// Use the same login and executable for both commands. Exclude API credentials,
// endpoint overrides and the parent agent's session from the child environment.
const env = { HOME: homedir(), PATH: [fileURLToPath(new URL('../bin', import.meta.url)), join(homedir(), '.local/bin'),
  ...(process.env.PATH ?? '').split(delimiter).filter(isAbsolute)].join(delimiter) }
for (const key of ['CODEX_HOME', 'LANG', 'DOTVIBE_HOME', 'XDG_STATE_HOME', 'XDG_RUNTIME_DIR', 'DBUS_SESSION_BUS_ADDRESS']) {
  if (process.env[key]) env[key] = process.env[key]
}

export async function checkLogin() {
  try {
    const { stdout, stderr } = await promisify(execFile)('codex', ['login', 'status'],
      { cwd: env.HOME, env, timeout: 10000, maxBuffer: 16384 })
    if ((stdout + stderr).trim() === 'Logged in using ChatGPT') return
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('Install the Codex CLI before starting.')
  }
  throw new Error('Run codex login and sign in with ChatGPT before continuing.')
}

export class BusyThread extends Error {
  constructor() {
    super('Codex is open elsewhere. Close the chat and continue through Runs → Resume.')
  }
}

export async function queueMessage(folder, thread, message, signal) {
  // Only the existing local server may deliver this message. Never auto-resume a different writer.
  try {
    await promisify(execFile)('codex', ['queue', '--remote', 'unix://', '--thread', thread, '--message', message],
      { cwd: folder, env, signal, timeout: 10000, maxBuffer: 16384 })
  } catch {
    throw new BusyThread()
  }
}

// Codex exec reports a shell command string. The desktop stores the same
// execution as an argument array. Ignore pasted text and unrelated output.
export function supervisorSignal(item, ticket) {
  if (item.status !== 'completed' || item.exit_code !== 0 || typeof item.aggregated_output !== 'string') return
  const cmd = item.command
  let command
  if (Array.isArray(cmd)) {
    if (cmd.length !== 3 || !['-c', '-lc'].includes(cmd[1])) return
    command = cmd[2]
  } else if (typeof cmd === 'string') {
    const shell = cmd.match(/^(?:[\w/.-]*\/)?(?:bash|zsh|sh|fish) -l?c (['"])(.*)\1$/)
    command = shell?.[2] ?? cmd
  }
  if (typeof command !== 'string') return
  const [executable, run, signal, ...words] = command.split(' ')
  if (![bin, 'dotvibe'].includes(executable) || run !== 'run' || signal !== 'signal' || words[0] !== ticket) return
  const receipts = item.aggregated_output.split(/\r?\n/).filter(line => line.startsWith('dotvibe signal '))
  if (receipts.length !== 1 || receipts[0] !== runSignal(words)) return
  return { action: words[1], transition: words[2] }
}

// Bind on thread.started, even when the rest of the turn fails. Never retain tool output.
export function codexTurn({ folder, session, model, effort, prompt, bind, signal, ticket }) {
  const args = ['exec', '--json', '--ignore-user-config', '--skip-git-repo-check',
    '--sandbox', 'workspace-write', '-c', 'model_provider="openai"', '-c', 'forced_login_method="chatgpt"']
  if (model) args.push('--model', model)
  if (effort) args.push('--effort', effort)
  if (session) {
    if (!codexThreadId.test(session)) throw new Error('Invalid Codex session ID.')
    args.push('resume', session)
  } else args.push('--no-subagents')
  args.push('-')
  return new Promise((resolve, reject) => {
    const child = spawn('codex', args, { cwd: folder, env, signal })
    let diagnostic = ''
    child.stderr.setEncoding('utf8').on('data', chunk => {
      if (session && !started) diagnostic = (diagnostic + chunk).slice(-2048)
    })
    let buffer = ''
    let started = false
    let completed = false
    let message = ''
    let decision
    let failure
    function event(line) {
      if (!line.trim()) return
      const item = JSON.parse(line)
      if (item.type === 'thread.started') {
        if (started || !codexThreadId.test(item.thread_id) || (session && session !== item.thread_id)) {
          throw new Error('Unexpected Codex session ID.')
        }
        if (!session) bind(item.thread_id)
        started = true
      }
      if (ticket && started && !completed && item.type === 'item.completed' && item.item?.type === 'command_execution') {
        const next = supervisorSignal(item.item, ticket)
        if (next && decision) throw new Error('Multiple supervisor signals. Continue through Runs.')
        decision ??= next
      }
      if (item.type === 'item.completed' && item.item?.type === 'agent_message') message = item.item.text
      if (item.type === 'turn.completed') completed = true
      if (item.type === 'turn.failed' || item.type === 'error') {
        const reason = item.error?.message ?? item.message
        throw new Error(/usage limit|quota/i.test(reason) ? 'ChatGPT usage limit reached.' :
          'Codex could not complete the turn. Check the CLI and session.')
      }
    }
    function consume(chunk) {
      if (failure) return
      try {
        buffer += chunk
        if (buffer.length > 4 * 1024 * 1024) throw new Error('Codex event too large.')
        const lines = buffer.split('\n')
        buffer = lines.pop()
        for (const line of lines) event(line)
      } catch (error) {
        failure = error instanceof SyntaxError ? new Error('Invalid Codex event.') : error
        child.kill()
      }
    }
    child.stdout.setEncoding('utf8').on('data', consume)
    child.on('error', () => { failure = new Error('Codex CLI unavailable or interrupted.') })
    child.stdin.on('error', () => { failure ??= new Error('Could not send the Codex prompt.') })
    child.stdin.end(prompt)
    child.on('close', code => {
      consume('\n')
      if (failure) return reject(failure)
      if (code === 1 && session && !started && diagnostic.includes('thread ' + session + ' already has an active writer')) {
        return reject(new BusyThread())
      }
      if (code !== 0 || !started || !completed || typeof message !== 'string' || !message.trim()) {
        return reject(new Error('Incomplete Codex turn. Check the CLI version, model and session.'))
      }
      if (!ticket) return resolve(message)
      if (!decision || message.length > 32000) {
        return reject(new Error('Expected one supervisor signal and a short reply. Continue through Runs.'))
      }
      resolve({ ...decision, message })
    })
  })
}
