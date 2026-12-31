import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { workspace } from './setup.js'
import { put } from './plugin-setup.js'

async function offer(folder, id, name, version = '1') {
  const dir = join(folder, id)
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'plugin.json'), JSON.stringify({ name, version, view: 'Preview' }))
  await writeFile(join(dir, 'index.cjs'), 'module.exports = () => ({ text: ' + JSON.stringify(name) + ' })')
}

async function setup(t) {
  const env = await workspace(t)
  const { root, a, cli, connect } = env
  await cli(root, 'install')
  await cli(a, 'init')
  const { api, id } = await connect(a)
  const folder = join(root, 'Team plugins')
  await offer(folder, 'review', 'Code review')
  async function request(path, data, status = 200) {
    const response = await api(path, data && put(data))
    const result = await response.json()
    assert.equal(response.status, status, result.error)
    return result
  }
  return { ...env, api, request, folder, project: 'projects/' + id + '/plugins' }
}

test('sources persist per user, refresh offers and leave installed copies independent', async t => {
  const { api, request, folder, project, home, a, cli, connect } = await setup(t)
  await offer(folder, 'report', 'Generate report')
  await mkdir(join(folder, 'unrelated'))
  assert.equal((await api('plugin-sources', { headers: {} })).status, 401)
  assert.deepEqual(await request('plugin-sources'), [])
  const sources = await request('plugin-sources', { add: folder })
  assert.equal(sources[0].path, folder)
  assert.equal((await request('plugin-sources', { add: folder + '/' })).length, 1)
  const available = await request('plugins')
  assert.deepEqual(available.map(p => p.id), ['codex', 'multi-agent', 'notes', 'report', 'review'])
  assert.equal(available.at(-1).source, folder)
  assert.equal(available.at(-1).installed, false)
  assert.deepEqual(await readdir(join(a, '.vibe')), [])
  await request(project + '/review', { enabled: true, source: folder })
  await offer(folder, 'review', 'Updated review', '2')
  await offer(folder, 'report', 'Updated report', '2')
  assert.equal((await request('plugins')).find(p => p.id === 'report').version, '2')
  await cli(a, 'stop')
  const restarted = await connect(a)
  const call = async (path, data) => (await restarted.api(path, data && put(data))).json()
  assert.deepEqual(await call('plugin-sources'), sources)
  await rename(folder, folder + '-offline')
  assert.match((await call('plugin-sources'))[0].error, /unavailable/i)
  assert.deepEqual(await call('plugin-sources', { remove: folder }), [])
  const installed = await call('plugins')
  assert.deepEqual(installed.map(p => p.id), ['codex', 'multi-agent', 'notes', 'review'])
  assert.equal(installed.at(-1).source, folder)
  assert.equal(installed.at(-1).version, '1')
  assert.equal((await call(project + '/review/view')).text, 'Code review')
  assert.match(await readFile(join(home, 'plugins/review/plugin.json'), 'utf8'), /Code review/)
})

test('an ambiguous ID needs an explicit registered source for installation or activation', async t => {
  const { request, folder, root, project } = await setup(t)
  const other = join(root, 'other')
  await offer(other, 'review', 'Other review', '3')
  await request('plugin-sources', { add: folder })
  await request('plugin-sources', { add: other })
  const review = (await request('plugins')).find(p => p.id === 'review')
  assert.deepEqual(review.offers.map(item => item.source).sort(), [folder, other].sort())
  await request('plugins/review', { installed: true }, 409)
  await request(project + '/review', { enabled: true }, 409)
  await request(project + '/review', { enabled: true, source: root }, 409)
  await request(project + '/review', { enabled: true, source: other })
  assert.equal((await request(project + '/review/view')).text, 'Other review')
  await request('plugins/review', { installed: false })
  await request('plugin-sources', { remove: other })
  await request('plugins/review', { installed: true, source: other }, 409)
  await request('plugins/review', { installed: true, source: folder })
  assert.equal((await request('plugins')).find(p => p.id === 'review').version, '1')
})

test('invalid sources and malformed offers do not hide working packages', async t => {
  const { request, folder } = await setup(t)
  for (const add of ['../relative', 'https://github.com/example/plugins', folder + '-missing']) {
    await request('plugin-sources', { add }, 400)
  }
  await offer(folder, 'invalid', '')
  await offer(folder, 'notes', '')
  await request('plugin-sources', { add: folder })
  const list = await request('plugins')
  assert.match(list.find(p => p.id === 'invalid').error, /manifest/i)
  assert.equal(list.find(p => p.id === 'review').name, 'Code review')
  const { offers } = list.find(p => p.id === 'notes')
  assert.equal(offers.find(item => item.source === 'Bundled').name, 'Project notes')
  assert.match(offers.find(item => item.source === folder).error, /manifest/i)
  await request('plugins/notes', { installed: true, source: folder }, 400)
  await request('plugins/notes', { installed: true, source: 'Bundled' })
})

test('source selection rejects ambiguous IDs, stale choices and unregistered paths', async () => {
  const { chooseSource } = await import('../src/plugin-sources.js')
  const team = { source: '/team' }
  const local = { source: '/local' }
  assert.equal(chooseSource([team]), team)
  assert.equal(chooseSource([local, team], '/team'), team)
  assert.equal(chooseSource([local, team]), undefined)
  assert.equal(chooseSource([local], '/team'), undefined)
  assert.equal(chooseSource([], '/unknown'), undefined)
})

test('manifests only declare named text fields, supported events and boolean context', async () => {
  const { parseManifest } = await import('../src/plugin-sources.js')
  const parse = parts => parseManifest(JSON.stringify({ name: 'Example', version: '1', ...parts }), 'example')
  assert.deepEqual(parse({ settings: { name: 'Name' } }).fields, { name: 'Name' })
  for (const input of [{ name: '' }, { actions: [] }, { events: ['agent.deleted'] },
    { commands: { '../bad': 'List' } }, { context: 'yes' }, { stepFields: { title: true } }]) {
    assert.throws(() => parse(input), /invalid plugin manifest/i)
  }
})
