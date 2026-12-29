import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, readFile, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { workspace } from './setup.js'

test('agent writes stay under the project and protect external changes', async t => {
  const { cli, a, b, connect } = await workspace(t)
  await cli(a, 'install')
  await cli(a, 'init')
  const { api, id } = await connect()
  const path = 'projects/' + id + '/agent'
  const save = (value, revision = null) => api(path, { method: 'PUT', body: JSON.stringify({ value, revision }) })
  assert.deepEqual(await (await api(path)).json(), { value: '', revision: null })
  assert.equal((await save('  ')).status, 400)
  const text = '# Project\n\nUse the team style guide.\n'
  const saved = await (await save(text)).json()
  assert.equal(saved.value, text)
  assert.ok(saved.revision)
  const file = join(a, '.vibe/agents/project/AGENT.md')
  assert.equal(await readFile(file, 'utf8'), text)
  await writeFile(file, 'Another change')
  assert.equal((await save('Stale', saved.revision)).status, 409)
  assert.equal(await readFile(file, 'utf8'), 'Another change')
  assert.equal((await api('projects/invalid/agent')).status, 404)
  await cli(b, 'init')
  const other = await connect(b)
  await symlink(join(a, '.vibe/agents'), join(b, '.vibe/agents'), 'dir')
  const otherPath = 'projects/' + other.id + '/agent'
  assert.equal((await api(otherPath)).status, 400)
  assert.equal((await api(otherPath, { method: 'PUT', body: JSON.stringify(saved) })).status, 400)
})

test('loading a non-text file never authorizes overwriting it', async t => {
  const { cli, a, connect } = await workspace(t)
  await cli(a, 'install')
  await cli(a, 'init')
  const { api, id } = await connect()
  const dir = join(a, '.vibe/agents/project')
  await mkdir(dir, { recursive: true })
  const raw = Buffer.from([255, 254, 0])
  await writeFile(join(dir, 'AGENT.md'), raw)
  const path = 'projects/' + id + '/agent'
  assert.equal((await api(path)).status, 400)
  assert.equal((await api(path, { method: 'PUT', body: '{"value":"New","revision":null}' })).status, 400)
  assert.deepEqual(await readFile(join(dir, 'AGENT.md')), raw)
})
