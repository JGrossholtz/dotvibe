import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { prepare } from './plugin-setup.js'
import { workspace } from './setup.js'

test('concurrent or revoked handlers cannot overwrite a newer report or escape the run', async t => {
  const { home, a } = await workspace(t)
  const previous = process.env.DOTVIBE_HOME
  process.env.DOTVIBE_HOME = home
  t.after(() => {
    if (previous === undefined) delete process.env.DOTVIBE_HOME
    else process.env.DOTVIBE_HOME = previous
  })
  const { configurePlugin } = await import('../src/plugins.js')
  const { invoke } = await import('../src/plugin-runtime.js')
  const { runCommand } = await import('../src/runs.js')
  const project = { root: a, id: crypto.randomUUID() }
  const folder = join(home, 'catalog/reports')
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, 'plugin.json'), JSON.stringify({
    name: 'Reports', version: '1', runData: true, commands: { add: 'Add' }
  }))
  await writeFile(join(folder, 'index.cjs'), `
    module.exports = ({input}) => ({
      runData: { text: input },
      files: input === 'escape' ? [{path: '../run.json', text: input}] : []
    })`)
  await prepare(a)
  const enable = enabled => configurePlugin(project, 'reports', { enabled })
  enable(true)
  const item = await runCommand(project, ['begin'])
  const write = input => invoke(project, 'reports', 'command', 'add', input, [], item.id)
  const outcomes = await Promise.allSettled([write('First'), write('Second')])
  assert.equal(outcomes.filter(item => item.status === 'fulfilled').length, 1)
  assert.equal(outcomes.find(item => item.status === 'rejected').reason.status, 409)
  const file = join(item.snapshot, '../plugins/reports/state.json')
  const saved = await readFile(file, 'utf8')
  await assert.rejects(write('escape'), /invalid plugin file/i)
  const pending = write('Revoked')
  enable(false)
  enable(true)
  await assert.rejects(pending, /approval changed/i)
  assert.equal(await readFile(file, 'utf8'), saved)
})

test('default profiles use absolute XDG state or fall back to local user state', async t => {
  for (const stateHome of ['absolute', 'relative']) {
    const { a, root, cli, connect } = await workspace(t, { useDefaultConfig: true, stateHome })
    await cli(a, 'install')
    await cli(a, 'init')
    await prepare(a)
    const { id } = await connect()
    const item = JSON.parse(await cli(a, 'run', 'begin'))
    const state = stateHome === 'absolute' ? 'history' : '.local/state'
    assert.equal(item.snapshot, join(root, state, 'dotvibe/runs', id, item.id, 'snapshot'))
  }
})
