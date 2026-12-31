import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)
const bin = fileURLToPath(new URL('../bin/dotvibe', import.meta.url))

// Keep a stable test address without taking the port of a developer's installation.
async function freePort() {
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const port = probe.address().port
  await new Promise(resolve => probe.close(resolve))
  return port
}

export async function workspace(t, { useDefaultConfig = false, withRuntime = true, stateHome, env } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'dotvibe test '))
  const home = useDefaultConfig ? join(root, '.config', 'dotvibe') : join(root, 'state')
  const runtime = withRuntime ? join(root, 'run') : undefined
  const port = useDefaultConfig ? await freePort() : undefined
  const a = join(root, 'Alpha')
  const b = join(root, 'Beta')
  await Promise.all([mkdir(a), mkdir(b)])

  async function cli(cwd, ...args) {
    const { stdout } = await run(process.execPath, [bin, ...args], {
      cwd, env: {
        ...process.env, ...env, HOME: root, USERPROFILE: root, XDG_RUNTIME_DIR: runtime,
        XDG_STATE_HOME: stateHome === 'absolute' ? join(root, 'history') : stateHome,
        DOTVIBE_HOME: useDefaultConfig ? undefined : home, DOTVIBE_FALLBACK_PORT: port, LANG: 'de_DE.UTF-8'
      },
      timeout: 10000
    })
    return stdout.trim()
  }

  t.after(async () => {
    await cli(root, 'stop').catch(() => {})
    await rm(root, { force: true, recursive: true })
  })

  async function connect(cwd = a) {
    const url = new URL(await cli(cwd, '--no-open'))
    const headers = { Authorization: 'Bearer ' + url.hash.slice(1), Origin: url.origin }
    function api(path, options = {}) {
      return fetch(new URL('/api/' + path, url), { headers, ...options })
    }
    return { url, api, headers, id: url.pathname.split('/')[2] }
  }

  return { root, home, runtime, port, a, b, cli, connect }
}
