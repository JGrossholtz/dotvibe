import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { workspace } from './setup.js'
import { example, prepare, put } from './plugin-setup.js'
import { parseManifest } from '../src/plugin-sources.js'
import { serializeWorkflow } from '../src/workflow.js'

async function setup(t) {
  const env = await workspace(t)
  const { a, home, cli, connect } = env
  await cli(a, 'install')
  await cli(a, 'init')
  const { api, id } = await connect()
  const request = (path, data) => api('projects/' + id + '/' + path, data && put(data))
  const run = async (...args) => JSON.parse(await cli(a, 'run', ...args))
  async function enable(plugin, manifest, handler) {
    const folder = join(home, 'catalog', plugin)
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, 'plugin.json'), JSON.stringify({ name: plugin, version: '1', ...manifest }))
    await writeFile(join(folder, 'index.cjs'), handler)
    assert.ok((await request('plugins/' + plugin, { enabled: true })).ok)
  }
  return { ...env, run, request, enable }
}

test('only plugins opting in can add information to Current step', () => {
  const parse = currentStep => parseManifest(JSON.stringify({ name: 'Report', version: '1', currentStep }), 'report')
  assert.equal(parse().currentStep, false)
  assert.equal(parse(true).currentStep, true)
  assert.throws(() => parse('yes'), /manifest/)
})

test('a session integration declares a command as fixed words', () => {
  const parse = resumeCommand => parseManifest(JSON.stringify({ name: 'Chat', version: '1', resumeCommand }), 'chat')
  assert.deepEqual(parse(['chat-cli', '--resume']).resumeCommand, ['chat-cli', '--resume'])
  for (const invalid of [true, [], 'chat resume', ['chat;'], ['tool', 'a b'], ['-x'], ['tool', 4]]) {
    assert.throws(() => parse(invalid), /manifest/)
  }
})

test('only the assignment owner can request the bound chat command from an enabled integration', async t => {
  const { run, request, enable, a } = await setup(t)
  await prepare(a)
  const graph = example()
  graph.instances.audit = { name: 'Audit', agent: 'project', plugin: 'multi-agent' }
  graph.steps[0].instance = 'audit'
  await writeFile(join(a, '.vibe/skills.md'), serializeWorkflow(graph))
  await request('plugins/multi-agent', { enabled: true })
  await enable('checks', { currentStep: true }, 'module.exports = () => ({ sessionCommand: true })')
  await enable('other', { resumeCommand: ['other', 'open'] }, 'module.exports = () => ({})')
  const { id } = await run('begin', '--provider', 'other', '--session', 'supervisor')
  const view = async (plugin = 'multi-agent') => {
    const response = await request('runs/' + id + '/plugins/' + plugin + '/current-step')
    assert.equal(response.status, 200)
    return response.json()
  }
  const empty = { stepId: 'review', text: '' }
  assert.deepEqual(await view(), empty)
  await run('bind', id, 'audit', 'chat', "review's chat; v2")
  await run('pause', id, 'Check the sale')
  await prepare(a)
  assert.deepEqual(await view(), empty)
  await enable('chat', { resumeCommand: ['chat-cli', 'resume'] }, 'throw Error("Do not start a handler")')
  assert.deepEqual(await view(), { ...empty, command: "chat-cli resume 'review'\\''s chat; v2'" })
  assert.equal((await run('show', id)).status, 'paused')
  assert.deepEqual(await view('checks'), empty)
  for (const session of ['--help', 'line\nbreak']) {
    const unsafe = await run('begin', '--provider', 'chat', '--session=' + session)
    const response = await request('runs/' + unsafe.id + '/plugins/multi-agent/current-step')
    assert.deepEqual(await response.json(), empty)
  }
  await request('plugins/chat', { enabled: false })
  assert.deepEqual(await view(), empty)
})

test('current step views are read-only and use only the selected run and frozen plugin fields', async t => {
  const { run, request, enable, a } = await setup(t)
  await enable('checks', {
    currentStep: true, runData: true, commands: { add: 'Add' }, stepFields: { focus: 'Focus' }
  }, `module.exports = request => {
    if (request.type === 'command') return { runData: { result: request.input } }
    if (request.type !== 'currentStep') throw Error('Wrong operation')
    if (request.run.data.result === 'write') return { state: 'changed' }
    return { text: JSON.stringify(request) }
  }`)
  await enable('other', { stepFields: { secret: 'Details' } }, 'module.exports = () => ({})')
  await prepare(a, { checks: { focus: 'Tests' }, other: { secret: 'private' } })
  const { id } = await run('begin', '--provider', 'tool', '--session', 'private')
  const path = 'runs/' + id + '/plugins/'
  const view = () => request(path + 'checks/current-step')
  assert.equal((await request('plugins/checks/current-step')).status, 404)
  assert.equal((await request(path + 'other/current-step')).status, 404)
  await run('plugin', id, 'checks', 'add', 'Passed')
  await run('pause', id, 'private note')
  await prepare(a, { checks: { focus: 'New workflow' } })
  await run('begin')
  const result = await (await view()).json()
  assert.equal(result.stepId, 'review')
  assert.doesNotMatch(result.text, /private|Check the patch|New workflow/)
  const data = JSON.parse(result.text)
  assert.deepEqual(data.steps, [{ id: 'review', title: 'Review', fields: { focus: 'Tests' } }])
  assert.deepEqual(data.run, { id, data: { result: 'Passed' } })
  await run('plugin', id, 'checks', 'add', 'write')
  assert.match((await (await view()).json()).error, /read-only/i)
  await run('resume', id)
  await run('advance', id, 'ok')
  assert.deepEqual(await (await view()).json(), {})
  await request('plugins/checks', { enabled: false })
  assert.equal((await view()).status, 403)
})
