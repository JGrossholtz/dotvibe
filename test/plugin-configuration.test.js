import test from 'node:test'
import assert from 'node:assert/strict'
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { workspace } from './setup.js'
import { prepare, put } from './plugin-setup.js'
import { parseManifest } from '../src/plugin-sources.js'

const configuration = {
  server: { type: 'url', label: 'Server URL' },
  team: { type: 'text', label: 'Team' }
}

test('configuration accepts only declared fields with a type and readable label', () => {
  const parse = configuration => parseManifest(JSON.stringify({ name: 'Relay', version: '1', configuration }), 'relay')
  assert.deepEqual(parse(configuration).configuration, configuration)
  for (const invalid of [false, [], { '?': configuration.team }, { team: null },
    { team: { label: ' ', type: 'text' } }, { server: { label: 'Server', type: 'script' } }]) {
    assert.throws(() => parse(invalid), /manifest/)
  }
})

test('Home keeps incompatible restored values for correction and withholds them from handlers', async t => {
  const { home, a, cli, connect } = await workspace(t)
  await cli(a, 'install')
  await cli(a, 'init')
  const { api, id } = await connect()
  const folder = join(home, 'catalog/relay')
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, 'index.cjs'), 'module.exports = ({ configuration }) => ({ text: configuration.server })')
  const plugin = 'projects/' + id + '/plugins/relay'
  const path = 'plugins/relay/configuration'
  const install = async type => {
    await writeFile(join(folder, 'plugin.json'), JSON.stringify({
      name: 'Relay', version: type, view: 'Summary', configuration: { server: { label: 'Server', type } }
    }))
    assert.ok((await api(plugin, put({ enabled: true }))).ok)
    return (await api(path)).json()
  }
  const initial = await install('text')
  const values = { server: 'original' }
  assert.ok((await api(path, put({ revision: initial.revision, values }))).ok)
  assert.ok((await api('plugins/relay', put({ installed: false }))).ok)
  const restored = await install('url')
  assert.deepEqual(restored.values, values)
  assert.match(restored.problem, /Server/)
  const response = await api(plugin + '/view')
  assert.equal(response.status, 400)
  assert.match(await response.text(), /Home/)
  const valid = { server: 'https://relay.example.org' }
  const fixed = await api(path, put({ revision: restored.revision, values: valid }))
  assert.equal((await fixed.json()).problem, undefined)
  assert.equal((await (await api(plugin + '/view')).json()).text, valid.server)
})

test('Home configures an installed plugin once while project settings and approvals stay independent', async t => {
  const { root, home, a, b, cli, connect } = await workspace(t)
  await cli(a, 'install')
  for (const root of [a, b]) {
    await cli(root, 'init')
    await prepare(root)
  }
  const { api, id } = await connect()
  const beta = (await connect(b)).id
  const folder = join(home, 'catalog/relay')
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, 'plugin.json'), JSON.stringify({
    name: 'Relay', version: '1', settings: { name: 'Project name' }, view: 'Summary', notifications: true, configuration
  }))
  await writeFile(join(folder, 'index.cjs'), `module.exports = ({ configuration, settings, type }) => {
    if (type === 'notifications') return { notifications: [{ stepId: 'review', label: configuration.team, text: 'Team' }] }
    return { text: [configuration.server, configuration.team, settings.name].join('/') }
  }`)
  const path = 'plugins/relay/configuration'
  const plugin = project => 'projects/' + project + '/plugins/relay'
  const get = async (target, options) => {
    const response = await api(target, options)
    assert.equal(response.status, 200)
    return response.json()
  }
  assert.equal((await api(path)).status, 404)
  await get('plugins/relay', put({ installed: true }))
  assert.equal((await api(path, { headers: {} })).status, 401)
  const first = await get(path)
  assert.deepEqual(first.fields, configuration)
  assert.deepEqual(first.values, {})
  const values = { team: 'Engineering', server: 'https://relay.example.org' }
  const save = values => put({ values, revision: first.revision })
  for (const invalid of [{ undeclared: 'X' }, { team: 42 }, { server: 'bad' },
    { server: 'file:///local' }, { server: 'https://key@relay.example.org' }]) {
    assert.equal((await api(path, save(invalid))).status, 400)
  }
  const saved = await get(path, save(values))
  assert.deepEqual(saved.values, values)
  assert.equal((await api(path, save({}))).status, 409)
  assert.equal((await api(plugin(id) + '/view')).status, 403)
  assert.equal((await api(plugin(beta) + '/view')).status, 403)
  for (const [project, name] of [[id, 'Alpha'], [beta, 'Beta']]) {
    await get(plugin(project), put({ enabled: true }))
    await get(plugin(project), put({ settings: { name } }))
    assert.equal((await get(plugin(project) + '/view')).text, 'https://relay.example.org/Engineering/' + name)
  }
  assert.deepEqual(await readdir(join(a, '.vibe/plugins/relay')), ['settings.json'])
  assert.deepEqual(JSON.parse(await readFile(join(a, '.vibe/plugins/relay/settings.json'), 'utf8')), { name: 'Alpha' })
  const notice = async () => (await get(plugin(id) + '/notifications')).notifications[0].label
  assert.equal(await notice(), 'Engineering')
  await get(path, put({ values: { ...values, team: 'Operations' }, revision: saved.revision }))
  assert.equal(await notice(), 'Operations')
  await get(plugin(id), put({ enabled: false }))
  assert.equal((await api(plugin(id) + '/view')).status, 403)
  await cli(a, 'stop')
  const restarted = (await connect()).api
  assert.equal((await (await restarted(plugin(beta) + '/view')).json()).text, 'https://relay.example.org/Operations/Beta')
  assert.doesNotMatch(JSON.stringify(await (await restarted('plugins')).json()), /Operations|relay\.example/)
  await restarted('plugins/relay', put({ installed: false }))
  assert.equal((await restarted(path)).status, 404)
  const alternative = join(root, 'alternative')
  await cp(folder, join(alternative, 'relay'), { recursive: true })
  await restarted('plugin-sources', put({ add: alternative }))
  assert.ok((await restarted('plugins/relay', put({ installed: true, source: alternative }))).ok)
  const fresh = await (await restarted(path)).json()
  assert.deepEqual(fresh.values, {})
  assert.ok((await restarted(path, put({ values: { team: 'Alternative' }, revision: fresh.revision }))).ok)
  await restarted('plugins/relay', put({ installed: false }))
  assert.ok((await restarted('plugins/relay', put({ installed: true, source: join(home, 'catalog') }))).ok)
  assert.equal((await (await restarted(path)).json()).values.team, 'Operations')
  assert.equal((await restarted(plugin(beta) + '/view')).status, 403)
})
