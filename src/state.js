import { createHash } from 'node:crypto'
import { linkSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'

const defaultHome = join(homedir(), '.config', 'dotvibe')
export const home = resolve(process.env.DOTVIBE_HOME || defaultHome)
export const registry = join(home, 'projects.json')
const configuration = join(home, 'configuration.json')
export const isolated = home !== defaultHome
const state = process.env.XDG_STATE_HOME || ''
export const history = isolated ? join(home, 'state', 'runs')
  : join(isAbsolute(state) ? state : join(homedir(), '.local/state'), 'dotvibe', 'runs')
const port = Number(process.env.DOTVIBE_FALLBACK_PORT)
export const fallbackPort = Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : 4242

export function browserOrigin(port) {
  if (isolated || (port !== fallbackPort && port !== 80)) return 'http://127.0.0.1:' + port
  return port === 80 ? 'http://vibe.localhost' : 'http://vibe.localhost:' + port
}

const xdg = process.env.XDG_RUNTIME_DIR || ''
const runtime = isAbsolute(xdg) ? xdg : join(homedir(), '.cache')
// Separate DOTVIBE_HOME workspaces can share a login session.
const profile = isolated ? createHash('sha256').update(home).digest('hex') : ''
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

function validateConfiguration(data) {
  const language = data?.dialogueLanguage
  if (typeof language !== 'string' || /[\r\n\u2028\u2029]/.test(language)) {
    throw new Error('Dialogue language must be a single line of text.')
  }
  return { dialogueLanguage: language.trim() ? language : 'English' }
}

export function readConfiguration() {
  try {
    return validateConfiguration(JSON.parse(readFileSync(configuration, 'utf8')))
  } catch (error) {
    if (error.code === 'ENOENT') return validateConfiguration({ dialogueLanguage: '' })
    throw new Error('Cannot read configuration.json. Check the file and reload.')
  }
}

export function saveConfiguration(data) {
  const saved = validateConfiguration(data)
  writeAtomic(configuration, JSON.stringify(saved) + '\n')
  return saved
}

export function install() {
  mkdirSync(home, { recursive: true, mode: 0o700 })
  try {
    writeAtomic(registry, '[]\n', { exclusive: true })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
}

function readConnection() {
  try {
    return JSON.parse(readFileSync(connection, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

export async function runningDaemon() {
  const info = readConnection()
  if (!info) return null
  // Both PID and port can be reused after a crash. Check the public instance
  // ID before sending the CLI secret or the current project path.
  try {
    process.kill(info.pid, 0)
    const response = await fetch(`http://127.0.0.1:${info.port}/`, {
      method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(2000)
    })
    if (response.headers.get('x-dotvibe-id') === info.id) return info
  } catch (error) {
    if (!['ESRCH', 'EPERM', 'ECONNREFUSED'].includes(error.cause?.code ?? error.code)) throw error
  }
  if (readConnection()?.secret === info.secret) rmSync(connection, { force: true })
  return null
}

export function claimDaemon(info, activated = false) {
  mkdirSync(dirname(connection), { recursive: true, mode: 0o700 })
  // systemd hands this port to only one service instance at a time. A
  // previous process may have crashed without releasing its record.
  if (activated && readConnection()?.port === info.port) {
    writeAtomic(connection, JSON.stringify(info))
    return true
  }
  try {
    writeAtomic(connection, JSON.stringify(info), { exclusive: true })
    return true
  } catch (error) {
    if (error.code === 'EEXIST') return false
    throw error
  }
}
