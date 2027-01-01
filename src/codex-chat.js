import { constants } from 'node:fs'
import { open, readdir, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { supervisorSignal } from './codex-cli.js'
import { codexThreadId } from './session-links.js'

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
export function chatReader(run) {
  const { thread, ticket } = run.launch.chat
  const since = Date.parse(run.updatedAt)
  let path, inode, turn
  let offset = 0
  let verified = false
  let pending = Buffer.alloc(0)

  function event({ type, timestamp, payload }) {
    if (!verified) {
      if (type !== 'session_meta' || payload.id !== thread) throw new Error('Unexpected supervisor thread.')
      verified = true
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
      if (item.type === 'UserMessage') turn.user = true
      if (turn.user && item.type === 'CommandExecution') {
        const signal = supervisorSignal(item, ticket)
        if (signal && turn.signal) turn.conflict = true
        turn.signal ??= signal
      }
    }
    if (payload.type === 'task_complete') {
      const completed = turn
      turn = null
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
