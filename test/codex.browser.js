import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { openApp } from './browser.js'
import { fakeCodex } from './codex-setup.js'
import { example } from './plugin-setup.js'
import { serializeWorkflow } from '../src/workflow.js'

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

test('a delegated pause gives the user the supervisor chat as well as the worker chat', async t => {
  const { page, button, workflow, save, script, a } = await configuredSupervisor(t)
  await save()
  const graph = example()
  graph.instances.audit = { name: 'Audit', agent: 'project' }
  graph.steps[0].instance = 'audit'
  await writeFile(join(a, '.vibe/skills.md'), serializeWorkflow(graph))
  const id = crypto.randomUUID()
  const worker = crypto.randomUUID()
  await script([
    { id, reply: { action: 'delegate', message: 'Inspect the change.' } },
    { id: worker, reply: 'All checks passed.' },
    { id, reply: { action: 'pause', message: 'Can we ship?' } }
  ])
  await page.reload()
  await workflow.click()
  await button('Start').click()
  const panel = page.locator('.runs-page .progress-note')
  await panel.getByText('Can we ship?', { exact: true }).waitFor({ timeout: 10000 })
  const link = name => panel.getByRole('link', { name, exact: true })
  await link('Open chat').waitFor()
  assert.equal(await link('Open chat').getAttribute('href'), 'codex://threads/' + worker)
  assert.equal(await link('Open supervisor chat').getAttribute('href', { timeout: 1500 }), 'codex://threads/' + id)
})

test('Runs waits for the provider to release the conversation before offering chat and copy', async t => {
  const { page, button, workflow, save, script, root } = await configuredSupervisor(t)
  const id = crypto.randomUUID()
  await script([{ id, hold: true, reply: { action: 'pause', message: 'Choose a color.' } }])
  await save()
  await workflow.click()
  await button('Start').click()
  const panel = page.locator('.runs-page .progress-note')
  const link = panel.getByRole('link', { name: 'Open chat' })
  const copy = panel.getByRole('button', { name: 'Copy session command' })
  // The binding already exists but the provider still owns its writer lock.
  try {
    await page.locator('.run-session').getByText('codex · ' + id, { exact: true }).waitFor({ timeout: 8000 })
    await panel.locator('.step-info').waitFor()
    assert.equal(await link.count(), 0)
    assert.equal(await copy.count(), 0)
    assert.equal(await panel.getByText('codex resume ' + id).count(), 0)
    await panel.getByText(/chat will be available/i).waitFor()
  } finally {
    await writeFile(join(root, 'release'), '')
  }
  await panel.getByText('Choose a color.', { exact: true }).waitFor()
  await link.waitFor()
  assert.equal(await link.getAttribute('href'), 'codex://threads/' + id)
  assert.ok(await copy.isEnabled())
})

test('an open supervisor terminal receives the next visit and its confirmation removes the marker', async t => {
  const { page, button, workflow, save, a, cli, script, calls, chat } = await configuredSupervisor(t)
  await save()
  const graph = example()
  graph.steps.push({ id: 'confirm', title: 'Confirm', instance: 'primary', prompt: 'Ask for confirmation.' })
  graph.transitions[0].target = 'confirm'
  graph.transitions.push({ id: 'accepted', source: 'confirm', target: 'end', condition: 'Confirmed', prompt: 'Thank them.' })
  await writeFile(join(a, '.vibe/skills.md'), serializeWorkflow(graph))
  const id = crypto.randomUUID()
  await script([{ id, reply: { action: 'pause', message: 'Choose a color.' } }, { id, busy: true }])
  await page.reload()
  await workflow.click()
  await button('Start').click()
  const panel = page.locator('.runs-page .progress-note')
  await panel.getByText('Choose a color.', { exact: true }).waitFor()
  const reply = await chat(id, (await calls())[0].prompt, { model: 'gpt-6.3-astra', effort: 'high' })
  const [run] = JSON.parse(await cli(a, 'run', 'list'))
  await (await reply('advance', 'Green.', { exit: 'ok' }))()
  for (let i = 0; i < 80 && (await calls()).length < 3; i++) {
    await page.waitForTimeout(100)
  }
  const queue = (await calls())[2]
  assert.ok(queue, (await cli(a, 'run', 'list')))
  assert.deepEqual(queue.args.slice(0, -1), ['queue', '--remote', 'unix://', '--thread', id, '--message'])
  const message = queue.args.at(-1)
  assert.doesNotMatch(message, /Ask for confirmation/)
  const ticket = message.match(/dotvibe run instructions [0-9a-f-]{36} ([0-9a-f-]{36})/)[1]
  assert.notEqual(ticket, run.launch.chat.ticket)
  const prompt = await cli(a, 'run', 'instructions', run.id, ticket)
  assert.match(prompt, /Ask for confirmation/)
  assert.ok(prompt.includes('run signal ' + ticket + ' advance accepted'))
  await assert.rejects(cli(a, 'run', 'instructions', run.id, run.launch.chat.ticket))
  await (await reply('pause', 'Confirm green?', { key: ticket, pasted: message }))()
  await panel.getByText('Confirm green?', { exact: true }).waitFor()
  await assert.rejects(cli(a, 'run', 'instructions', run.id, ticket))
  await workflow.click()
  const marker = page.locator('.step-icons[data-step="confirm"]').getByText('#1')
  await marker.waitFor()
  await (await reply('advance', 'Confirmed green.', { exit: 'accepted', key: ticket }))()
  await marker.waitFor({ state: 'detached', timeout: 8000 })
  const finished = JSON.parse(await cli(a, 'run', 'show', run.id))
  assert.equal(finished.status, 'completed')
  assert.deepEqual(finished.history.map(h => h.transitionId), ['ok', 'accepted'])
  assert.equal((await calls()).length, 3)
})
