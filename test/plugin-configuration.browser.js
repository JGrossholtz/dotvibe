import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { openApp } from './browser.js'

test('a Home configuration link opens a plugin page without losing a project draft or enabling the plugin', async t => {
  const { page, button, home } = await openApp(t)
  const folder = join(home, 'catalog/relay')
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, 'plugin.json'), JSON.stringify({
    name: 'Relay', version: '1', configuration: {
      server: { label: 'Server URL', type: 'url' }, team: { label: 'Team <name>', type: 'text' }
    }
  }))
  await writeFile(join(folder, 'index.cjs'), 'throw Error("Configuration should not run plugin code.")')
  await button('Add step').click()
  await page.getByLabel('Title', { exact: true }).fill('Unfinished')
  const tab = name => page.getByRole('tab', { name, exact: true })
  await tab('Home').click()
  const install = page.getByLabel('Install Relay')
  const link = page.getByRole('link', { name: 'Configuration', exact: true })
  await install.waitFor()
  assert.equal(await link.count(), 0)
  await install.check()
  await link.click()
  await page.getByRole('heading', { name: 'Relay configuration' }).waitFor()
  assert.equal(new URL(page.url()).pathname, '/plugins/relay/configuration')
  await page.getByLabel('Server URL').fill('https://relay.example.org')
  await page.getByLabel('Team <name>').fill('Design')
  await button('Save configuration').click()
  await page.getByText('Configuration saved', { exact: true }).waitFor()
  await page.goBack()
  assert.ok(await install.isChecked())
  await link.click()
  assert.equal(await page.getByLabel('Team <name>').inputValue(), 'Design')
  await page.getByRole('link', { name: 'Back to plugins' }).click()
  await tab('Alpha').click()
  assert.equal(await page.getByLabel('Title', { exact: true }).inputValue(), 'Unfinished')
  await button('Plugins').click()
  assert.equal(await page.getByLabel('Enable Relay').isChecked(), false)
  await page.keyboard.press('Escape')
  await tab('Home').click()
  await install.uncheck()
  await link.waitFor({ state: 'detached' })
  await writeFile(join(folder, 'plugin.json'), JSON.stringify({
    name: 'Relay', version: '2', configuration: { team: { label: 'Team URL', type: 'url' } }
  }))
  await install.check()
  await link.waitFor()
  assert.match(await page.locator('.plugin-card').filter({ has: link }).innerText(), /Team URL/)
  await link.click()
  await page.getByLabel('Team URL').waitFor()
  assert.match(await page.getByRole('alert').innerText(), /Team URL/)
  assert.equal(await page.getByLabel('Team URL').inputValue(), 'Design')
  await page.getByLabel('Team URL').fill('https://team.example.org')
  await button('Save configuration').click()
  await page.getByText('Configuration saved', { exact: true }).waitFor()
  await page.getByRole('link', { name: 'Back to plugins' }).click()
  await link.waitFor()
  assert.doesNotMatch(await page.locator('.plugin-card').filter({ has: link }).innerText(), /Team URL/)
})
