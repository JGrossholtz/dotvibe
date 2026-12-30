import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pluginContract } from './plugin-contract.js'
import { example, prepare } from './plugin-setup.js'

const fixture = name => join(import.meta.dirname, 'fixtures/plugins', name)

test('agent.saved reaches the observer once per successful save in an enabled project', async t => {
  const { alpha, beta } = await pluginContract(t, fixture('save-observer'))
  assert.equal(await alpha.view(), '')
  const first = await alpha.request('agent', { value: 'First save', revision: null })
  assert.equal(await alpha.view(), 'agent.saved')
  await alpha.request('agent', { value: 'Stale', revision: null }, 409)
  await beta.request('agent', { value: 'Other project', revision: null })
  await beta.view(403)
  await beta.enable(true)
  await alpha.enable(false)
  await alpha.request('agent', { value: 'Disabled', revision: first.revision })
  await alpha.enable(true)
  assert.equal(await alpha.view(), 'agent.saved')
  assert.equal(await beta.view(), '')
})

test('a project can use all seven contributions without exposing them to a second project', async t => {
  const { alpha, beta } = await pluginContract(t, join(import.meta.dirname, '../src/catalog/notes'))
  await alpha.settings({ heading: 'Review log' })
  await alpha.action('add', 'Check the filter')
  await alpha.action('undeclared', '', 404)
  await alpha.request('agent', { value: 'Review changes', revision: null })
  const value = example({ notes: { reference: 'Approval rules' } })
  await alpha.request('workflow', { value, revision: null })
  assert.deepEqual((await alpha.request('workflow')).value, value)
  assert.match((await alpha.request('start')).context[0], /Review — Approval rules/)
  assert.equal(await alpha.view(), 'Review log\nCheck the filter\nWorkflow saves: 1')
  assert.equal(await alpha.command('list'), await alpha.view())
  await beta.action('add', 'Denied', 403)
  await beta.view(403)
  await assert.rejects(beta.command('list'), { stderr: /disabled/i })
})

test('agent files and empty subfolders are created locally and updates check the previous text', async t => {
  const { alpha, beta } = await pluginContract(t, fixture('agent-writer'))
  const folder = join(alpha.path, '.vibe/agents/reviewer')
  const file = join(folder, 'AGENT.md')
  await alpha.action('create', 'reviewer')
  assert.equal(await readFile(file, 'utf8'), 'Review the change.\n')
  assert.deepEqual(await readdir(join(folder, 'reports')), [])
  await alpha.action('create', 'reviewer', 409)
  await alpha.action('update', 'missing', 409)
  await alpha.command('update', 'reviewer')
  assert.equal(await readFile(file, 'utf8'), 'Review the change and its tests.\n')
  await writeFile(file, 'Handwritten instructions')
  await alpha.action('update', 'reviewer', 409)
  assert.equal(await readFile(file, 'utf8'), 'Handwritten instructions')
  await beta.action('create', 'reviewer', 403)
  await assert.rejects(stat(join(beta.path, '.vibe/agents')), { code: 'ENOENT' })
  await alpha.enable(false)
  await assert.rejects(alpha.command('create', 'other'), { stderr: /disabled/i })
})

test('only mutating handlers may write files and a save event can create a report', async t => {
  const tmp = await mkdtemp(join(tmpdir(), 'dotvibe-contract-'))
  t.after(() => rm(tmp, { recursive: true, force: true }))
  const folder = join(tmp, 'report')
  await mkdir(folder)
  await writeFile(join(folder, 'plugin.json'), JSON.stringify({
    name: 'Report', version: '1', events: ['agent.saved'], view: 'Report', context: true
  }))
  await writeFile(join(folder, 'index.cjs'),
    "module.exports = ({type}) => ({files: [{path: 'reports/' + type, text: 'Recorded'}]})")
  const { alpha } = await pluginContract(t, folder)
  await alpha.request('agent', { value: 'Save', revision: null })
  await alpha.request('workflow', { value: example(), revision: null })
  await alpha.view(400)
  await alpha.request('start', undefined, 400)
  assert.deepEqual(await readdir(join(alpha.path, '.vibe/reports')), ['event'])
})

test('invalid file requests cannot change core instructions, cross links or leave partial edits', async t => {
  const { alpha, beta } = await pluginContract(t, fixture('agent-writer'))
  await prepare(alpha.path)
  const root = join(alpha.path, '.vibe')
  await alpha.action('create', 'project', 400)
  await symlink(beta.path, join(root, 'agents/linked'), 'dir')
  await alpha.action('create', 'linked', 400)
  assert.deepEqual(await readdir(beta.path), ['.vibe'])
  assert.equal(await readFile(join(root, 'agents/project/AGENT.md'), 'utf8'), 'Check the work.')
  const { applyPluginFiles } = await import('../src/plugin-files.js')
  const file = { path: 'reports/new.md', text: 'New' }
  for (const path of ['skills.md', 'agents/project/AGENT.md', '../outside', '/absolute', 'x/../y',
    'x\\y', 'C:/outside', 'x//y', 'plugins/other/data', 'plugins/writer/settings.json', 'plugins/writer/state.json']) {
    assert.throws(() => applyPluginFiles(alpha.path, 'writer', { files: [file, { path, text: 'No' }] }), /path|protected/i)
  }
  assert.throws(() => applyPluginFiles(alpha.path, 'writer', { directories: ['../bad'] }), /path/i)
  await assert.rejects(stat(join(root, 'reports')), { code: 'ENOENT' })
  await mkdir(join(root, 'reports'))
  await writeFile(join(root, 'reports/original'), 'User edit')
  assert.throws(() => applyPluginFiles(alpha.path, 'writer', {
    files: [file, { path: 'reports/original', previous: 'Old', text: 'New' }]
  }), { status: 409 })
  assert.deepEqual(await readdir(join(root, 'reports')), ['original'])
})
