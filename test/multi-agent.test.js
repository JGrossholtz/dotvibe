import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { workspace } from './setup.js'
import { example, put } from './plugin-setup.js'

test('Multi-agent is bundled, opt-in and protects both profiles and instructions', async t => {
  const { a, b, cli, connect } = await workspace(t)
  await cli(a, 'install')
  for (const root of [a, b]) await cli(root, 'init')
  const { api, id } = await connect()
  const path = 'projects/' + id + '/'
  const catalog = (await (await api('plugins')).json()).filter(p => p.id === 'multi-agent')
  assert.equal(catalog.length, 1)
  assert.equal(catalog[0].source, 'Bundled')
  assert.equal(catalog[0].installed, false)
  const agents = path + 'plugins/multi-agent'
  const edit = profile => api(agents + '/profiles/' + profile.id, put(profile))
  assert.equal((await api(path + 'plugins/multi-agent', put({ enabled: true }))).status, 200)
  const beta = 'projects/' + (await connect(b)).id
  assert.equal((await api(beta + '/plugins/multi-agent/editor')).ok, false)
  const { profiles: [supervisor] } = await (await api(agents + '/editor')).json()
  assert.equal(supervisor.id, 'project')
  const change = { ...supervisor, name: 'Lead', instructions: 'Direct this work.' }
  assert.equal((await edit(change)).status, 200)
  assert.equal(await readFile(join(a, '.vibe/agents/project/AGENT.md'), 'utf8'), change.instructions)
  assert.equal((await edit(change)).status, 409)
  const developer = { id: 'dev', name: 'Developer', instructions: 'Build.', revision: null }
  for (const fields of [{ name: ' ' }, { name: 'lead' }, { instructions: '' }, { values: { model: 'unknown' } }]) {
    assert.equal((await edit({ ...developer, ...fields })).status, 400)
  }
  const saved = await (await edit(developer)).json()
  assert.equal(saved.id, 'dev')
  const file = join(a, '.vibe/agents/dev/AGENT.md')
  await writeFile(file, 'Manual edit')
  assert.equal((await edit({ ...saved, name: 'Coder' })).status, 409)
  assert.equal(await readFile(file, 'utf8'), 'Manual edit')
  assert.equal((await api(beta + '/plugins/multi-agent/profiles/dev', put(developer))).ok, false)
})

test('providers declare scoped models and keep unavailable preferences through unrelated edits', async t => {
  const { a, home, cli, connect } = await workspace(t)
  await cli(a, 'install')
  await cli(a, 'init')
  const { api, id } = await connect()
  const path = 'projects/' + id + '/'
  const toggle = (id, enabled) => api(path + 'plugins/' + id, put({ enabled }))
  const models = { swift: { name: 'Swift', reasoningEfforts: { low: 'Low' } } }
  for (const name of ['north', 'south']) {
    const folder = join(home, 'catalog', name)
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, 'plugin.json'), JSON.stringify({ name, version: '1', models }))
    await writeFile(join(folder, 'index.cjs'), 'throw Error("Should not run")')
    const result = await toggle(name, true)
    assert.deepEqual((await result.json()).find(p => p.id === name).models, models)
  }
  await toggle('multi-agent', true)
  const edit = data => api(path + 'plugins/multi-agent/profiles/dev', put(data))
  const profile = { name: 'Developer', instructions: 'Ship.', values: { provider: 'north', model: 'swift' }, revision: null }
  assert.equal((await edit({ ...profile, values: { ...profile.values, effort: 'high' } })).status, 400)
  const saved = await (await edit({ ...profile, values: { ...profile.values, effort: 'low' } })).json()
  assert.equal(saved.values.effort, 'low')
  await toggle('north', false)
  const renamed = await (await edit({ ...saved, name: 'Engineer' })).json()
  assert.equal(renamed.values.provider, 'north')
  assert.equal(renamed.values.model, 'swift')
  assert.equal(renamed.values.effort, 'low')
})

test('legacy assignments use the main session without an active editor and require instructions when enabled', async t => {
  const { a, cli, connect } = await workspace(t)
  await cli(a, 'install')
  await cli(a, 'init')
  const { api, id } = await connect()
  const path = 'projects/' + id + '/'
  const flow = example()
  flow.instances.audit = { name: 'Audit', agent: 'dev' }
  flow.steps[0].instance = 'audit'
  const save = (revision = null) => api(path + 'workflow', put({ value: flow, revision }))
  await api(path + 'agent', put({ value: 'Lead.', revision: null }))
  await api(path + 'plugins/multi-agent', put({ enabled: true }))
  const response = await save()
  assert.equal(response.status, 200)
  const { revision } = await response.json()
  await api(path + 'plugins/multi-agent', put({ enabled: false }))
  assert.deepEqual((await (await api(path + 'start')).json()).fallbackSteps, ['review'])
  await api(path + 'plugins/multi-agent', put({ enabled: true }))
  assert.match((await (await api(path + 'start')).json()).error, /Review.*dev\/AGENT.md/)
  flow.instances.extra = { name: 'audit', agent: 'dev' }
  assert.equal((await save(revision)).status, 400)
  flow.instances.extra.agent = 'project'
  assert.equal((await save(revision)).status, 200)
})

test('agents assignments accepts several step IDs and separates the saved workflow from a run', async t => {
  const { a, cli, connect } = await workspace(t)
  await cli(a, 'install')
  await cli(a, 'init')
  const { api, id } = await connect()
  const save = async (path, data) => {
    const response = await api('projects/' + id + '/' + path, put(data))
    assert.equal(response.status, 200)
    return response.json()
  }
  await save('plugins/multi-agent', { enabled: true })
  await save('agent', { value: 'Lead', revision: null })
  const value = example()
  value.instances.audit = { name: 'Audit', agent: 'project', plugin: 'multi-agent' }
  value.steps.push({ id: 'release', title: 'Release', instance: 'audit', prompt: 'Ship.' })
  value.steps[1].plugins = { 'multi-agent': { effort: 'high' } }
  value.transitions[0].target = 'release'
  value.transitions.push({ id: 'finish', source: 'release', target: 'end', condition: 'Done', prompt: 'Finish.' })
  const { revision } = await save('workflow', { value, revision: null })
  const run = JSON.parse(await cli(a, 'run', 'begin', '--provider', 'sample', '--session', 'private-id'))
  const check = (...steps) => cli(a, 'plugin', 'agents', 'assignments', ...steps)
  const expected = [
    { stepId: 'review', instanceId: 'primary', agent: 'project', session: 'Main' },
    { stepId: 'release', instanceId: 'audit', agent: 'project', session: 'Audit', effortOverride: 'high' }
  ]
  assert.deepEqual(JSON.parse(await check('review', 'release')), expected)
  assert.deepEqual(JSON.parse(await check('release')), expected.slice(1))
  await assert.rejects(check('missing'), /Unknown step/)
  value.steps[1].instance = 'primary'
  delete value.steps[1].plugins
  await save('workflow', { value, revision })
  assert.deepEqual(JSON.parse(await check())[1], { ...expected[0], stepId: 'release' })
  const frozen = JSON.parse(await cli(a, 'run', 'plugin', run.id, 'multi-agent', 'assignments'))
  assert.deepEqual(frozen, expected)
})
