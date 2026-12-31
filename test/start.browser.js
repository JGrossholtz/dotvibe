import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { openApp } from './browser.js'
import { example, prepare, put } from './plugin-setup.js'
import { roster } from './assignment-plugin.js'
import { serializeWorkflow } from '../src/workflow.js'

test('Start supplies the complete delegation protocol even without plugin context', async t => {
  const { a, home, page, button, connect, cli } = await openApp(t)
  await roster(home, `module.exports = ({ type, bound }) => {
    if (type === 'editor') return { fields: [] }
    if (type === 'resolve') return { action: bound ? 'resume' : 'create' }
    throw Error('Unexpected request')
  }`)
  const manifest = join(home, 'catalog/roster/plugin.json')
  const data = JSON.parse(await readFile(manifest, 'utf8'))
  delete data.context
  await writeFile(manifest, JSON.stringify(data))
  const { api, id } = await connect()
  await api('projects/' + id + '/plugins/roster', put({ enabled: true }))
  await prepare(a)
  const graph = example()
  graph.instances.audit = { name: 'Audit', agent: 'project', plugin: 'roster' }
  graph.steps[0].instance = 'audit'
  graph.transitions.push({ id: 'retry', source: 'review', target: 'review', condition: 'Retry', prompt: 'Recheck.' })
  await writeFile(join(a, '.vibe/skills.md'), serializeWorkflow(graph))
  await page.reload()
  await button('Start').click()
  const prompt = await page.locator('.start-dialog[open] pre').textContent()
  assert.match(prompt, /dotvibe run resolve RUN STEP/)
  assert.match(prompt, /dotvibe run bind RUN INSTANCE PROVIDER SESSION/)
  assert.match(prompt, /resume.*same/i)
  assert.doesNotMatch(prompt, /native subagent/)
  const run = async (...args) => JSON.parse(await cli(a, 'run', ...args))
  const revision = prompt.match(/--revision ([a-f0-9]{64})/)[1]
  const item = await run('begin', '--revision', revision)
  const first = await run('resolve', item.id, 'review')
  assert.equal(first.action, 'create')
  await run('bind', item.id, first.instanceId, 'sample', 'first-review')
  await run('advance', item.id, 'retry')
  const again = await run('resolve', item.id, 'review')
  assert.equal(again.action, 'resume')
  assert.equal(again.providerSessionId, 'first-review')
  assert.equal((await run('advance', item.id, 'ok')).history.length, 2)
})

test('Start refreshes stale plugin UI before offering a different prompt', async t => {
  const { a, home, page, button, connect } = await openApp(t)
  await roster(home)
  await prepare(a)
  const { api, id } = await connect()
  const toggle = enabled => api('projects/' + id + '/plugins/roster', put({ enabled }))
  assert.ok((await toggle(true)).ok)
  const graph = example()
  graph.instances.audit = { name: 'Audit', agent: 'project', plugin: 'roster' }
  graph.steps[0].instance = 'audit'
  await writeFile(join(a, '.vibe/skills.md'), serializeWorkflow(graph))
  await page.reload()
  await page.locator('.step .owner-mark').filter({ hasText: 'Audit' }).waitFor()
  assert.ok((await toggle(false)).ok)
  await button('Start').click()
  await page.locator('.plugin-warning').filter({ hasText: /Roster.*supervisor/ }).waitFor()
  assert.equal(await page.locator('.start-dialog[open], .step .owner-mark, [data-page="plugin-roster"]').count(), 0)
  await button('Start').click()
  assert.match(await page.locator('.start-dialog[open] pre').textContent(), /Use the main session/)
})

test('Start detects changed capabilities even when a local plugin keeps its version', async t => {
  const { a, home, page, button, connect } = await openApp(t)
  await roster(home)
  await prepare(a)
  const { api, id } = await connect()
  const enable = () => api('projects/' + id + '/plugins/roster', put({ enabled: true }))
  assert.ok((await enable()).ok)
  const graph = example()
  graph.instances.audit = { name: 'Audit', agent: 'project', plugin: 'roster' }
  graph.steps[0].instance = 'audit'
  await writeFile(join(a, '.vibe/skills.md'), serializeWorkflow(graph))
  await page.reload()
  await page.locator('.step .owner-mark').filter({ hasText: 'Audit' }).waitFor()
  assert.ok((await api('plugins/roster', put({ installed: false }))).ok)
  await writeFile(join(home, 'catalog/roster/plugin.json'), JSON.stringify({ name: 'Roster', version: '1' }))
  assert.ok((await enable()).ok)
  await button('Start').click()
  await page.locator('.plugin-warning').filter({ hasText: /missing assignment support/ }).waitFor()
  assert.equal(await page.locator('.start-dialog[open], .step .owner-mark, [data-page="plugin-roster"]').count(), 0)
})

test('Start copies the project path independently of the prompt and run tracking', async t => {
  const { page, button, a, cli } = await openApp(t)
  await prepare(a)
  await page.reload()
  await button('Start').click()
  const dialog = page.getByRole('dialog', { name: 'Start workflow' })
  const track = dialog.getByLabel('Track this run')
  await track.check()
  const prompt = await dialog.locator('pre').textContent()
  await dialog.getByText(a, { exact: true }).click()
  await dialog.getByText('Path copied', { exact: true }).waitFor()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), a)
  assert.ok(await track.isChecked())
  assert.equal(await dialog.locator('pre').textContent(), prompt)
  await button('Copy').click()
  await button('Copied').waitFor()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), prompt)
  await dialog.getByRole('button', { name: /Copy project path/ }).press('Enter')
  await dialog.getByText('Path copied', { exact: true }).waitFor()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), a)
  assert.deepEqual(JSON.parse(await cli(a, 'run', 'list')), [])
})

test('Start keeps the path available for manual copying when clipboard access fails', async t => {
  const { page, button, a } = await openApp(t)
  await prepare(a)
  await page.reload()
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => { throw new Error('Permission denied') }
  })
  await button('Start').click()
  const dialog = page.getByRole('dialog', { name: 'Start workflow' })
  await dialog.getByText(a, { exact: true }).click()
  await dialog.getByRole('alert').filter({ hasText: /copy the path manually/i }).waitFor()
  assert.equal(await page.evaluate(() => window.getSelection().toString()), a)
  assert.equal(await dialog.getByText('Path copied').count(), 0)
})

test('Start copies only the documented prompt for the saved files in the active folder', async t => {
  const { page, button, a } = await openApp(t)
  const start = button('Start')
  await button('Add step').click()
  assert.equal(await start.isDisabled(), true)
  await page.getByLabel('Title', { exact: true }).fill('Test')
  await page.getByLabel('Exit condition').fill('Tests pass')
  await button('Save workflow').click()
  await page.getByText('Workflow saved', { exact: true }).waitFor()
  assert.equal(await start.isDisabled(), true)
  await button('Agent').click()
  await page.getByLabel('Instructions', { exact: true }).fill('Report in English.')
  await button('Save agent').click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  assert.deepEqual(await readdir(a), ['.vibe'])
  const original = await readdir(a, { recursive: true })
  await start.click()
  const dialog = page.getByRole('dialog', { name: 'Start workflow' })
  await dialog.getByText(a, { exact: true }).waitFor()
  await button('Copy').click()
  await button('Copied').waitFor()
  const spec = await readFile(new URL('../doc/spec/v1.md', import.meta.url), 'utf8')
  const expected = spec.split('```text\n')[1].split('\n```')[0]
  assert.match(expected, /entry/)
  assert.match(expected, /exactly one/i)
  assert.match(expected, /target/)
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expected)
  assert.deepEqual(await readdir(a, { recursive: true }), original)
  await page.keyboard.press('Escape')
  await page.getByLabel('Title', { exact: true }).fill('Changed')
  assert.equal(await start.isDisabled(), true)
  await button('Save workflow').click()
  await page.getByText('Workflow saved', { exact: true }).waitFor()
  await rename(join(a, '.vibe/skills.md'), join(a, 'saved'))
  await start.click()
  await page.getByRole('status').filter({ hasText: /skills.md/ }).waitFor()
  assert.equal(await dialog.isVisible(), false)
})
