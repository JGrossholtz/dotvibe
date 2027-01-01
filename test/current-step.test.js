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
  const run = async (...args) => {
    const output = await cli(a, 'run', ...args)
    return args[0] === 'plugin' ? output : JSON.parse(output)
  }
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

test('step history requires an explicit boolean opt-in', () => {
  const parse = stepHistory => parseManifest(JSON.stringify({ name: 'Report', version: '1', stepHistory }), 'report')
  assert.equal(parse().stepHistory, false)
  assert.equal(parse(true).stepHistory, true)
  assert.throws(() => parse('yes'), /manifest/)
})

test('step history batches visits and isolates frozen fields, notes and per-visit reports', async t => {
  const { run, request, enable, a } = await setup(t)
  await enable('checks', {
    stepHistory: true, currentStep: true, runData: true, commands: { add: 'Add' }, stepFields: { focus: 'Focus' }
  }, `module.exports = request => {
    const { type, run, visit, steps, input } = request
    if (type === 'command') return { runData: { ...run.data, [visit]: input } }
    if (type === 'currentStep') return { text: run.data[visit] }
    if (type !== 'stepHistory' || JSON.stringify(request).includes('private')) throw Error('Wrong scope')
    return { items: steps.map(step => ({
      visit: step.visit, text: JSON.stringify({ step, result: run.data[step.visit] }), sessionCommand: true
    })) }
  }`)
  await enable('other', { stepFields: { secret: 'Details' } }, 'module.exports = () => ({})')
  await prepare(a)
  const graph = example({ checks: { focus: 'Tests' }, other: { secret: 'private' } })
  graph.transitions.push({ id: 'again', condition: 'Retry', source: 'review', target: 'review', prompt: 'Check again.' })
  await writeFile(join(a, '.vibe/skills.md'), serializeWorkflow(graph))
  const { id } = await run('begin', '--provider', 'tool', '--session', 'private')
  const path = 'runs/' + id + '/plugins/'
  const view = () => request(path + 'checks/step-history')
  assert.equal((await request('plugins/checks/step-history')).status, 404)
  assert.equal((await request(path + 'other/step-history')).status, 404)
  assert.deepEqual(await (await view()).json(), { items: [] })
  await run('plugin', id, 'checks', 'add', 'Failed')
  await run('advance', id, 'again', 'private note')
  await prepare(a, { checks: { focus: 'Updated' } })
  await run('plugin', id, 'checks', 'add', 'Passed')
  assert.equal((await (await request(path + 'checks/current-step')).json()).text, 'Passed')
  const done = await run('advance', id, 'ok')
  const { items } = await (await view()).json()
  assert.deepEqual(items.map(item => [item.visit, item.stepId, item.command, JSON.parse(item.text).result]),
    [[1, 'review', undefined, 'Failed'], [2, 'review', undefined, 'Passed']])
  assert.deepEqual(JSON.parse(items[0].text).step, {
    id: 'review', title: 'Review', fields: { focus: 'Tests' }, visit: 1,
    transitionId: 'again', completedAt: done.history[0].completedAt
  })
  await request('plugins/checks', { enabled: false })
  assert.equal((await view()).status, 403)
})

test('history rejects writes, invalid items, unknown and duplicate visits', async t => {
  const { run, request, enable, a } = await setup(t)
  await prepare(a)
  await enable('checks', { stepHistory: true, commands: { set: 'Set' } }, `module.exports = request =>
    request.type === 'command' ? { state: JSON.parse(request.input) } : request.state`)
  const { id } = await run('begin')
  await run('advance', id, 'ok')
  const view = () => request('runs/' + id + '/plugins/checks/step-history')
  for (const result of [{ runData: {} }, { items: {} }, { items: [{ visit: 2 }] },
    { items: [{ visit: 1, text: 10 }] }, { items: [{ visit: 1 }, { visit: 1 }] }]) {
    await run('plugin', id, 'checks', 'set', JSON.stringify(result))
    const response = await view()
    assert.match((await response.json()).error, /read-only|invalid step history/i)
  }
})

test('a session integration declares a command as fixed words', () => {
  const parse = resumeCommand => parseManifest(JSON.stringify({ name: 'Chat', version: '1', resumeCommand }), 'chat')
  assert.deepEqual(parse(['chat-cli', '--resume']).resumeCommand, ['chat-cli', '--resume'])
  for (const invalid of [true, [], 'chat resume', ['chat;'], ['tool', 'a b'], ['-x'], ['tool', 4]]) {
    assert.throws(() => parse(invalid), /manifest/)
  }
})

test('desktop links require a command and a supported local thread template', () => {
  const parse = resumeLink =>
    parseManifest(JSON.stringify({ name: 'Chat', version: '1', resumeCommand: ['chat', 'open'], resumeLink }), 'chat')
  const template = 'codex://threads/{sessionId}'
  assert.equal(parse(template).resumeLink, template)
  assert.throws(() => parseManifest(JSON.stringify({ name: 'Chat', version: '1', resumeLink: template }), 'chat'), /manifest/)
  for (const invalid of [true, [template], 'javascript:alert(1)', 'https://example.org/{sessionId}',
    'file:///{sessionId}', 'codex://threads/new', template + '?prompt=hello', template + '#extra']) {
    assert.throws(() => parse(invalid), /manifest/)
  }
})

test('an independent provider supplies only the assigned thread link within its approved project', async t => {
  const { a, b, run, cli, connect, request, enable } = await setup(t)
  await cli(b, 'init')
  await enable('studio', { resumeCommand: ['studio', 'resume'], resumeLink: 'codex://threads/{sessionId}' },
    'throw Error("The provider handler must not see the thread ID")')
  const session = crypto.randomUUID()
  const path = 'plugins/multi-agent'
  const step = id => 'runs/' + id + '/' + path + '/current-step'
  for (const folder of [b, a]) {
    await prepare(folder)
    const client = await connect(folder)
    const api = (suffix, body) => client.api('projects/' + client.id + '/' + suffix, body)
    assert.ok((await api(path, put({ enabled: true }))).ok)
    const { id } = JSON.parse(await cli(folder, 'run', 'begin', '--provider', 'studio', '--session', session))
    const result = await (await api(step(id))).json()
    assert.equal(result.chatUrl, folder === a ? 'codex://threads/' + session : undefined)
    if (folder === a) {
      assert.equal(result.command, 'studio resume ' + session)
      await run('pause', id, 'Review')
      await request('plugins/studio', { enabled: false })
      assert.deepEqual(await (await api(step(id))).json(), { visit: 1, stepId: 'review', text: '' })
    }
  }
  await request('plugins/studio', { enabled: true })
  for (const value of ['new', 'legacy', session + '?prompt=bad', '../settings']) {
    const { id } = await run('begin', '--provider', 'studio', '--session', value)
    const result = await (await request(step(id))).json()
    assert.match(result.command, /^studio resume /)
    assert.equal(result.chatUrl, undefined)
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
  const empty = { stepId: 'review', visit: 1, text: '' }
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

test('Multi-agent uses the frozen conversation of each visit and hides unavailable integrations', async t => {
  const { run, request, enable, a } = await setup(t)
  await prepare(a)
  const graph = example()
  graph.instances.audit = { name: 'Audit', agent: 'project', plugin: 'multi-agent' }
  graph.steps[0].instance = 'audit'
  graph.steps.push({ id: 'release', title: 'Release', instance: 'primary', prompt: 'Ship the change.' })
  graph.transitions[0].target = 'release'
  graph.transitions.push({ id: 'done', source: 'release', target: 'end', condition: 'Released', prompt: 'Finish.' })
  await writeFile(join(a, '.vibe/skills.md'), serializeWorkflow(graph))
  await request('plugins/multi-agent', { enabled: true })
  await enable('chat', { resumeCommand: ['chat', 'open'] }, 'throw Error("Not invoked")')
  await enable('other', { stepHistory: true },
    'module.exports = () => ({ items: [{ visit: 1, sessionCommand: true }] })')
  const { id } = await run('begin', '--provider', 'chat', '--session', 'main')
  await run('bind', id, 'audit', 'chat', 'review conversation')
  await run('advance', id, 'ok')
  await prepare(a)
  async function commands(plugin = 'multi-agent') {
    const response = await request('runs/' + id + '/plugins/' + plugin + '/step-history')
    assert.equal(response.status, 200)
    return (await response.json()).items.map(item => item.command)
  }
  assert.deepEqual(await commands(), ["chat open 'review conversation'"])
  assert.deepEqual(await commands('other'), [undefined])
  await run('advance', id, 'done')
  assert.deepEqual(await commands(), ["chat open 'review conversation'", 'chat open main'])
  await request('plugins/chat', { enabled: false })
  assert.deepEqual(await commands(), [undefined, undefined])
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
  const second = await run('begin')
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
  assert.equal((await request('plugins/checks', { enabled: false })).status, 409)
  await run('pause', second.id, 'Change plugins')
  assert.ok((await request('plugins/checks', { enabled: false })).ok)
  assert.equal((await view()).status, 403)
})
