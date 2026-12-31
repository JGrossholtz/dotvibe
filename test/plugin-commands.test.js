import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { workspace } from './setup.js'
import { prepare, put } from './plugin-setup.js'

test('people and agents can discover and call project and run commands by ID or unambiguous alias', async t => {
  const { cli, home, a, b, connect } = await workspace(t)
  await cli(a, 'install')
  await cli(a, 'init')
  await cli(b, 'init')
  await prepare(a)
  const { api, id } = await connect(a)
  async function add(name, alias) {
    const dir = join(home, 'catalog', name)
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'plugin.json'), JSON.stringify({
      name, version: '1', alias, commands: { show: 'Show arguments' }, runData: true
    }))
    await writeFile(join(dir, 'index.cjs'), `module.exports = ({ args, input, run }) =>
      ({ text: JSON.stringify({ args, input, run: run?.id }) })`)
    const result = await api('projects/' + id + '/plugins/' + name, put({ enabled: true }))
    assert.equal(result.status, 200)
  }
  await add('guide', 'docs')
  const args = ['two words', '', '--option', 'exact "quotes"', 'ç']
  const result = { args, input: args.join(' ') }
  for (const ref of ['guide', 'docs']) {
    assert.deepEqual(JSON.parse(await cli(a, 'plugin', ref, 'show', ...args)), result)
  }
  assert.match(await cli(a, 'plugin'), /guide.*docs.*show.*Show arguments/)
  assert.match(await cli(a, 'plugin', 'docs'), /show.*Show arguments/)
  assert.deepEqual(JSON.parse(await cli(a, 'plugin', 'docs', 'show')).args, [])
  await assert.rejects(cli(b, 'plugin', 'docs', 'show'), /disabled|unavailable/i)
  await assert.rejects(cli(a, 'plugin', 'docs', 'missing'), /Unknown plugin command/)
  const run = JSON.parse(await cli(a, 'run', 'begin'))
  const data = JSON.parse(await cli(a, 'run', 'plugin', run.id, 'docs', 'show', ...args))
  assert.deepEqual(data, { ...result, run: run.id })
  await api('projects/' + id + '/plugins/notes', put({ enabled: true }))
  assert.equal(await cli(a, 'run', 'plugin', run.id, 'notes', 'add', 'Text'), 'Note saved')
  assert.equal(await cli(a, 'run', 'plugin', run.id, 'notes', 'list'), await cli(a, 'plugin', 'notes', 'list'))
  await add('manual', 'docs')
  await assert.rejects(cli(a, 'plugin', 'docs', 'show'), /ambiguous/i)
  assert.deepEqual(JSON.parse(await cli(a, 'plugin', 'guide', 'show', ...args)), result)
})
