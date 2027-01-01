import { constants, rmSync } from 'node:fs'
import { open, readdir, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { BusyThread, queueMessage, supervisorCli, supervisorSignal } from './codex-cli.js'
import { codexThreadId } from './session-links.js'
import { home, isolated, writeAtomic } from './state.js'

// Local Codex writes rollouts on the thread creation date in local time.
// Check adjacent dates for timezone differences, never search unrelated chats.
async function findLog(thread, createdAt) {
  if (!codexThreadId.test(thread)) throw new Error('Invalid supervisor thread.')
  const base = join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'sessions')
  for (const delta of [0, -1, 1]) {
    const date = new Date(Date.parse(createdAt) + delta * 86400000).toISOString().slice(0, 10)
    const folder = join(base, ...date.split('-'))
    try {
      if (await realpath(folder) !== folder) continue
      const names = (await readdir(folder)).filter(name => name.startsWith('rollout-') && name.endsWith('-' + thread + '.jsonl'))
      if (names.length > 1) throw new Error('Ambiguous supervisor thread.')
      if (names.length) return join(folder, names[0])
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
}

// Keep only the current turn's control data. A partial last line, a tool
// output without the matching command or a pasted reply cannot advance.
export function chatReader(run, queued) {
  const { thread, ticket } = queued ?? run.launch.chat
  const since = Date.parse(run.updatedAt)
  let path, inode, turn
  let offset = 0
  let verified = false
  let pending = Buffer.alloc(0)

  function event({ type, timestamp, payload }) {
    if (!verified) {
      if (type !== 'session_meta' || payload.id !== thread) throw new Error('Unexpected supervisor thread.')
      if (queued && payload.model_provider !== 'openai') throw new BusyThread()
      verified = true
      return
    }
    if (queued && type === 'turn_context') {
      // The queue uses the open session's settings, not exec's flags.
      queued.compatible = payload.cwd === run.folder && (!queued.model || queued.model === payload.model) &&
        (!queued.effort || queued.effort === payload.effort)
      return
    }
    if (type !== 'event_msg') return
    const { turn_id, thread_id, item } = payload
    if (payload.type === 'task_started') {
      turn = turn_id && Date.parse(timestamp) > since ? { id: turn_id } : null
      return
    }
    if (!turn || turn.id !== turn_id) return
    if (payload.type === 'item_completed' && thread_id === thread) {
      if (item.type === 'UserMessage' && (!queued || item.content.some(part => part.text === queued.message))) {
        turn.user = true
        if (queued) queued.started = true
      }
      if (turn.user && item.type === 'CommandExecution') {
        const signal = supervisorSignal(item, ticket)
        if (signal && turn.signal) turn.conflict = true
        turn.signal ??= signal
      }
    }
    if (queued && turn.user && payload.type === 'turn_aborted') throw new BusyThread()
    if (payload.type === 'task_complete') {
      const completed = turn
      turn = null
      if (queued && completed.user && !completed.signal) throw new BusyThread()
      if (!completed.signal) return
      const message = payload.last_agent_message
      if (completed.conflict || typeof message !== 'string' || !message.trim() || message.length > 32000) {
        throw new Error('Incomplete supervisor decision.')
      }
      return { ...completed.signal, message }
    }
  }

  return async function read() {
    path ??= await findLog(thread, run.createdAt)
    if (!path) return
    const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    try {
      const stat = await file.stat()
      inode ??= stat.ino
      if (!stat.isFile() || inode !== stat.ino || stat.size < offset) throw new Error('Supervisor log changed.')
      let decision
      while (offset < stat.size) {
        const data = Buffer.alloc(Math.min(stat.size - offset, 65536))
        const { bytesRead } = await file.read(data, 0, data.length, offset)
        if (!bytesRead) break
        offset += bytesRead
        pending = Buffer.concat([pending, data.subarray(0, bytesRead)])
        let end
        while ((end = pending.indexOf(10)) !== -1) {
          const line = pending.toString('utf8', 0, end)
          pending = pending.subarray(end + 1)
          if (!line.trim()) continue
          const result = event(JSON.parse(line))
          if (result && (!decision || decision.action === 'pause')) decision = result
        }
        if (pending.length > 4 * 1024 * 1024) throw new Error('Codex event too large.')
      }
      return decision
    } finally {
      await file.close()
    }
  }
}

// An interactive client can keep the writer lock between replies. Send a short
// reference through that client, keeping project text out of process arguments.
export async function queueSupervisor(record, choice, ticket, prompt, signal) {
  const { run, folder, sessions } = record
  const thread = sessions.primary.providerSessionId
  const prefix = isolated ? "DOTVIBE_HOME='" + home.replaceAll("'", "'\\''") + "' " : ''
  const command = prefix + supervisorCli + ' run instructions ' + run.id + ' ' + ticket
  const message = 'Continue the workflow. Run this command and follow the returned instructions. Stop if it fails.\n' + command
  const queued = { ...choice, thread, ticket, message }
  const read = chatReader(run, queued)
  await read()
  if (!queued.compatible || signal.aborted) throw new BusyThread()
  const path = join(folder, 'supervisor-turn.json')
  writeAtomic(path, JSON.stringify({ ticket, updatedAt: run.updatedAt, prompt }))
  try {
    await queueMessage(run.folder, thread, message, signal)
    const deadline = Date.now() + 30000
    while (queued.started || Date.now() < deadline) {
      const decision = await read()
      if (decision) return decision
      await delay(500, undefined, { signal })
    }
    throw new BusyThread()
  } finally {
    rmSync(path, { force: true })
  }
}
