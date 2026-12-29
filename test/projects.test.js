import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { access, readFile, readdir, rename, rmdir, stat, symlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { delimiter, dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { workspace } from './setup.js'

test('the checkout command opens the current project in the default browser', {
  skip: process.platform !== 'linux'
}, async t => {
  const { root, home, runtime, a, cli, connect } = await workspace(t)
  await cli(a, 'install')
  await cli(a, 'init')
  await writeFile(join(root, 'xdg-open'), '#!/bin/sh\nprintf "%s" "$1" > opened-url\n', { mode: 0o700 })
  const path = [join(import.meta.dirname, '../bin'), root, dirname(process.execPath)].join(delimiter)
  await promisify(execFile)('dotvibe', [], {
    cwd: a, env: { PATH: path, DOTVIBE_HOME: home, XDG_RUNTIME_DIR: runtime }, timeout: 5000
  })
  const opened = new URL(await readFile(join(a, 'opened-url'), 'utf8'))
  const { url } = await connect(a)
  assert.equal(opened.origin, url.origin)
  assert.equal(opened.pathname, url.pathname)
  assert.ok(opened.hash)
})

test('init before install leaves both the registry and project untouched', async t => {
  const { cli, a, home } = await workspace(t)
  for (const command of ['init', '--no-open']) {
    await assert.rejects(cli(a, command), { stderr: /dotvibe install/ })
  }
  await assert.rejects(access(join(a, '.vibe')))
  await assert.rejects(access(join(home, 'projects.json')))
})

test('the registry persists while the private daemon file follows the user session', async t => {
  const { root, runtime, cli, a, connect } = await workspace(t, { useDefaultConfig: true })
  const config = join(root, '.config', 'dotvibe')
  const connection = join(runtime, 'dotvibe', 'daemon.json')
  await cli(a, 'install')
  await cli(a, 'init')
  const { id } = await connect(a)
  const registry = JSON.parse(await readFile(join(config, 'projects.json'), 'utf8'))
  assert.deepEqual(registry, [{ id, root: a }])
  assert.deepEqual(await readdir(config), ['projects.json'])
  const info = JSON.parse(await readFile(connection, 'utf8'))
  if (process.platform !== 'win32') {
    assert.equal((await stat(dirname(connection))).mode & 0o777, 0o700)
    assert.equal((await stat(connection)).mode & 0o777, 0o600)
  }
  await cli(a, 'stop')
  await assert.rejects(access(connection), { code: 'ENOENT' })
  await rmdir(dirname(connection))
  assert.equal((await connect(a)).id, id)
  const restarted = JSON.parse(await readFile(connection, 'utf8'))
  assert.ok(info.secret && restarted.secret && info.secret !== restarted.secret)
  assert.deepEqual((await readdir(root)).filter(name => name.startsWith('.')), ['.config'])
})

test('without XDG_RUNTIME_DIR the daemon uses a private user cache', async t => {
  const { root, home, cli, a } = await workspace(t, { useDefaultConfig: true, withRuntime: false })
  await cli(a, 'install')
  const connection = join(root, '.cache', 'dotvibe', 'daemon.json')
  await access(connection)
  assert.deepEqual(await readdir(home), ['projects.json'])
  await cli(a, 'stop')
  await assert.rejects(access(connection), { code: 'ENOENT' })
})

test('setup is idempotent and uses the real project path across restarts', async t => {
  const { a, b, root, home, runtime, cli, connect } = await workspace(t)
  await Promise.all([cli(a, 'install'), cli(b, 'install')])
  assert.deepEqual(await readdir(home), ['projects.json'])
  await assert.rejects(access(join(runtime, 'dotvibe', 'daemon.json')), { code: 'ENOENT' })
  await Promise.all([cli(a, 'init'), cli(b, 'init')])
  const file = join(a, '.vibe', 'skills.md')
  await writeFile(file, 'existing content')
  const alias = join(root, 'Alias')
  await symlink(a, alias, 'dir')
  const { url, id } = await connect(a)
  assert.ok(id)
  assert.equal(url.pathname, '/projects/' + id)
  assert.equal((await connect(alias)).id, id)
  assert.equal((await connect(root)).url.pathname, '/')
  await cli(root, 'stop')
  await cli(alias, 'init')
  await cli(root, 'install')
  assert.equal(await readFile(file, 'utf8'), 'existing content')
  const registry = JSON.parse(await readFile(join(home, 'projects.json')))
  assert.equal(registry.length, 2)
  assert.deepEqual(registry.find(p => p.root === a), { id, root: a })
  await rename(b, join(root, 'Moved'))
  const { api } = await connect()
  const projects = await (await api('projects')).json()
  assert.equal(projects.find(p => p.id === id).available, true)
  assert.equal(projects.find(p => p.root === b).available, false)
})

test('a reused daemon PID and port do not break reopening a registered project', async t => {
  const { a, runtime, cli, connect } = await workspace(t, { useDefaultConfig: true })
  await cli(a, 'install')
  await cli(a, 'init')
  const { id } = await connect(a)
  await cli(a, 'stop')

  const credentials = []
  const other = createServer((req, res) => {
    if (req.headers.authorization) credentials.push(req.headers.authorization)
    res.end('{}')
  })
  other.listen(0, '127.0.0.1')
  await once(other, 'listening')
  t.after(() => other.close())
  await writeFile(join(runtime, 'dotvibe', 'daemon.json'), JSON.stringify({
    port: other.address().port, pid: process.pid, id: crypto.randomUUID(), secret: 'stale'
  }))
  const reopened = await connect(a)
  assert.deepEqual(credentials, [])
  assert.equal(reopened.id, id)
})

test('only the CLI may register folders, and the web API requires a local token', async t => {
  const { a, root, cli, connect } = await workspace(t)
  await cli(a, 'install')
  const { api, headers, url } = await connect(root)
  assert.equal((await api('projects', { headers: {} })).status, 401)
  assert.equal((await api('projects', { headers: { ...headers, Origin: 'https://example.org' } })).status, 403)
  assert.equal((await api('register', { method: 'POST', body: JSON.stringify({ root: a }) })).status, 403)
  assert.equal((await api('stop', { method: 'POST' })).status, 403)
  assert.deepEqual(await (await api('projects')).json(), [])
  const page = await fetch(url)
  assert.match(await page.text(), /<html lang="en">/)
  for (const path of ['/daemon.json', '/projects.json', '/src/server.js', '/.git/config']) {
    assert.equal((await fetch(new URL(path, url))).status, 404)
  }
})

test('install upgrades the previous random address without losing registered folders', async t => {
  const { root, runtime, port, cli, a, connect } = await workspace(t, { useDefaultConfig: true })
  await cli(a, 'install')
  await cli(a, 'init')
  const { id } = await connect(a)
  await cli(a, 'stop')
  const old = createServer((req, res) => {
    res.setHeader('X-Dotvibe-Id', 'previous')
    if (req.url === '/api/stop' && req.headers.authorization === 'Bearer previous') old.close()
    res.end('{}')
  })
  old.listen(0, '127.0.0.1')
  await once(old, 'listening')
  t.after(() => old.close())
  await writeFile(join(runtime, 'dotvibe', 'daemon.json'), JSON.stringify({
    port: old.address().port, pid: process.pid, id: 'previous', secret: 'previous'
  }))
  const output = await cli(root, 'install')
  assert.ok(output.includes('http://vibe.localhost:' + port))
  assert.equal(old.listening, false)
  assert.equal((await connect(a)).id, id)
})

test('the standard fallback address uses port 4242 and the short address omits port 80', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, ['--input-type=module', '-e', `
    import { browserOrigin, fallbackPort } from './src/state.js'
    console.log(browserOrigin(fallbackPort), browserOrigin(80))
  `], {
    cwd: join(import.meta.dirname, '..'),
    env: { ...process.env, DOTVIBE_HOME: undefined, DOTVIBE_FALLBACK_PORT: undefined }
  })
  assert.equal(stdout.trim(), 'http://vibe.localhost:4242 http://vibe.localhost')
})
