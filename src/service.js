import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createConnection } from 'node:net'
import { homedir, userInfo } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { browserOrigin, fallbackPort, home, isolated, writeAtomic } from './state.js'

const uid = process.getuid?.()
const unit = 'dotvibe-' + uid + '.socket'
const supported = !isolated && process.platform === 'linux' && uid > 0 &&
  process.env.XDG_RUNTIME_DIR === '/run/user/' + uid &&
  homedir() === userInfo().homedir && existsSync('/run/systemd/system')

export const daemon = fileURLToPath(new URL('./daemon.js', import.meta.url))
const quote = value => "'" + value.replaceAll("'", "'\\''") + "'"
// exec keeps the PID that systemd associates with the inherited socket.
export const launcher = 'exec ' + quote(process.execPath) + ' ' + quote(daemon) + '\n'

export function socketActive() {
  return supported && existsSync('/etc/systemd/system/' + unit) &&
    spawnSync('/usr/bin/systemctl', ['is-active', '--quiet', unit]).status === 0
}

export function portBusy(port) {
  return new Promise(resolve => {
    const socket = createConnection(port, '127.0.0.1')
    socket.once('connect', () => { socket.destroy(); resolve(true) })
    socket.once('error', error => resolve(error.code !== 'ECONNREFUSED'))
    socket.setTimeout(1000, () => { socket.destroy(); resolve(true) })
  })
}

async function confirm() {
  console.log('Enable http://vibe.localhost? This reserves local port 80 using systemd.')
  console.log('sudo will request administrator access. Choose no to use ' + browserOrigin(fallbackPort) + '.')
  const prompt = createInterface({ input: process.stdin, output: process.stdout })
  try {
    const answer = await prompt.question('Enable? [Y/n] ')
    return /^(y|yes)?$/i.test(answer.trim())
  } finally {
    prompt.close()
  }
}

function enable() {
  writeAtomic(join(home, 'launch.sh'), launcher)
  const script = fileURLToPath(new URL('./install-service.sh', import.meta.url))
  const result = spawnSync('/usr/bin/sudo', ['--', '/bin/sh', script], { stdio: 'inherit' })
  return result.status === 0 && socketActive()
}

export async function offerSocket(busy, ask, install) {
  if (busy) {
    console.log('Port 80 is already in use. Keeping the existing service untouched.')
    return false
  }
  if (!await ask()) return false
  if (install()) return true
  console.log('Could not enable port 80. Using port ' + fallbackPort + '.')
  return false
}

export async function installSocket() {
  if (!supported) return false
  if (socketActive()) {
    writeAtomic(join(home, 'launch.sh'), launcher)
    return true
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) return false
  return offerSocket(await portBusy(80), confirm, enable)
}
