import { createHash } from 'node:crypto'
import { existsSync, linkSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'

const defaultHome = join(homedir(), '.config', 'dotvibe')
export const home = resolve(process.env.DOTVIBE_HOME || defaultHome)
export const registry = join(home, 'projects.json')

const xdg = process.env.XDG_RUNTIME_DIR || ''
const runtime = isAbsolute(xdg) ? xdg : join(homedir(), '.cache')
// Separate DOTVIBE_HOME workspaces can share a login session.
const profile = home === defaultHome ? '' : createHash('sha256').update(home).digest('hex')
export const connection = join(runtime, 'dotvibe', profile, 'daemon.json')

// Publish only complete files. A hard link claims a new name exclusively.
export function writeAtomic(file, data, { exclusive = false } = {}) {
  const temp = file + '.' + crypto.randomUUID()
  try {
    writeFileSync(temp, data, { flag: 'wx', mode: 0o600 })
    if (exclusive) linkSync(temp, file)
    else renameSync(temp, file)
  } finally {
    rmSync(temp, { force: true })
  }
}

export function install() {
  mkdirSync(home, { recursive: true, mode: 0o700 })
  try {
    writeAtomic(registry, '[]\n', { exclusive: true })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
}

export function runningDaemon() {
  try {
    const info = JSON.parse(readFileSync(connection, 'utf8'))
    process.kill(info.pid, 0)
    return info
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ESRCH') return null
    throw error
  }
}

export function claimDaemon(info) {
  mkdirSync(dirname(connection), { recursive: true, mode: 0o700 })
  if (existsSync(connection) && !runningDaemon()) rmSync(connection, { force: true })
  try {
    writeAtomic(connection, JSON.stringify(info), { exclusive: true })
    return true
  } catch (error) {
    if (error.code === 'EEXIST') return false
    throw error
  }
}
