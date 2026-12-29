import test from 'node:test'
import assert from 'node:assert/strict'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { workspace } from './setup.js'

test('a paired browser can open Home and project bookmarks across daemon restarts', async t => {
  const { root, home: config, port, a, cli, connect } = await workspace(t, { useDefaultConfig: true })
  const output = await cli(root, 'install')
  const origin = 'http://vibe.localhost:' + port
  assert.ok(output.includes(origin))
  await cli(a, 'init')
  const { url, api } = await connect()
  assert.equal(url.origin, origin)
  assert.equal((await api('projects', { headers: {} })).status, 401)
  assert.equal((await api('projects', { headers: { Origin: 'http://127.0.0.1:' + port } })).status, 403)
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto(url.href)
  await page.getByRole('tab', { name: 'Alpha', selected: true }).waitFor({ timeout: 4000 })
  if (process.platform !== 'win32') {
    assert.equal((await stat(join(config, 'browser.key'))).mode & 0o777, 0o600)
  }
  const bookmark = url.origin + url.pathname
  assert.equal(page.url(), bookmark)
  const home = await context.newPage()
  await home.goto(url.origin)
  await home.getByRole('button', { name: 'Open Alpha' }).waitFor({ timeout: 4000 })
  await cli(root, 'stop')
  const next = await connect(a)
  assert.equal(next.url.origin, url.origin)
  assert.notEqual(next.url.hash, url.hash)
  assert.equal((await api('projects')).status, 401)
  await page.goto(bookmark)
  await page.getByRole('tab', { name: 'Alpha', selected: true }).waitFor({ timeout: 4000 })
  const other = await browser.newPage()
  await other.goto(url.origin)
  await other.getByText(/from the terminal/).waitFor({ timeout: 4000 })
  assert.equal(await other.getByRole('button', { name: 'Open Alpha' }).count(), 0)
})
