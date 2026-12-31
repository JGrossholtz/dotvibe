import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cp, mkdir, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { workspace } from './setup.js'
import { example, prepare, put } from './plugin-setup.js'
import { serializeWorkflow } from '../src/workflow.js'

async function setup(t) {
  const env = await workspace(t)
  const { a, cli, connect } = env
  await cli(a, 'install')
  await cli(a, 'init')
  await prepare(a)
  const { api, id } = await connect()
  const run = async (...args) => {
    const output = await cli(a, 'run', ...args)
    return args[0] === 'plugin' ? output : JSON.parse(output)
  }
  const request = (path, data) => api('projects/' + id + '/' + path, data && put(data))
  return { ...env, run, request, id }
}

test('a slow context and timed-out start subscriber still return the published run ID', async t => {
  const { home, request, run, a, cli } = await setup(t)
  const folder = join(home, 'catalog/observer')
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, 'plugin.json'), JSON.stringify({
    name: 'Observer', version: '1', context: true, events: ['run.started']
  }))
  await writeFile(join(folder, 'index.cjs'), `module.exports = async ({ type }) => {
    await new Promise(resolve => setTimeout(resolve, type === 'context' ? 1500 : 4000))
    return { text: 'Ready' }
  }`)
  assert.ok((await request('plugins/observer', { enabled: true })).ok)
  // Simulate local request overhead without relying on a handler finishing just before its deadline.
  const delay = `const send = globalThis.fetch
    globalThis.fetch = async (url, options) => {
      if (String(url).endsWith('/api/run')) await new Promise(resolve => setTimeout(resolve, 1500))
      return send(url, options)
    }`
  const options = process.env.NODE_OPTIONS
  process.env.NODE_OPTIONS = '--import=data:text/javascript,' + encodeURIComponent(delay)
  let pending
  try {
    pending = cli(a, 'run', 'begin')
  } finally {
    if (options === undefined) delete process.env.NODE_OPTIONS
    else process.env.NODE_OPTIONS = options
  }
  const item = JSON.parse(await pending)
  assert.match(item.warning, /observer/)
  assert.deepEqual((await run('list')).map(run => run.id), [item.id])
})

test('begin freezes the saved inputs, tracks only valid exits and never creates runs on preview', async t => {
  const { a, run, request } = await setup(t)
  const { revision } = await (await request('start')).json()
  assert.match(revision, /^[a-f0-9]{64}$/)
  const run1 = await run('begin', '--revision', revision, '--title', 'Export', '--provider', 'tool', '--session', 'opaque:1')
  assert.equal(run1.currentStep, 'review')
  assert.equal(run1.folder, a)
  await writeFile(join(a, '.vibe/agents/project/AGENT.md'), 'Updated')
  await assert.rejects(run('begin', '--revision', revision), /changed/)
  assert.equal((await run('list')).length, 1)
  await assert.rejects(run('advance', run1.id, 'wrong'), /transition/i)
  assert.equal((await run('resolve', run1.id, 'review')).action, 'self')
  const paused = await run('pause', run1.id, 'Ask the reviewer')
  assert.equal(paused.status, 'paused')
  await assert.rejects(run('advance', run1.id, 'ok'), /paused/i)
  const run2 = await run('begin')
  assert.notEqual(run2.id, run1.id)
  assert.equal((await run('list'))[0].id, run2.id)
  const snapshot = await (await request('runs/' + run1.id + '/snapshot')).json()
  assert.equal(snapshot['agents/project/AGENT.md'], 'Check the work.')
  assert.match(snapshot['skills.md'], /Check the patch/)
  await run('resume', run1.id)
  const done = await run('advance', run1.id, 'ok', 'Approved')
  assert.equal(done.status, 'completed')
  await assert.rejects(run('resume', run1.id), /completed/i)
  assert.equal((await run('show', run2.id)).status, 'running')
})

test('only successful transitions record visits, including loops and the final exit', async t => {
  const { a, run, cli, request } = await setup(t)
  const graph = example()
  graph.transitions.push({ id: 'again', condition: 'Retry', source: 'review', target: 'review', prompt: 'Check again.' })
  await writeFile(join(a, '.vibe/skills.md'), serializeWorkflow(graph))
  const item = await run('begin')
  assert.deepEqual(item.history, [])
  const { id } = item
  await run('pause', id, 'Waiting')
  await assert.rejects(run('advance', id, 'again'), /paused/i)
  await run('resume', id)
  await assert.rejects(run('advance', id, 'missing'), /transition/i)
  const second = await run('advance', id, 'again', 'Found an issue')
  assert.equal(second.history.length, 1)
  assert.equal(second.note, '')
  await prepare(a)
  await run('advance', id, 'again', 'Needs more tests')
  const done = await run('advance', id, 'ok', 'Approved')
  assert.equal(done.note, 'Approved')
  assert.equal((await (await request('runs/' + id)).json()).history.length, 3)
  await cli(a, 'stop')
  assert.equal(Object.hasOwn((await run('list'))[0], 'history'), false)
  const { history } = await run('show', id)
  assert.deepEqual(history, done.history)
  assert.deepEqual(history.map(entry => [entry.visit, entry.title, entry.condition, entry.note]), [
    [1, 'Review', 'Retry', 'Found an issue'], [2, 'Review', 'Retry', 'Needs more tests'],
    [3, 'Review', 'Approved', 'Approved']
  ])
  for (const entry of history) {
    assert.ok(Date.parse(entry.completedAt) >= Date.parse(item.createdAt))
    assert.equal(entry.stepId, 'review')
  }
})

test('older runs record only the exits observed since upgrading', async t => {
  const { run } = await setup(t)
  const item = await run('begin')
  const file = join(item.snapshot, '../run.json')
  const record = JSON.parse(await readFile(file, 'utf8'))
  delete record.history
  await writeFile(file, JSON.stringify(record))
  const older = await run('show', item.id)
  assert.equal(older.historyIncomplete, true)
  assert.deepEqual(older.history, [])
  const done = await run('advance', item.id, 'ok')
  assert.equal(done.history.length, 1)
  assert.equal(done.historyIncomplete, true)
})

test('project run numbers survive reordering, restarts and older history', async t => {
  const { a, b, run, cli, connect } = await setup(t)
  const first = await run('begin')
  const second = await run('begin')
  assert.deepEqual([first.number, second.number], [1, 2])
  for (const item of [first, second]) {
    const file = join(item.snapshot, '../run.json')
    const record = JSON.parse(await readFile(file, 'utf8'))
    assert.equal(record.number, item.number)
    delete record.number
    await writeFile(file, JSON.stringify(record))
  }
  await cli(a, 'stop')
  assert.equal((await run('show', second.id)).number, 2)
  const { api, id } = await connect()
  const third = await run('begin')
  assert.equal(third.number, 3)
  await run('pause', first.id, 'Waiting')
  const list = await (await api('projects/' + id + '/runs')).json()
  assert.deepEqual(list.map(item => item.number), [1, 3, 2])
  assert.equal((await (await api('projects/' + id + '/runs/' + second.id)).json()).number, 2)
  assert.equal((await run('resume', first.id)).number, 1)
  await cli(b, 'init')
  await prepare(b)
  assert.equal(JSON.parse(await cli(b, 'run', 'begin')).number, 1)
})

test('core notifications follow run progress without plugins and match the saved workflow', async t => {
  const { a, run, request } = await setup(t)
  const markers = async () => {
    const response = await request('notifications')
    assert.equal(response.status, 200)
    const { notifications, revision } = await response.json()
    assert.equal(revision, (await (await request('workflow')).json()).revision)
    return notifications
  }
  assert.equal((await request('notifications', {})).status, 405)
  assert.deepEqual(await markers(), [])
  const item = await run('begin', '--session', 'private', '--provider', 'tool')
  const expected = {
    stepId: 'review', runId: item.id, label: 'Open run #1 Review · Running',
    shape: 'M3 6H21L12 20Z', text: '#1', textColor: '#116853'
  }
  assert.deepEqual(await markers(), [expected])
  await run('pause', item.id, 'Private note')
  assert.deepEqual(await markers(), [{ ...expected, label: 'Open run #1 Review · Paused', textColor: '#955600' }])
  await run('resume', item.id)
  assert.deepEqual(await markers(), [expected])
  const file = join(a, '.vibe/skills.md')
  const original = await readFile(file, 'utf8')
  await writeFile(file, original + '\n')
  assert.deepEqual(await markers(), [])
  await writeFile(file, original)
  assert.deepEqual(await markers(), [expected])
  await run('advance', item.id, 'ok')
  assert.deepEqual(await markers(), [])
})

test('delegated loops retain exact provider IDs and frozen instructions across restarts', async t => {
  const { a, b, run, request, cli } = await setup(t)
  const flow = example()
  flow.instances.build = { name: 'Build', agent: 'dev' }
  flow.instances.audit = { name: 'Audit', agent: 'project' }
  flow.steps[0].instance = 'audit'
  flow.entry = 'implement'
  flow.steps.push({ id: flow.entry, title: 'Implement', instance: 'build', prompt: 'Build.' })
  flow.transitions.push(
    { id: 'check', source: flow.entry, target: 'review', condition: 'Ready', prompt: 'Check.' },
    { id: 'redo', source: 'review', target: flow.entry, condition: 'Failed', prompt: 'Fix.' }
  )
  const file = join(a, '.vibe/skills.md')
  await writeFile(file, serializeWorkflow(flow))
  await request('plugins/multi-agent', { enabled: true })
  await request('plugins/multi-agent/profiles/dev', { name: 'Developer', revision: null, instructions: 'Original' })
  const { id } = await run('begin')
  assert.equal((await run('show', id)).agentNames.dev, 'Developer')
  const resolve = step => run('resolve', id, step)
  assert.equal((await resolve('implement')).action, 'create')
  await run('bind', id, 'build', 'tool', 'ab:01/23')
  await assert.rejects(run('bind', id, 'build', 'tool', 'other'), /bound/)
  await run('advance', id, 'check')
  assert.equal((await resolve('review')).action, 'create')
  await assert.rejects(run('bind', id, 'audit', 'tool', 'ab:01/23'), /bound/)
  await run('bind', id, 'audit', 'tool', 'ab:02/34')
  await writeFile(file, serializeWorkflow(example()))
  await writeFile(join(a, '.vibe/agents/dev/AGENT.md'), 'New')
  await cli(a, 'stop')
  await run('advance', id, 'redo')
  const resumed = await resolve('implement')
  assert.equal(resumed.action, 'resume')
  assert.equal(resumed.providerSessionId, 'ab:01/23')
  assert.equal(await readFile(resumed.instructions, 'utf8'), 'Original')
  await cp(join(a, '.vibe'), join(b, '.vibe'), { recursive: true })
  await cli(b, 'init')
  assert.deepEqual(JSON.parse(await cli(b, 'run', 'list')), [])
  await assert.rejects(cli(b, 'run', 'show', id), /not found/i)
  await cli(a, 'init')
  assert.equal((await run('list')).length, 1)
})

test('run commands prefer the attached run over a second project registered at the same path', async t => {
  const { a, b, cli, run, request } = await setup(t)
  const git = (...args) => execFileSync('git', ['-C', a, ...args], { stdio: 'pipe' })
  git('init', '-b', 'main')
  git('-c', 'user.name=Tester', '-c', 'user.email=test@example.com', 'commit', '--allow-empty', '-m', 'Initial')
  git('worktree', 'add', '-b', 'review', b)
  await cli(b, 'init')
  await prepare(b)
  await request('plugins/notes', { enabled: true })
  const { id } = await run('begin')
  await run('attach', id, b)
  assert.equal(JSON.parse(await cli(b, 'run', 'show', id)).id, id)
  await cli(b, 'run', 'plugin', id, 'notes', 'add', 'Attached')
  assert.match(await cli(a, 'plugin', 'notes', 'list'), /Attached/)
  await assert.rejects(cli(b, 'plugin', 'notes', 'list'), /disabled/)
  assert.deepEqual(JSON.parse(await cli(b, 'run', 'list')), [])
})

test('worktrees route commands to one registration and pause on a changed or missing branch', async t => {
  const { a, b, cli, run, request } = await setup(t)
  const git = (...args) => execFileSync('git', ['-C', a, ...args], { stdio: 'pipe' })
  git('init', '-b', 'main')
  git('-c', 'user.name=Tester', '-c', 'user.email=test@example.com', 'commit', '--allow-empty', '-m', 'Initial')
  git('worktree', 'add', '-b', 'export', b)
  await request('plugins/notes', { enabled: true })
  const { id } = await run('begin')
  assert.equal((await run('attach', id, b)).branch, 'export')
  assert.equal(JSON.parse(await cli(b, 'run', 'show', id)).folder, b)
  git('-C', b, 'switch', '-c', 'other')
  await assert.rejects(cli(b, 'run', 'plugin', id, 'notes', 'add', 'Wrong branch'), /worktree/i)
  assert.equal((await run('list'))[0].status, 'paused')
  assert.doesNotMatch(await cli(a, 'plugin', 'notes', 'list'), /Wrong branch/)
  assert.equal((await run('show', id)).status, 'paused')
  await rm(b, { recursive: true })
  await assert.rejects(run('resume', id), /worktree/i)
  assert.equal((await run('show', id)).status, 'paused')
})

test('only an explicit reconnect moves the registration with its history', async t => {
  const { a, b, root, cli, run, id } = await setup(t)
  const first = await run('begin')
  await run('pause', first.id, 'Waiting')
  const dest = join(root, 'Moved')
  await rename(a, dest)
  await cli(b, 'init')
  await assert.rejects(cli(b, 'reconnect', id, '--confirm'), /already registered/i)
  const preview = await cli(dest, 'reconnect', id)
  assert.ok(preview.includes(a) && preview.includes(dest))
  await cli(dest, 'reconnect', id, '--confirm')
  assert.equal(JSON.parse(await cli(dest, 'run', 'list'))[0].folder, dest)
  assert.equal(JSON.parse(await cli(dest, 'run', 'resume', first.id)).folder, dest)
})

test('run data is isolated by project, plugin and run, including after completion', async t => {
  const { a, home, cli, request, run } = await setup(t)
  for (const id of ['checks', 'docs', 'legacy']) {
    const folder = join(home, 'catalog', id)
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, 'plugin.json'), JSON.stringify({
      name: id, version: '1', runData: id !== 'legacy', view: 'Report',
      commands: { add: 'Add' }, actions: { add: 'Add' }, events: ['run.paused']
    }))
    await writeFile(join(folder, 'index.cjs'), `
      const add = ({ input }) => ({ runData: { report: input } })
      module.exports = request => ({
        action: add, command: add,
        event: () => ({ runData: { report: 'Waiting' } }),
        view: ({ run }) => run?.data.report === 'bad' ? add({}) : { text: run?.data.report || 'Empty' }
      })[request.type](request)`)
    await request('plugins/' + id, { enabled: true })
  }
  const { id } = await run('begin')
  const other = await run('begin')
  const plugin = (name, runId = id) => 'runs/' + runId + '/plugins/' + name
  const view = async (...args) => (await (await request(plugin(...args) + '/view')).json()).text
  await run('pause', id, 'Ready')
  assert.equal(await view('checks'), 'Waiting')
  await run('resume', id)
  await run('advance', id, 'ok')
  await run('plugin', id, 'checks', 'add', 'Passed')
  await request(plugin('docs') + '/actions/add', { input: 'INV-12' })
  assert.equal(await view('checks'), 'Passed')
  assert.equal(await view('checks', other.id), 'Empty')
  assert.equal(await view('docs'), 'INV-12')
  await request('plugins/docs', { enabled: false })
  assert.equal((await request(plugin('docs') + '/view')).ok, false)
  await request('plugins/docs', { enabled: true })
  assert.equal(await view('docs'), 'INV-12')
  assert.equal((await run('show', id)).status, 'completed')
  await assert.rejects(cli(a, 'plugin', 'checks', 'add', 'Bad'), /run/i)
  await assert.rejects(run('plugin', id, 'legacy', 'add', 'Bad'), /run/i)
  await run('plugin', id, 'checks', 'add', 'bad')
  assert.match((await (await request(plugin('checks') + '/view')).json()).error, /read-only/i)
})

test('a lost provider binding pauses the run and keeps frozen instructions accessible', async t => {
  const { run, request } = await setup(t)
  const item = await run('begin', '--provider', 'tool', '--session', 'original')
  const sessions = join(item.snapshot, '../sessions.json')
  await writeFile(sessions, '{}')
  await assert.rejects(run('resolve', item.id, 'review'), /session ID/)
  assert.equal((await run('list'))[0].status, 'paused')
  const details = await run('show', item.id)
  assert.match(details.problem, /primary/)
  assert.equal((await request('runs/' + item.id + '/snapshot')).status, 200)
  await assert.rejects(run('resume', item.id), /session ID/)
  await writeFile(sessions, JSON.stringify(item.sessions))
  const resumed = await run('resume', item.id)
  assert.equal(resumed.sessions.primary.providerSessionId, 'original')
})

test('a missing snapshot cannot trap a plugin behind a running lock', async t => {
  const { a, run, request } = await setup(t)
  await prepare(a, { notes: { reference: 'Acceptance' } })
  await request('plugins/notes', { enabled: true })
  const active = await run('begin')
  await rm(active.workflow)
  assert.equal((await request('plugins/notes', { enabled: false })).status, 409)
  const paused = await run('pause', active.id, 'Restore snapshot')
  assert.equal(paused.status, 'paused')
  assert.match(paused.problem, /snapshot/)
  assert.ok((await request('plugins/notes', { enabled: false })).ok)
  await assert.rejects(run('resume', active.id), /snapshot/)
})

test('a damaged record identifies the run and leaves other plugin locks independent', async t => {
  const { a, run, request, connect } = await setup(t)
  const done = await run('begin')
  await run('advance', done.id, 'ok')
  await prepare(a, { notes: { reference: 'Acceptance' } })
  await request('plugins/notes', { enabled: true })
  await request('plugins/multi-agent', { enabled: true })
  const active = await run('begin')
  await writeFile(join(done.snapshot, '../run.json'), 'broken')
  const { api } = await connect(a)
  const remove = id => api('plugins/' + id, put({ installed: false }))
  assert.ok((await remove('multi-agent')).ok)
  assert.equal((await remove('notes')).status, 409)
  await assert.rejects(run('list'), new RegExp(done.id + '.*run.json'))
  await run('pause', active.id)
  assert.ok((await remove('notes')).ok)
})

test('an unfinished snapshot or a symlink cannot redirect a run input', async t => {
  const { run, a } = await setup(t)
  const source = join(a, '.vibe/agents/project/AGENT.md')
  const archived = join(a, 'original.md')
  await rename(source, archived)
  await symlink(archived, source)
  await assert.rejects(run('begin'), /symbolic link/)
  assert.deepEqual(await run('list'), [])
  await rm(source)
  await rename(archived, source)
  const item = await run('begin')
  await rm(item.workflow)
  await assert.rejects(run('advance', item.id, 'ok'), /snapshot/)
})
