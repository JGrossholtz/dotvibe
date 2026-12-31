import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { prepare, put } from './plugin-setup.js'

// Each workspace has its own CLI and scripted JSONL turns. Never contact an account.
export async function fakeCodex({ root, a, connect }) {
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
const prompt = fs.readFileSync(0, 'utf8')
const turns = JSON.parse(fs.readFileSync(file('turns')))
const turn = turns.shift()
fs.writeFileSync(file('turns'), JSON.stringify(turns))
const keys = ['CODEX_API_KEY', 'OPENAI_API_KEY', 'OPENAI_BASE_URL'].filter(key => process.env[key])
fs.appendFileSync(file('calls'), JSON.stringify({ args, prompt, cwd: process.cwd(), keys }) + '\\n')
if (!turn) process.exit(2)
const emit = item => console.log(JSON.stringify(item))
emit({ type: 'thread.started', thread_id: turn.id })
if (turn.delay) setTimeout(() => {}, 60000)
if (turn.error) {
  emit({ type: 'turn.failed', error: { message: turn.error } })
  process.exit(1)
}
const text = typeof turn.reply === 'string' ? turn.reply : JSON.stringify(turn.reply)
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
  return { request, script, calls, login }
}
