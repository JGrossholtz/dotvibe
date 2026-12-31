import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { workspace } from './setup.js'
import { example, prepare, put } from './plugin-setup.js'
import { serializeWorkflow } from '../src/workflow.js'
import { parseManifest } from '../src/plugin-sources.js'

test('notification slots require explicit plugin opt-in', () => {
  const parse = notifications => parseManifest(JSON.stringify({ name: 'Inbox', version: '1', notifications }), 'inbox')
  assert.equal(parse().notifications, false)
  assert.equal(parse(true).notifications, true)
  assert.throws(() => parse('yes'), /manifest/)
})

test('notification handlers can only decorate saved steps and matching runs of their own project', async t => {
  const { home, a, b, cli, connect } = await workspace(t)
  await cli(a, 'install')
  for (const root of [a, b]) {
    await cli(root, 'init')
    await prepare(root)
  }
  const folder = join(home, 'catalog/inbox')
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, 'plugin.json'), JSON.stringify({
    name: 'Inbox', version: '1', notifications: true, settings: { mode: 'Mode' }
  }))
  await writeFile(join(folder, 'index.cjs'), `module.exports = ({ type, steps, runs, settings }) => {
    if (type !== 'notifications') throw Error('Wrong operation')
    if (JSON.stringify({ steps, runs }).includes('private')) throw Error('Unexpected disclosure')
    const item = { stepId: steps[0].id, label: steps[0].fields.check || 'Check', icon: 'M1 1L4 5' }
    if (settings.mode === 'write') return { state: {}, notifications: [] }
    if (settings.mode) return { notifications: [{ ...item, ...JSON.parse(settings.mode) }] }
    return { notifications: [item, ...runs.map(run => ({ ...item, runId: run.id, text: '#' + run.number }))] }
  }`)
  const { api, id } = await connect()
  const endpoint = 'projects/' + id + '/plugins/inbox'
  const get = () => api(endpoint + '/notifications')
  await api(endpoint, put({ enabled: true }))
  const other = (await connect(b)).id
  assert.equal((await api('projects/' + other + '/plugins/inbox/notifications')).status, 403)
  await cli(a, 'run', 'begin', '--title', 'private older revision')
  const graph = example({ inbox: { check: 'Check the sale' } })
  graph.steps[0].prompt = 'private instructions'
  await writeFile(join(a, '.vibe/skills.md'), serializeWorkflow(graph))
  const run = JSON.parse(await cli(a, 'run', 'begin', '--provider', 'tool', '--session', 'private session'))
  await cli(a, 'run', 'pause', run.id, 'private note')
  await writeFile(join(b, '.vibe/skills.md'), serializeWorkflow(graph))
  await api('projects/' + other + '/plugins/inbox', put({ enabled: true }))
  await cli(b, 'run', 'begin', '--title', 'private other project')
  const result = await (await get()).json()
  const item = { stepId: 'review', label: 'Check the sale', icon: 'M1 1L4 5' }
  assert.equal(result.revision, run.workflowRevision)
  assert.deepEqual(result.notifications, [item, { ...item, runId: run.id, text: '#2' }])
  for (const invalid of [{ stepId: 'missing' }, { runId: 'foreign' }, { icon: '<svg/>' }, { shape: 'url()' },
    { textColor: 'red' }, { shapeColor: 'blue' }, { label: '' }, { text: {} }, { plugin: 'other' }]) {
    await api(endpoint, put({ settings: { mode: JSON.stringify(invalid) } }))
    assert.equal((await get()).status, 400, JSON.stringify(invalid))
  }
  await api(endpoint, put({ settings: { mode: 'write' } }))
  assert.match((await (await get()).json()).error, /read-only/i)
  await api(endpoint, put({ enabled: false }))
  assert.equal((await get()).status, 403)
})
