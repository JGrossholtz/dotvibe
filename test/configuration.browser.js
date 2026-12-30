import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { openApp } from './browser.js'

test('Apply sets the dialogue language for existing and future project tabs', async t => {
  const { page, button, cli, connect, root, a, b } = await openApp(t, false)
  const home = page.getByRole('tab', { name: 'Home' })
  const field = page.getByRole('textbox', { name: 'Dialogue language' })
  const apply = button('Apply')
  const empty = await page.getByText('No projects yet').boundingBox()
  const heading = await page.getByRole('heading', { name: 'General configuration' }).boundingBox()
  assert.ok(heading.y > empty.y)
  assert.ok((await apply.boundingBox()).y > (await field.boundingBox()).y)
  assert.equal(await field.inputValue(), 'English')

  const doc = await readFile(new URL('../doc/arch/v1.md', import.meta.url), 'utf8')
  const workflow = doc.split('````markdown\n')[1].split('\n````')[0]
  for (const folder of [a, b]) {
    await cli(folder, 'init')
    await mkdir(join(folder, '.vibe/agents/project'), { recursive: true })
    await writeFile(join(folder, '.vibe/agents/project/AGENT.md'), 'Check the work.')
    await writeFile(join(folder, '.vibe/skills.md'), workflow)
  }

  async function checkPrompt(language) {
    await button('Start').click()
    const dialog = page.getByRole('dialog', { name: 'Start workflow' })
    const prompt = await dialog.locator('pre').textContent()
    assert.ok(prompt.endsWith('Report in ' + language + '.'))
    await button('Copy').click()
    await button('Copied').waitFor()
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), prompt)
    await button('Close').click()
    await home.click()
  }

  await button('Refresh projects').click()
  await button('Open Alpha').click()
  await home.click()
  await field.fill('Canadian French')
  await button('Open Alpha').click()
  await checkPrompt('English')
  await field.fill('Canadian French')
  await apply.click()
  await page.getByText('Configuration saved', { exact: true }).waitFor()
  await button('Open Alpha').click()
  await checkPrompt('Canadian French')
  assert.equal(await readFile(join(a, '.vibe/skills.md'), 'utf8'), workflow)
  assert.equal(await readFile(join(a, '.vibe/agents/project/AGENT.md'), 'utf8'), 'Check the work.')

  await cli(root, 'stop')
  await page.goto((await connect(root)).url.href)
  await page.reload()
  assert.equal(await field.inputValue(), 'Canadian French')
  await button('Open Beta').click()
  await checkPrompt('Canadian French')
  await field.fill('')
  await apply.click()
  await page.getByText('Configuration saved', { exact: true }).waitFor()
  assert.equal(await field.inputValue(), 'English')
  await button('Open Alpha').click()
  await checkPrompt('English')
})

test('refreshing Home keeps the dialogue language ready for typing while plugins load', async t => {
  const { page, button } = await openApp(t, false)
  const field = page.getByLabel('Dialogue language')
  await field.waitFor()
  const { promise, resolve } = Promise.withResolvers()
  await page.route('**/api/projects', async route => {
    await promise
    await route.continue()
  })
  await button('Refresh projects').click()
  await field.focus()
  await page.keyboard.press('ControlOrMeta+a')
  resolve()
  await page.getByRole('checkbox', { name: 'Install Project notes' }).waitFor()
  await page.keyboard.type('Spanish')
  assert.equal(await field.inputValue(), 'Spanish')
})

test('a failed Apply keeps the draft available for retry', async t => {
  const { page, button } = await openApp(t, false)
  const field = page.getByLabel('Dialogue language')
  await field.fill('Português do Brasil')
  await page.route('**/api/configuration', route => route.abort())
  await button('Apply').click()
  await page.getByText(/Failed to fetch/).waitFor()
  assert.equal(await field.inputValue(), 'Português do Brasil')
  await page.unroute('**/api/configuration')
  await button('Apply').click()
  await page.getByText('Configuration saved', { exact: true }).waitFor()
  await page.reload()
  assert.equal(await field.inputValue(), 'Português do Brasil')
})
