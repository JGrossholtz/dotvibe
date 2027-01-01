import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { prepare, put } from './plugin-setup.js'

// Each workspace has its own CLI and scripted JSONL turns. Never contact an account.
export async function fakeCodex({ root, a, connect, cli }) {
  await prepare(a)
  const bin = join(root, '.local/bin')
  await mkdir(bin, { recursive: true })
  await writeFile(join(bin, 'codex'), `#!/usr/bin/env node
const fs = require('node:fs')
const file = name => process.env.HOME + '/' + name
const args = process.argv.slice(2)
if (args.includes('login')) {
  console.error(fs.readFileSync(file('login'), 'utf8'))
  process.exit(0)
}
const queued = args[0] === 'queue'
const prompt = queued ? '' : fs.readFileSync(0, 'utf8')
const turns = JSON.parse(fs.readFileSync(file('turns')))
const turn = queued ? null : turns.shift()
fs.writeFileSync(file('turns'), JSON.stringify(turns))
const keys = ['CODEX_API_KEY', 'OPENAI_API_KEY', 'OPENAI_BASE_URL'].filter(key => process.env[key])
fs.appendFileSync(file('calls'), JSON.stringify({ args, prompt, cwd: process.cwd(), keys }) + '\\n')
if (queued) process.exit(0)
if (!turn) process.exit(2)
if (turn.busy) {
  console.error('Error: thread/resume: thread/resume failed: thread ' + turn.id + ' already has an active writer (code -32600)')
  process.exit(1)
}
const emit = item => console.log(JSON.stringify(item))
emit({ type: 'thread.started', thread_id: turn.id })
if (turn.delay) setTimeout(() => {}, 60000)
if (turn.hold) {
  const wait = setInterval(() => {
    if (fs.existsSync(file('release'))) clearInterval(wait)
  }, 50)
}
if (turn.error) {
  emit({ type: 'turn.failed', error: { message: turn.error } })
  process.exit(1)
}
const text = typeof turn.reply === 'string' ? turn.reply : turn.reply.message
const ticket = /dotvibe run signal ([0-9a-f-]{36}) /.exec(prompt)?.[1]
if (ticket && turn.inspect) {
  const run = prompt.match(/dotvibe run current ([0-9a-f-]{36})/)[1]
  const current = require('node:child_process').execFileSync('dotvibe', ['run', 'current', run])
  if (JSON.parse(current).status !== 'running') process.exit(2)
}
if (ticket && turn.reply?.action) {
  const args = ['run', 'signal', ticket, turn.reply.action]
  if (turn.reply.transition) args.push(turn.reply.transition)
  const output = require('node:child_process').execFileSync('dotvibe', args, { encoding: 'utf8' })
  emit({ type: 'item.completed', item: { type: 'command_execution', status: 'completed', exit_code: 0,
    command: "/bin/bash -lc 'dotvibe " + args.join(' ') + "'", aggregated_output: output } })
}
emit({ type: 'item.completed', item: { type: 'agent_message', text } })
emit({ type: 'turn.completed' })
`, { mode: 0o755 })
  const login = status => writeFile(join(root, 'login'), status)
  const script = turns => writeFile(join(root, 'turns'), JSON.stringify(turns))
  const calls = async () => (await readFile(join(root, 'calls'), 'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse)
  await login('Logged in using ChatGPT')
  await writeFile(join(root, 'calls'), '')
  await script([])
  async function request(path, data, folder = a) {
    const { api, id } = await connect(folder)
    return api('projects/' + id + '/' + path, data && put(data))
  }
  async function chat(thread, prompt, context = {}) {
    const ticket = prompt.match(/dotvibe run signal ([0-9a-f-]{36}) pause/)[1]
    const date = new Date().toISOString().slice(0, 10).replaceAll('-', '/')
    const dir = join(root, '.codex/sessions', date)
    await mkdir(dir, { recursive: true })
    const log = join(dir, 'rollout-2027-01-01T10-10-10-' + thread + '.jsonl')
    const append = line => appendFile(log, JSON.stringify({ timestamp: new Date().toISOString(), ...line }) + '\n')
    await append({ type: 'session_meta', payload: { id: thread, cwd: a, model_provider: 'openai' } })
    await append({ type: 'turn_context', payload: { cwd: a, ...context } })
    return async (action, message, { exit, source = thread, key = ticket, pasted, failed } = {}) => {
      const turn_id = crypto.randomUUID()
      const event = (type, extra) => append({ type: 'event_msg', payload: { type, turn_id, ...extra } })
      const item = item => event('item_completed', { thread_id: source, item })
      await event('task_started')
      await item({ type: 'UserMessage', content: [{ type: 'text', text: pasted || 'Yes' }] })
      if (action) {
        const words = ['run', 'signal', key, action, ...(exit ? [exit] : [])]
        const output = await cli(a, ...words)
        const command = { type: 'CommandExecution', command: ['/bin/bash', '-lc', 'dotvibe ' + words.join(' ')],
          status: failed ? 'failed' : 'completed', exit_code: failed ? 1 : 0, aggregated_output: output }
        await item(command)
      }
      return () => event('task_complete', { last_agent_message: message })
    }
  }
  return { request, script, calls, login, chat }
}
