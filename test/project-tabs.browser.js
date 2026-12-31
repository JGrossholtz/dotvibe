import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { openApp } from './browser.js'
import { roster } from './assignment-plugin.js'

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

test('a local assignment plugin supplies the editor, marker, selector and saved owner', async t => {
  const { home, page, button, a } = await openApp(t)
  await roster(home)
  const field = name => page.getByLabel(name, { exact: true })
  await button('Add step').click()
  await field('Title').fill('Review')
  await field('Exit condition').fill('Approved')
  await button('Plugins').click()
  await field('Enable Roster').check()
  const team = page.getByRole('tab', { name: 'Team' })
  await team.waitFor()
  await page.keyboard.press('Escape')
  await team.click()
  await button('New person').click()
  await field('Name').fill('Developer')
  await page.getByRole('textbox', { name: 'Instructions' }).fill('Private text')
  await field('Team color').selectOption('blue')
  assert.equal(await field('Model').count(), 0)
  await button('Save person').click()
  await button('New seat').click()
  await field('Seat name').fill('Build')
  await button('Add seat').click()
  await page.getByRole('tab', { name: 'Workflow' }).click()
  await field('Seat').selectOption({ label: 'Build' })
  const marker = page.locator('.step .owner-mark')
  assert.equal(await marker.locator('path').getAttribute('d'), 'M2 3L8 9')
  await button('Save workflow').click()
  await page.getByText('Workflow saved', { exact: true }).waitFor()
  assert.match(await readFile(join(a, '.vibe/skills.md'), 'utf8'), /"plugin": "roster"/)
})
