import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { openApp } from './browser.js'

test('a local plugin contributes its own tab and path icon alongside other project views', async t => {
  const { home, page, button } = await openApp(t)
  const folder = join(home, 'catalog/library')
  await mkdir(folder, { recursive: true })
  const projectTab = { title: 'Docs <new>', icon: 'M4 5L12 20L20 5Z' }
  await writeFile(join(folder, 'plugin.json'), JSON.stringify({
    name: 'Library', version: '1', view: 'Index', projectTab
  }))
  await writeFile(join(folder, 'index.cjs'), 'module.exports = () => ({ text: "<b>Chapter One</b>" })')
  const docs = page.getByRole('tab', { name: projectTab.title })
  await button('Plugins').click()
  await page.getByLabel('Enable Library').check()
  await page.getByLabel('Enable Multi-agent').check()
  await page.keyboard.press('Escape')
  await docs.click()
  assert.equal(await docs.locator('svg path').getAttribute('d'), projectTab.icon)
  await page.locator('.plugin-page').getByText('<b>Chapter One</b>', { exact: true }).waitFor()
  await page.getByRole('tab', { name: 'Agents' }).click()
  await page.getByText('Project agents', { exact: true }).waitFor()
  await docs.click()
  await button('Plugins').click()
  await page.getByLabel('Enable Library').uncheck()
  await docs.waitFor({ state: 'detached' })
  await page.keyboard.press('Escape')
  await page.getByRole('tab', { name: 'Workflow', selected: true }).waitFor()
  await page.getByRole('tab', { name: 'Agents' }).waitFor()
})
