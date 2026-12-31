import test from 'node:test'
import assert from 'node:assert/strict'
import { openApp } from './browser.js'
import { prepare } from './plugin-setup.js'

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
