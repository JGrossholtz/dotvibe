import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { workspace } from './setup.js'

test('install only requests administrator access after confirmation on a free port', async () => {
  const { offerSocket } = await import('../src/service.js')
  const unexpected = () => assert.fail('Unexpected prompt or administrator request')
  assert.equal(await offerSocket(true, unexpected, unexpected), false)
  assert.equal(await offerSocket(false, () => false, unexpected), false)
  assert.equal(await offerSocket(false, () => true, () => false), false)
  assert.equal(await offerSocket(false, () => true, () => true), true)
})

test('the installer rejects additional flags', async t => {
  const { cli, root } = await workspace(t)
  await assert.rejects(cli(root, 'install', '--no-sudo'), { stderr: /Usage:/ })
})

test('the socket stays on loopback and systemd runs the service as the installing user', {
  skip: !existsSync('/usr/bin/systemd-analyze') || !process.getuid?.()
}, async t => {
  const { root } = await workspace(t)
  const uid = process.getuid()
  const unit = join(root, 'dotvibe-' + uid)
  // Run the installer in a temporary directory with no access to the service manager.
  const source = await readFile(new URL('../src/install-service.sh', import.meta.url), 'utf8')
  const script = source.replace('/etc/systemd/system', '"$HOME"').replaceAll('/usr/bin/systemctl', 'true')
  await promisify(execFile)('/bin/sh', ['-c', script], { env: { HOME: root, SUDO_UID: String(uid) } })
  const socket = await readFile(unit + '.socket', 'utf8')
  const service = await readFile(unit + '.service', 'utf8')
  assert.deepEqual(socket.match(/^ListenStream=.*$/gm), ['ListenStream=127.0.0.1:80'])
  assert.match(socket, new RegExp('WantedBy=user@' + uid + '[.]service'))
  assert.match(service, new RegExp('^User=' + uid + '$', 'm'))
  assert.match(service, /NoNewPrivileges=yes/)
  await promisify(execFile)('/usr/bin/systemd-analyze', ['verify', unit + '.socket', unit + '.service'])
})

test('a visit activates the daemon on the inherited socket and replaces a stale record', {
  skip: !existsSync('/usr/bin/systemd-socket-activate')
}, async t => {
  const { root, runtime, home, port, cli } = await workspace(t, { useDefaultConfig: true })
  const info = join(runtime, 'dotvibe', 'daemon.json')
  await mkdir(join(runtime, 'dotvibe'), { recursive: true })
  await mkdir(home, { recursive: true })
  await writeFile(join(home, 'projects.json'), '[]')
  await writeFile(info, JSON.stringify({ pid: 2147483647, port, secret: 'stale' }))
  const { launcher } = await import('../src/service.js')
  await writeFile(join(home, 'launch.sh'), launcher)
  const child = spawn('/usr/bin/systemd-socket-activate', [
    '-l', '127.0.0.1:' + port, '-E', 'HOME=' + root, '-E', 'XDG_RUNTIME_DIR=' + runtime,
    '/bin/sh', '.config/dotvibe/launch.sh'
  ], { cwd: root })
  t.after(() => child.kill())
  await once(child.stderr, 'data')
  const response = await fetch('http://127.0.0.1:' + port, {
    method: 'HEAD', signal: AbortSignal.timeout(3000)
  })
  const active = JSON.parse(await readFile(info))
  assert.equal(active.pid, child.pid)
  assert.equal(active.port, port)
  assert.equal(response.headers.get('x-dotvibe-id'), active.id)
  await cli(root, 'stop')
  assert.equal(existsSync(info), false)
})
