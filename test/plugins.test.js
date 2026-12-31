import test from 'node:test'
import assert from 'node:assert/strict'
import { cp, mkdir, readFile, readdir, symlink, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { validateGraph } from '../src/graph.js'
import { workspace } from './setup.js'
import { catalog, example, prepare, put } from './plugin-setup.js'

async function setup(t) {
  const env = await workspace(t)
  const { root, home, a, b, cli, connect } = env
  await cli(root, 'install')
  await cli(a, 'init')
  await cli(b, 'init')
  const { api, id } = await connect(a)
  const other = (await connect(b)).id
  const alpha = 'projects/' + id + '/'
  const beta = 'projects/' + other + '/'
  const plugin = alpha + 'plugins/notes'
  async function json(path, options) {
    const response = await api(path, options)
    const result = await response.json()
    assert.equal(response.status, 200, result.error)
    return result
  }
  return { ...env, alpha, beta, plugin, api, json }
}

test('a fresh daemon offers Project notes without installing it or writing project files', async t => {
  const { root, home, a, connect, cli } = await workspace(t)
  await cli(root, 'install')
  await cli(a, 'init')
  const { api, id } = await connect(a)
  const notes = async () => (await (await api('plugins')).json()).find(p => p.id === 'notes')
  const offered = await notes()
  assert.equal(offered?.name, 'Project notes')
  assert.equal(offered.version, '1.2.0')
  assert.equal(offered.installed, false)
  const project = 'projects/' + id + '/plugins'
  assert.equal((await (await api(project)).json()).find(p => p.id === 'notes').enabled, false)
  assert.deepEqual(await readdir(join(a, '.vibe')), [])
  assert.equal((await readdir(home)).includes('plugins'), false)
  assert.equal((await api(project + '/notes', put({ enabled: true }))).status, 200)
  assert.match(await cli(a, 'plugin', 'notes', 'list'), /Workflow saves: 0/)
  await api('plugins/notes', put({ installed: false }))
  assert.equal((await notes()).installed, false)
})

test('one installed version serves independent, persistent project approvals and settings', async t => {
  const { a, b, home, cli, connect, alpha, beta, plugin, json, api } = await setup(t)
  assert.equal((await api('plugins', { headers: {} })).status, 401)
  assert.equal((await json('plugins')).find(p => p.id === 'notes').installed, false)
  await json(plugin, put({ enabled: true }))
  await json(plugin, put({ settings: { heading: 'Alpha notes' } }))
  const file = join(a, '.vibe/plugins/notes/settings.json')
  assert.deepEqual(JSON.parse(await readFile(file)), { heading: 'Alpha notes' })
  assert.equal((await json(beta + 'plugins')).find(p => p.id === 'notes').enabled, false)
  const source = await catalog(home)
  const manifest = JSON.parse(await readFile(join(source, 'plugin.json')))
  await writeFile(join(source, 'plugin.json'), JSON.stringify({ ...manifest, version: '2.0.0' }))
  await json(beta + 'plugins/notes', put({ enabled: true }))
  await json(beta + 'plugins/notes', put({ settings: { heading: 'Beta notes' } }))
  assert.deepEqual(await readdir(join(home, 'plugins')), ['notes'])
  assert.equal((await json('plugins')).find(p => p.id === 'notes').version, manifest.version)
  await cli(a, 'stop')
  const restarted = await connect(a)
  const saved = await (await restarted.api(alpha + 'plugins')).json()
  assert.equal(saved.find(p => p.id === 'notes').enabled, true)
  assert.equal(saved.find(p => p.id === 'notes').settings.heading, 'Alpha notes')
  await cli(a, 'plugin', 'notes', 'add', 'Keep this note')
  await restarted.api(plugin, put({ enabled: false }))
  await assert.rejects(readFile(file), { code: 'ENOENT' })
  await assert.rejects(cli(a, 'plugin', 'notes', 'list'), { stderr: /disabled/i })
  await restarted.api(plugin, put({ enabled: true }))
  assert.deepEqual(JSON.parse(await readFile(file)), {})
  assert.match(await cli(a, 'plugin', 'notes', 'list'), /Keep this note/)
  assert.match(await cli(b, 'plugin', 'notes', 'list'), /Beta notes/)
})

test('copied settings grant no access, even if the package is already installed', async t => {
  const { a, b, plugin, beta, json, api } = await setup(t)
  await json(plugin, put({ enabled: true }))
  await cp(join(a, '.vibe'), join(b, '.vibe'), { recursive: true })
  const copy = beta + 'plugins/notes'
  const pending = (await json(beta + 'plugins')).find(p => p.id === 'notes')
  assert.equal(pending.pending, true)
  assert.equal(pending.enabled, false)
  assert.equal((await api(copy + '/actions/add', put({ input: 'No' }))).status, 403)
  await json(copy, put({ decline: true }))
  assert.deepEqual(JSON.parse(await readFile(join(b, '.vibe/plugins/notes/settings.json'))), {})
  assert.equal((await json(beta + 'plugins')).find(p => p.id === 'notes').pending, false)
  await json(copy, put({ enabled: true }))
  assert.equal((await api(copy, put({ decline: true }))).status, 409)
  assert.equal((await json(beta + 'plugins')).find(p => p.id === 'notes').enabled, true)
})

test('Start ignores unavailable contributions and only saving prunes their namespace', async t => {
  const { a, alpha, json, plugin, cli } = await setup(t)
  const notes = { reference: 'Acceptance criteria' }
  await prepare(a, { notes, absent: { key: 'Obsolete' } })
  const file = join(a, '.vibe/skills.md')
  const original = await readFile(file, 'utf8')
  const start = () => json(alpha + 'start')
  assert.deepEqual((await start()).context, [])
  await json(plugin, put({ enabled: true }))
  assert.match((await start()).context.join('\n'), /Review — Acceptance criteria/)
  await json('plugins/notes', put({ installed: false }))
  assert.deepEqual((await start()).context, [])
  await json('plugins/notes', put({ installed: true }))
  assert.deepEqual((await start()).context, [])
  const run = JSON.parse(await cli(a, 'run', 'begin'))
  const snapshot = await json(alpha + 'runs/' + run.id + '/snapshot')
  assert.doesNotMatch(snapshot['skills.md'], /Obsolete|Acceptance criteria/)
  assert.equal(snapshot['source.md'], original)
  assert.equal(await readFile(file, 'utf8'), original)
  await json(plugin, put({ enabled: true }))
  const draft = await json(alpha + 'workflow')
  draft.value.steps[0].title = 'Peer review'
  const saved = await json(alpha + 'workflow', put(draft))
  assert.deepEqual(saved.value.steps[0].plugins, { notes })
  assert.doesNotMatch(await readFile(file, 'utf8'), /Obsolete/)
})

test('disabling any package restores the same workflow as never enabling it', async t => {
  const { a, b, home, alpha, beta, json, cli } = await setup(t)
  const fields = { library: { item: 'Guide' }, checks: { item: 'Tests' } }
  for (const id of Object.keys(fields)) {
    const folder = join(home, 'catalog', id)
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, 'plugin.json'), JSON.stringify({
      name: id, version: '1', commands: { count: 'Count' }, events: ['workflow.saved'],
      stepFields: { item: 'Item' }, stepContributions: { item: { badge: '{value}', prompt: 'Read {value}' } },
      context: true
    }))
    await writeFile(join(folder, 'index.cjs'), `module.exports = ({ type, steps, state }) => {
      if (type === 'event') return { state: { count: (state.count ?? 0) + 1 } }
      return { text: type === 'context' ? steps[0].fields.item : String(state.count ?? 0) }
    }`)
  }
  await prepare(a, fields)
  await prepare(b, { checks: fields.checks })
  const toggle = (project, id, enabled) => json(project + 'plugins/' + id, put({ enabled }))
  for (const project of [alpha, beta]) await toggle(project, 'checks', true)
  const baseline = await json(beta + 'start')
  await toggle(alpha, 'library', true)
  await toggle(beta, 'library', true)
  await prepare(b, fields)
  assert.equal((await json(alpha + 'start')).context.length, 2)
  await toggle(alpha, 'library', false)
  const current = await json(alpha + 'start')
  assert.deepEqual(current.context, baseline.context)
  assert.deepEqual(current.stepPrompts, baseline.stepPrompts)
  assert.equal((await json(beta + 'start')).context.length, 2)
  await assert.rejects(cli(a, 'plugin', 'library', 'count'), /disabled/)
  assert.equal(await cli(b, 'plugin', 'library', 'count'), '0')
  const run = JSON.parse(await cli(a, 'run', 'begin'))
  assert.deepEqual(run.pluginIds, ['checks'])
  const file = join(a, '.vibe/skills.md')
  assert.match(await readFile(file, 'utf8'), /Guide/)
  await json(alpha + 'workflow', put(await json(alpha + 'workflow')))
  assert.doesNotMatch(await readFile(file, 'utf8'), /Guide/)
  await toggle(alpha, 'library', true)
  assert.equal(await cli(a, 'plugin', 'library', 'count'), '0')
  assert.equal(await cli(a, 'plugin', 'checks', 'count'), '1')
})

test('Start validates delivered context and ignores settings that leave it unchanged', async t => {
  const { a, home, alpha, plugin, json, cli } = await setup(t)
  const source = await catalog(home)
  await writeFile(join(source, 'index.cjs'), 'module.exports = ({ settings }) => ({ text: settings.heading?.trim() })')
  await prepare(a, { notes: { reference: 'Approval rules' } })
  await json(plugin, put({ enabled: true, source: join(home, 'catalog') }))
  const preview = async heading => {
    await json(plugin, put({ settings: { heading } }))
    return json(alpha + 'start')
  }
  const original = await preview('Review')
  const changed = await preview('Release')
  assert.notDeepEqual(original.context, changed.context)
  await assert.rejects(cli(a, 'run', 'begin', '--revision', original.revision), /fresh Start/)
  assert.equal((await preview(' Release ')).revision, changed.revision)
  const run = JSON.parse(await cli(a, 'run', 'begin', '--revision', changed.revision))
  assert.equal(run.status, 'running')
})

test('Start skips context handlers whose fields are unused by the workflow', async t => {
  const { a, alpha, plugin, json, api, home } = await setup(t)
  const source = await catalog(home)
  await writeFile(join(source, 'index.cjs'), 'module.exports = () => { throw Error("Notebook closed") }')
  await json(plugin, put({ enabled: true, source: join(home, 'catalog') }))
  await prepare(a)
  assert.deepEqual((await json(alpha + 'start')).context, [])
  await prepare(a, { notes: { reference: 'Approval rules' } })
  const response = await api(alpha + 'start')
  assert.match((await response.json()).error, /Notebook closed/)
})

test('only enabled projects receive events, actions and CLI commands', async t => {
  const { a, b, root, cli, json, alpha, plugin, api } = await setup(t)
  await json(plugin, put({ enabled: true }))
  await json(plugin + '/actions/add', put({ input: 'From the UI' }))
  const save = async () => {
    const current = await json(alpha + 'workflow')
    await json(alpha + 'workflow', put({ ...current, value: example() }))
  }
  await save()
  assert.equal(await cli(a, 'plugin', 'notes', 'add', 'From the CLI'), 'Note saved')
  assert.match((await json(plugin + '/view')).text, /From the UI\nFrom the CLI\nWorkflow saves: 1/)
  await assert.rejects(cli(b, 'plugin', 'notes', 'list'), { stderr: /disabled/i })
  await assert.rejects(cli(root, 'plugin', 'notes', 'list'), { stderr: /registered/i })
  await assert.rejects(cli(a, 'plugin', 'notes', 'unknown'), { stderr: /unknown/i })
  assert.equal((await api('plugin', { method: 'POST', body: '{}' })).status, 403)
  await json(plugin, put({ enabled: false }))
  await save()
  await json(plugin, put({ enabled: true }))
  assert.match(await cli(a, 'plugin', 'notes', 'list'), /Workflow saves: 1/)
})

test('only local packages can run and symbolic links cannot redirect project writes', async t => {
  const { a, b, home, api, plugin, alpha } = await setup(t)
  await mkdir(join(a, '.vibe/plugins/other'), { recursive: true })
  await writeFile(join(a, '.vibe/plugins/other/index.cjs'), 'throw Error("project code ran")')
  assert.equal((await api(alpha + 'plugins/other', put({ enabled: true }))).status, 404)
  await symlink(b, join(a, '.vibe/plugins/notes'), 'dir')
  assert.equal((await api(plugin, put({ enabled: true }))).status, 400)
  assert.deepEqual(await readdir(b), ['.vibe'])
  await mkdir(join(home, 'catalog'))
  await symlink(b, join(home, 'catalog/unsafe'), 'dir')
  assert.notEqual((await api('plugins/unsafe', put({ installed: true }))).status, 200)
})

test('a damaged installation contributes nothing until repaired and approved again', async t => {
  const { a, home, alpha, plugin, api, json } = await setup(t)
  await prepare(a, { notes: { reference: 'Approval rules' } })
  await json(plugin, put({ enabled: true }))
  const handler = join(home, 'plugins/notes/index.cjs')
  await unlink(handler)
  assert.deepEqual((await json(alpha + 'start')).context, [])
  await symlink(join(import.meta.dirname, '../src/catalog/notes/index.cjs'), handler)
  assert.equal((await api(plugin + '/view')).status, 400)
  const broken = (await json('plugins')).find(p => p.id === 'notes')
  assert.equal(broken.installed, true)
  assert.match(broken.error, /symbolic link/i)
  await json('plugins/notes', put({ installed: false }))
  await json('plugins/notes', put({ installed: true }))
  assert.deepEqual((await json(alpha + 'start')).context, [])
  await json(plugin, put({ enabled: true }))
  assert.equal((await api(alpha + 'start')).status, 200)
})

test('a new approval cannot accept results started under a revoked approval', async t => {
  const { home, a } = await workspace(t)
  await mkdir(home)
  // Use the daemon functions directly so both changes happen before the worker returns.
  const previous = process.env.DOTVIBE_HOME
  process.env.DOTVIBE_HOME = home
  t.after(() => {
    if (previous === undefined) delete process.env.DOTVIBE_HOME
    else process.env.DOTVIBE_HOME = previous
  })
  assert.equal((await import('../src/state.js')).home, home)
  const { configurePlugin } = await import('../src/plugins.js')
  const { invoke } = await import('../src/plugin-runtime.js')
  const project = { root: a, id: 'alpha' }
  const enable = enabled => configurePlugin(project, 'notes', { enabled })
  enable(true)
  const action = invoke(project, 'notes', 'action', 'add', 'Stale content')
  enable(false)
  enable(true)
  await assert.rejects(action, /approval changed/i)
  assert.doesNotMatch((await invoke(project, 'notes', 'view')).text, /Stale content/)
})

test('invalid plugin keys and malformed step properties fail validation', () => {
  for (const plugins of [[], { '../notes': {} }, { notes: null }, { notes: { title: [] } }]) {
    assert.throws(() => validateGraph(example(plugins)), /plugin/i)
  }
  validateGraph(example({ unavailable: { key: 'Preserve this' } }))
})

test('a failed event reports a warning without rejecting or repeating the save', async t => {
  const { json, plugin, alpha, home } = await setup(t)
  const source = await catalog(home)
  await writeFile(join(source, 'index.cjs'), 'module.exports = () => { throw Error("Notebook closed") }')
  await json(plugin, put({ enabled: true, source: join(home, 'catalog') }))
  const file = alpha + 'workflow'
  const value = example()
  const saved = await json(file, put({ value, revision: null }))
  assert.match(saved.warning, /Notebook closed/)
  assert.equal((await json(file)).revision, saved.revision)
})
