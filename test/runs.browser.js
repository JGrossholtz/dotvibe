import test from 'node:test'
import assert from 'node:assert/strict'
import { openApp } from './browser.js'
import { prepare, put } from './plugin-setup.js'

test('the run list and detail show the same number even when titles match', async t => {
  const { a, cli, page } = await openApp(t)
  await prepare(a)
  const begin = async () => JSON.parse(await cli(a, 'run', 'begin', '--title', 'Export'))
  const first = await begin()
  await begin()
  await cli(a, 'run', 'pause', first.id, 'Feedback')
  await page.getByRole('tab', { name: 'Runs' }).click()
  await page.getByRole('heading', { name: '#1 Export' }).waitFor()
  assert.deepEqual(await page.locator('.run-item strong').allTextContents(), ['#1 Export', '#2 Export'])
  await page.getByRole('button', { name: /#2 Export/ }).click()
  await page.getByRole('heading', { name: '#2 Export' }).waitFor()
})

test('the workflow snapshot counts agent instructions without counting both workflow versions', async t => {
  const { a, page, cli, button, connect } = await openApp(t)
  await prepare(a, { notes: { reference: 'Checklist' } })
  const { api, id } = await connect()
  assert.ok((await api('projects/' + id + '/plugins/notes', put({ enabled: true }))).ok)
  const run = JSON.parse(await cli(a, 'run', 'begin'))
  await page.getByRole('tab', { name: 'Runs' }).click()
  await button('View workflow snapshot').waitFor()
  const panel = page.locator('.runs-page .detail-panel')
  assert.match(await panel.innerText(), /1 agent instruction file\b/)
  await button('View workflow snapshot').click()
  const snapshot = page.getByRole('dialog', { name: 'Workflow snapshot' })
  assert.deepEqual(await snapshot.locator('h3').allTextContents(), run.files)
  assert.ok(run.files.includes('source.md'))
})
