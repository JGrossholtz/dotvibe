import test from 'node:test'
import assert from 'node:assert/strict'
import { rename } from 'node:fs/promises'
import { openApp } from './browser.js'

test('Home opens projects in internal tabs and refreshes the registry', async t => {
  const { cli, page, a, b, button } = await openApp(t, false)
  const tab = name => page.getByRole('tab', { name, exact: true })
  await page.getByRole('main').getByText('dotvibe init', { exact: true }).waitFor()
  assert.equal(await page.getByText('Folders registered for your account').count(), 1)
  await cli(a, 'init')
  await cli(b, 'init')
  await button('Refresh projects').click()
  await button('Open Alpha').click()
  await tab('Home').click()
  await button('Open Beta').click()
  await tab('Home').click()
  await button('Open Alpha').click()
  assert.equal(await page.getByRole('tab').count(), 3)
  assert.equal(await tab('Alpha').getAttribute('aria-selected'), 'true')
  assert.equal(page.context().pages().length, 1)
  assert.match(page.url(), /\/projects\/[\w-]+$/)
  await page.reload()
  await tab('Alpha').waitFor()
  await button('Close Alpha').click()
  await rename(b, b + '-moved')
  await tab('Home').click()
  await page.getByText('Unavailable').waitFor()
  assert.equal(await button('Open Beta').isDisabled(), true)
  assert.equal(await button('Open Alpha').isEnabled(), true)
})
