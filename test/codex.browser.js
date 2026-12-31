import test from 'node:test'
import assert from 'node:assert/strict'
import { openApp } from './browser.js'
import { fakeCodex } from './codex-setup.js'

test('Start launches a tracked Codex supervisor and Runs continues the original conversation', async t => {
  const env = await openApp(t)
  const { page, button } = env
  const { request, calls, script } = await fakeCodex(env)
  const id = crypto.randomUUID()
  await script([
    { id, reply: { action: 'pause', message: 'Which file?' } },
    { id, reply: { action: 'advance', transition: 'ok', message: 'All checked' } }
  ])
  await page.reload()
  await button('Start').click()
  await button('Copy').waitFor()
  assert.equal(await button('Run with Codex').count(), 0)
  await page.keyboard.press('Escape')
  for (const plugin of ['multi-agent', 'codex']) {
    assert.ok((await request('plugins/' + plugin, { enabled: true })).ok, 'Enable ' + plugin)
  }
  await page.reload()
  await button('Start').click()
  await button('Run with Codex').waitFor()
  assert.deepEqual(await calls(), [])
  await button('Run with Codex').click()
  const panel = page.locator('.runs-page .progress-note')
  await panel.getByText('Which file?', { exact: true }).waitFor()
  await panel.getByText('codex resume ' + id, { exact: true }).waitFor()
  await button('Resume').click()
  await page.getByLabel('Reply to supervisor').fill('Review the README')
  await button('Continue with Codex').click()
  await panel.getByText('Final step').waitFor()
  await panel.getByText('All checked').waitFor()
  await panel.getByRole('button', { name: 'Copy session command' }).click()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'codex resume ' + id)
  assert.equal((await calls()).length, 2)
})
