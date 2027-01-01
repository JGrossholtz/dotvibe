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
  const release = Promise.withResolvers()
  await page.route('**/plugins/multi-agent/editor', async route => {
    await release.promise
    await route.continue()
  }, { times: 1 })
  await page.reload()
  try {
    await page.getByRole('tab', { name: 'Agents' }).waitFor()
    await button('Step 1: Review').waitFor()
    assert.ok(await button('Start').isDisabled(), 'Wait for the supervisor before choosing a launch mode')
  } finally {
    release.resolve()
  }
  await button('Start').click()
  await button('Run with Codex').waitFor()
  assert.deepEqual(await calls(), [])
  await button('Run with Codex').click()
  const panel = page.locator('.runs-page .progress-note')
  await panel.getByText('Which file?', { exact: true }).waitFor()
  await panel.getByText('codex resume ' + id, { exact: true }).waitFor()
  const link = panel.getByRole('link', { name: 'Open chat' })
  assert.equal(await link.getAttribute('href'), 'codex://threads/' + id)
  // Capture the browser handoff without invoking the developer's desktop app.
  await link.evaluate(node => node.addEventListener('click', event => event.preventDefault(), { once: true }))
  await link.click()
  assert.equal((await calls()).length, 1)
  await button('Resume').click()
  await page.getByLabel('Reply to supervisor').fill('Review the README')
  await button('Continue with Codex').click()
  await panel.getByText('Final step').waitFor()
  await panel.getByText('All checked').waitFor()
  await panel.getByRole('button', { name: 'Copy session command' }).click()
  assert.equal(await link.getAttribute('href'), 'codex://threads/' + id)
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'codex resume ' + id)
  assert.equal((await calls()).length, 2)
})

async function configuredSupervisor(t) {
  const env = await openApp(t)
  const { page, button } = env
  const fake = await fakeCodex(env)
  for (const plugin of ['multi-agent', 'codex']) {
    assert.ok((await fake.request('plugins/' + plugin, { enabled: true })).ok)
  }
  await page.reload()
  const agents = page.getByRole('tab', { name: 'Agents' })
  const workflow = page.getByRole('tab', { name: 'Workflow' })
  const model = page.getByRole('combobox', { name: 'Model' })
  const effort = page.getByRole('combobox', { name: 'Reasoning effort' })
  const save = async () => {
    await button('Save agent').click()
    await button('Discard').waitFor({ state: 'hidden' })
  }
  await agents.click()
  await model.selectOption('codex/gpt-6-3-astra')
  await effort.selectOption('high')
  return { ...env, ...fake, agents, workflow, model, effort, save }
}

test('Start launches the saved supervisor directly and reports login errors without opening the prompt', async t => {
  const { page, button, workflow, save, script, calls, login } = await configuredSupervisor(t)
  await save()
  await workflow.click()
  await login('Not logged in')
  await button('Start').click()
  await page.getByText(/Run codex login/).waitFor()
  assert.equal(await page.locator('.start-dialog[open]').count(), 0)
  assert.deepEqual(await calls(), [])
  await login('Logged in using ChatGPT')
  await script([{ id: crypto.randomUUID(), reply: { action: 'pause', message: 'Ready to review?' } }])
  await button('Start').click()
  await page.locator('.progress-note').getByText('Ready to review?').waitFor()
  assert.equal(await page.locator('.start-dialog[open]').count(), 0)
  const turns = await calls()
  assert.equal(turns.length, 1)
  assert.ok(turns[0].args.includes('gpt-6.3-astra'))
  assert.ok(turns[0].args.includes('high'))
})

test('Start manually is supervisor-only and preserves the disabled selections across reloads', async t => {
  const { page, button, agents, workflow, model, effort, save, calls } = await configuredSupervisor(t)
  const manual = page.getByRole('checkbox', { name: 'Start manually' })
  await manual.check()
  assert.ok(await model.isDisabled())
  assert.ok(await effort.isDisabled())
  await save()
  await button('New agent').click()
  assert.equal(await manual.count(), 0)
  assert.ok(await model.isEnabled())
  await page.reload()
  await button('Start').click()
  await button('Copy').waitFor()
  assert.equal(await button('Run with Codex').count(), 0)
  assert.deepEqual(await calls(), [])
  await page.keyboard.press('Escape')
  await agents.click()
  assert.ok(await manual.isChecked())
  assert.ok(await model.isDisabled())
  await manual.uncheck()
  assert.ok(await model.isEnabled())
  assert.equal(await model.inputValue(), 'codex/gpt-6-3-astra')
  assert.ok(await effort.isEnabled())
  assert.equal(await effort.inputValue(), 'high')
  await workflow.click()
  assert.ok(await button('Start').isDisabled())
  await agents.click()
  await button('Discard').click()
  assert.ok(await manual.isChecked())
})

test('Start cannot launch a supervisor changed from another tab', async t => {
  const { page, button, workflow, request, save, calls } = await configuredSupervisor(t)
  await save()
  await workflow.click()
  const editor = 'plugins/multi-agent'
  const { profiles: [supervisor] } = await (await request(editor + '/editor')).json()
  supervisor.values.effort = 'low'
  assert.ok((await request(editor + '/profiles/project', supervisor)).ok)
  await button('Start').click()
  await page.getByText(/supervisor changed/i).waitFor()
  assert.equal(await page.locator('.start-dialog[open]').count(), 0)
  assert.deepEqual(await calls(), [])
})

test('Runs follows a question answered from the original Codex chat', async t => {
  const { page, button, workflow, save, script, calls, chat } = await configuredSupervisor(t)
  const id = crypto.randomUUID()
  await script([{ id, reply: { action: 'pause', message: 'Approve?' } }])
  await save()
  await workflow.click()
  await button('Start').click()
  const panel = page.locator('.runs-page .progress-note')
  await panel.getByText('Approve?', { exact: true }).waitFor()
  const reply = await chat(id, (await calls())[0].prompt)
  await (await reply('pause', 'Approve the patch?'))()
  await panel.getByText('Approve the patch?', { exact: true }).waitFor()
  await (await reply('advance', 'Patch approved', { exit: 'ok' }))()
  await panel.getByText('Final step').waitFor()
  await panel.getByText('Patch approved', { exact: true }).waitFor()
  assert.equal((await calls()).length, 1)
})
