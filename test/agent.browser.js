import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { openApp } from './browser.js'

test('save Markdown from the Agent panel and reopen it in a fresh page', async t => {
  const { a, page, button } = await openApp(t)
  const text = '# Supervisor\n\nRead <README> & report in English.'
  await button('Agent').click()
  const file = '.vibe/agents/project/AGENT.md'
  assert.equal(await page.getByRole('dialog').getByText(file, { exact: true }).count(), 1)
  const instructions = page.getByLabel('Instructions', { exact: true })
  await instructions.fill('   ')
  await button('Save agent').click()
  await page.getByText('Instructions are required.').waitFor()
  await instructions.fill(text)
  await button('Save agent').click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  assert.equal(await readFile(join(a, file), 'utf8'), text)
  await page.reload()
  await button('Agent').click()
  assert.equal(await instructions.inputValue(), text)
})
