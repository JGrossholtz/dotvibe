import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { openApp } from './browser.js'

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
