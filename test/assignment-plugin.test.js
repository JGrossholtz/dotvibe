import test from 'node:test'
import assert from 'node:assert/strict'
import { cp, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { workspace } from './setup.js'
import { example, put } from './plugin-setup.js'
import { roster } from './assignment-plugin.js'
import { inactiveContributions } from '../src/plugin-fields.js'

test('changing project or account rules during validation preserves the original profile', async t => {
  const { home, a } = await workspace(t)
  const previous = process.env.DOTVIBE_HOME
  process.env.DOTVIBE_HOME = home
  t.after(() => {
    if (previous === undefined) delete process.env.DOTVIBE_HOME
    else process.env.DOTVIBE_HOME = previous
  })
  const { configurePlugin, pluginConfiguration } = await import('../src/plugins.js')
  const { saveProfile } = await import('../src/profiles.js')
  const project = { root: a, id: crypto.randomUUID() }
  await roster(home, `module.exports = ({ configuration, settings }) =>
    ({ metadata: { policy: configuration.policy || settings.policy || 'original' } })`)
  const manifest = join(home, 'catalog/roster/plugin.json')
  const data = JSON.parse(await readFile(manifest, 'utf8'))
  data.settings = { policy: 'Project policy' }
  data.configuration = { policy: { label: 'Account policy', type: 'text' } }
  await writeFile(manifest, JSON.stringify(data))
  configurePlugin(project, 'roster', { enabled: true })
  const save = draft => saveProfile(project, 'roster', 'dev', draft)
  const saved = await save({ revision: null, name: 'Dev', instructions: 'Original' })
  const edit = { ...saved, instructions: 'Updated' }
  const first = save(edit)
  configurePlugin(project, 'roster', { settings: { policy: 'new' } })
  await assert.rejects(first, { status: 409 })
  const second = save(edit)
  const { revision } = pluginConfiguration('roster')
  pluginConfiguration('roster', { revision, values: { policy: 'strict' } })
  await assert.rejects(second, { status: 409 })
  assert.equal(await readFile(join(a, '.vibe/agents/dev/AGENT.md'), 'utf8'), 'Original')
  assert.equal((await save(edit)).values.policy, 'strict')
})

test('a different installed version without assignment support cannot be fixed by enabling it again', () => {
  const graph = example()
  graph.instances.audit = { name: 'Audit', agent: 'project', plugin: 'roster' }
  graph.steps[0].instance = 'audit'
  const [missing] = inactiveContributions(graph, [{ id: 'roster', name: 'Roster', installed: true, enabled: true }])
  assert.equal(missing.available, false)
  assert.match(missing.status, /assignment support/)
})

async function setup(t, handler) {
  const env = await workspace(t)
  const { home, a, cli, connect } = env
  await cli(a, 'install')
  await cli(a, 'init')
  await roster(home, handler)
  const { api, id } = await connect()
  async function request(resource, body, status = 200) {
    const response = await api('projects/' + id + '/' + resource, body && put(body))
    const result = await response.json()
    assert.equal(response.status, status, result.error)
    return result
  }
  await request('agent', { value: 'Private text', revision: null })
  await request('plugins/roster', { enabled: true })
  return { ...env, request, api }
}

test('a local assignment plugin controls profile settings, context and its own session references', async t => {
  const { request, a, cli } = await setup(t)
  const { fields, profiles } = await request('plugins/roster/editor')
  assert.equal(fields[0].label, 'Team color')
  assert.equal(profiles[0].instructions, 'Private text')
  await request('plugins/multi-agent', { enabled: true }, 409)
  const path = 'plugins/roster/profiles/dev'
  const edit = { name: 'Reserved', revision: null, instructions: 'Private text' }
  assert.match((await request(path, edit, 400)).error, /different person/)
  const saved = await request(path, { ...edit, name: 'Developer' })
  assert.equal(saved.values.team, 'blue')
  const metadata = JSON.parse(await readFile(join(a, '.vibe/plugins/roster/agents.json'), 'utf8'))
  assert.deepEqual(metadata.dev, { name: 'Developer', team: 'blue' })
  const value = example()
  value.instances.audit = { name: 'Audit', agent: 'dev', plugin: 'roster' }
  value.steps[0].instance = 'audit'
  await request('workflow', { value, revision: null })
  assert.deepEqual((await request('start')).context, ['Roster\naudit'])
  await request('plugins/roster', { enabled: false })
  await assert.rejects(readFile(join(a, '.vibe/plugins/roster/settings.json')), { code: 'ENOENT' })
  assert.deepEqual(JSON.parse(await readFile(join(a, '.vibe/plugins/roster/agents.json'), 'utf8')), metadata)
  assert.equal(await readFile(join(a, '.vibe/agents/dev/AGENT.md'), 'utf8'), 'Private text')
  await request('plugins/roster/editor', null, 403)
  await request(path, saved, 403)
  await request('plugins/multi-agent', { enabled: true })
  const preview = await request('start')
  const rows = JSON.parse(await cli(a, 'plugin', 'agents', 'assignments'))
  assert.equal(rows[0].instanceId, 'primary')
  assert.equal(preview.delegated, false)
  assert.deepEqual(preview.fallbackSteps, ['review'])
  const draft = await request('workflow')
  assert.equal(draft.value.steps[0].instance, 'audit')
  const savedGraph = (await request('workflow', draft)).value
  assert.equal(savedGraph.steps[0].instance, 'primary')
  assert.equal(savedGraph.instances.audit, undefined)
})

test('an editor cannot replace instructions or request writes from a read-only operation', async t => {
  const { request, a } = await setup(t, `module.exports = () => ({
    metadata: {}, instructions: 'Replacement', files: [{ path: 'example.md', text: 'Write' }]
  })`)
  await request('plugins/roster/editor', null, 400)
  await request('plugins/roster/profiles/new', { revision: null, name: 'New', instructions: 'New' }, 400)
  assert.equal((await request('agent')).value, 'Private text')
  await assert.rejects(readFile(join(a, '.vibe/agents/new/AGENT.md')), { code: 'ENOENT' })
  await assert.rejects(readFile(join(a, '.vibe/example.md')), { code: 'ENOENT' })
})

test('invalid field dependencies fail before the editor reaches the browser', async t => {
  const { request } = await setup(t, `module.exports = () => ({
    fields: [{ key: 'city', label: 'City', dependsOn: 'country', options: {} }]
  })`)
  await request('plugins/roster/editor', null, 400)
})

test('only independent or dependent leaf choices with a single value can be overridden', async t => {
  const field = { key: 'city', label: 'City', options: [], stepOverride: true }
  for (const fields of [
    [{ ...field, stepOverride: 'true' }],
    [{ ...field, groupKey: 'country' }],
    [field, { key: 'street', label: 'Street', dependsOn: 'city', options: {} }]
  ]) {
    const { request } = await setup(t, `module.exports = () => ({ fields: ${JSON.stringify(fields)} })`)
    await request('plugins/roster/editor', null, 400)
  }
})

test('an installed assignment editor uses its saved package until reinstalled and reapproved', async t => {
  const { request, home, api } = await setup(t)
  const path = join(home, 'plugins/roster')
  const base = join(home, 'catalog/roster')
  for (const file of ['plugin.json', 'index.cjs']) {
    assert.equal(await readFile(join(path, file), 'utf8'), await readFile(join(base, file), 'utf8'))
  }
  assert.equal(await readFile(join(path, 'source.txt'), 'utf8'), join(home, 'catalog'))
  await roster(home, 'module.exports = () => ({ fields: [] })')
  assert.equal((await request('plugins/roster/editor')).fields[0].label, 'Team color')
  await request('plugins/roster', { enabled: false })
  assert.equal((await request('plugins')).find(p => p.id === 'roster').installed, true)
  await request('plugins/roster', { enabled: true })
  for (const installed of [false, true]) {
    const response = await api('plugins/roster', put({ installed }))
    assert.equal(response.status, 200)
    if (!installed) await assert.rejects(readFile(join(path, 'plugin.json')), { code: 'ENOENT' })
  }
  await request('plugins/roster/editor', null, 403)
  await request('plugins/roster', { enabled: true })
  assert.deepEqual((await request('plugins/roster/editor')).fields, [])
})

test('a paused run explains how to restore a missing capability before resuming', async t => {
  const { home, request, api, a, cli } = await setup(t)
  const value = example()
  value.instances.audit = { name: 'Audit', agent: 'project', plugin: 'roster' }
  value.steps[0].instance = 'audit'
  await request('workflow', { value, revision: null })
  const run = async (...args) => JSON.parse(await cli(a, 'run', ...args))
  const { id } = await run('begin')
  await run('pause', id, 'Wait for review')
  const remove = () => api('plugins/roster', put({ installed: false }))
  assert.ok((await remove()).ok)
  assert.match((await request('runs/' + id)).problem, /roster/i)
  await writeFile(join(home, 'catalog/roster/plugin.json'), JSON.stringify({
    name: 'Roster', version: '2', stepFields: { focus: 'Focus' }
  }))
  await request('plugins/roster', { enabled: true })
  const message = /compatible version of roster.*assignment/i
  assert.match((await run('show', id)).problem, message)
  await assert.rejects(run('resume', id), message)
  assert.equal((await request('runs/' + id)).status, 'paused')
  assert.ok((await remove()).ok)
  await roster(home)
  await request('plugins/roster', { enabled: true })
  assert.equal((await run('show', id)).problem, undefined)
  assert.equal((await run('resume', id)).status, 'running')
})

test('upgrading an editor to a field-only plugin preserves its active step data', async t => {
  const { home, request, api, a, cli } = await setup(t)
  const value = example({ roster: { focus: 'Testing' } })
  value.instances.audit = { name: 'Audit', agent: 'project', plugin: 'roster' }
  const draft = await request('workflow', { value, revision: null })
  await api('plugins/roster', put({ installed: false }))
  const folder = join(home, 'catalog/roster')
  await writeFile(join(folder, 'plugin.json'), JSON.stringify({
    name: 'Roster', version: '2', stepFields: { focus: 'Focus' },
    stepContributions: { focus: { prompt: 'Check {value}' } }
  }))
  await request('plugins/roster', { enabled: true })
  const preview = await request('start')
  assert.deepEqual(preview.ignoredPlugins, [])
  assert.match(preview.stepPrompts[0].text, /Check Testing/)
  const run = JSON.parse(await cli(a, 'run', 'begin', '--revision', preview.revision))
  assert.deepEqual(run.pluginIds, ['roster'])
  const saved = (await request('workflow', draft)).value
  assert.deepEqual(saved.steps[0].plugins, value.steps[0].plugins)
  assert.equal(saved.instances.audit, undefined)
})

test('invalid Home configuration prevents delegated starts even without a context handler', async t => {
  const { home, request, api, a, cli } = await setup(t)
  const manifest = join(home, 'catalog/roster/plugin.json')
  const info = JSON.parse(await readFile(manifest, 'utf8'))
  const config = 'plugins/roster/configuration'
  async function reinstall(type) {
    assert.ok((await api('plugins/roster', put({ installed: false }))).ok)
    await writeFile(manifest, JSON.stringify({
      ...info, context: false, configuration: { host: { type, label: 'Server' } }
    }))
    await request('plugins/roster', { enabled: true })
    return (await api(config)).json()
  }
  const original = await reinstall('text')
  await api(config, put({ revision: original.revision, values: { host: 'local' } }))
  const value = example()
  value.instances.audit = { name: 'Audit', agent: 'project', plugin: 'roster' }
  value.steps[0].instance = 'audit'
  await request('workflow', { value, revision: null })
  const restored = await reinstall('url')
  assert.match((await request('start', null, 400)).error, /Home/)
  await assert.rejects(cli(a, 'run', 'begin'), /Home/)
  assert.deepEqual(JSON.parse(await cli(a, 'run', 'list')), [])
  assert.ok((await api(config, put({ revision: restored.revision, values: { host: 'https://example.org' } }))).ok)
  assert.ok((await request('start')).delegated)
})

test('a copied prompt pins the legacy assignment owner even when neither editor adds context', async t => {
  const { a, cli, home, request } = await setup(t, 'module.exports = () => ({})')
  const value = example()
  value.instances.audit = { name: 'Audit', agent: 'project' }
  value.steps[0].instance = 'audit'
  await request('workflow', { value, revision: null })
  const before = await request('start')
  await request('plugins/roster', { enabled: false })
  const other = join(home, 'catalog/other')
  await cp(join(home, 'catalog/roster'), other, { recursive: true })
  await request('plugins/other', { enabled: true })
  const after = await request('start')
  assert.deepEqual(before.context, after.context)
  assert.notEqual(before.revision, after.revision)
  await assert.rejects(cli(a, 'run', 'begin', '--revision', before.revision), /fresh Start/)
  assert.deepEqual(JSON.parse(await cli(a, 'run', 'list')), [])
  const run = JSON.parse(await cli(a, 'run', 'begin', '--revision', after.revision))
  assert.equal(run.assignmentPlugin, 'other')
  assert.ok((await request('runs/' + run.id + '/snapshot'))['skills.md'])
})

test('the owning plugin resolves a frozen assignment without receiving conversation IDs', async t => {
  const { a, cli, request } = await setup(t, `module.exports = request => {
    if (JSON.stringify(request).includes('secret')) throw Error('Unexpected disclosure')
    if (request.type === 'resolve' && request.instanceId === 'audit') {
      if (!request.bound) throw Error('Ask the team before opening a seat.')
      return { action: 'resume', providerSessionId: 'foreign' }
    }
    return {}
  }`)
  const value = example()
  value.instances.audit = { name: 'Audit', agent: 'project', plugin: 'roster' }
  value.steps[0].instance = 'audit'
  await request('workflow', { value, revision: null })
  const { id } = JSON.parse(await cli(a, 'run', 'begin'))
  const resolve = () => cli(a, 'run', 'resolve', id, 'review')
  await assert.rejects(resolve(), /Ask the team/)
  await cli(a, 'run', 'bind', id, 'audit', 'tool', 'secret')
  assert.equal(JSON.parse(await resolve()).providerSessionId, 'secret')
  await request('plugins/roster', { enabled: false }, 409)
  await request('plugins/roster', { enabled: true }, 409)
  await cli(a, 'run', 'pause', id, 'Changing plugins')
  await request('plugins/roster', { enabled: false })
  await assert.rejects(cli(a, 'run', 'resume', id), /disabled/)
  await request('plugins/roster', { enabled: true })
  await cli(a, 'run', 'resume', id)
  assert.equal(JSON.parse(await resolve()).providerSessionId, 'secret')
})
