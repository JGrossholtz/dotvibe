import test from 'node:test'
import assert from 'node:assert/strict'
import { openApp } from './browser.js'
import { prepare, put } from './plugin-setup.js'

test('older Codex sessions remain reachable from completed steps without an assignment editor', async t => {
  const { a, page, cli, connect } = await openApp(t)
  await prepare(a)
  const session = crypto.randomUUID()
  const run = JSON.parse(await cli(a, 'run', 'begin', '--provider', 'codex', '--session', session))
  await cli(a, 'run', 'advance', run.id, 'ok')
  const { api, id } = await connect()
  assert.ok((await api('projects/' + id + '/plugins/codex', put({ enabled: true }))).ok)
  await page.reload()
  await page.getByRole('tab', { name: 'Runs' }).click()
  const panel = page.locator('.progress-note')
  await panel.getByText('Final step').waitFor()
  await panel.getByText('codex resume ' + session, { exact: true }).waitFor()
})
