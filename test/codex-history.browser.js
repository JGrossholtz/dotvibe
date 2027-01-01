import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { serializeWorkflow } from '../src/workflow.js'
import { openApp } from './browser.js'
import { example, prepare, put } from './plugin-setup.js'

test('older Codex sessions remain reachable from completed steps without an assignment editor', async t => {
  const { a, page, cli, connect } = await openApp(t)
  await prepare(a)
  // Older workflow IDs are arbitrary identifiers, including object property names.
  const graph = example()
  graph.entry = graph.steps[0].id = graph.transitions[0].source = '__proto__'
  await writeFile(join(a, '.vibe/skills.md'), serializeWorkflow(graph))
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
  const link = panel.getByRole('link', { name: 'Open chat' })
  assert.equal(await link.getAttribute('href'), 'codex://threads/' + session)
  const copy = panel.getByRole('button', { name: 'Copy session command' })
  for (const width of [390, 490]) {
    await page.setViewportSize({ width, height: 844 })
    assert.ok(await panel.evaluate(node => node.scrollWidth <= node.clientWidth))
    const button = await copy.boundingBox()
    const chat = await link.boundingBox()
    assert.ok(button.x + button.width <= chat.x && Math.abs(button.y - chat.y) < 5)
  }
})

test('Previous steps opens the delegate chat while Current step opens the supervisor', async t => {
  const { a, page, cli, connect } = await openApp(t)
  await prepare(a)
  const { api, id } = await connect()
  for (const plugin of ['multi-agent', 'codex']) {
    assert.ok((await api('projects/' + id + '/plugins/' + plugin, put({ enabled: true }))).ok)
  }
  const graph = example()
  graph.instances.audit = { name: 'Audit', agent: 'project', plugin: 'multi-agent' }
  graph.steps[0].instance = 'audit'
  graph.steps.push({ id: 'release', title: 'Release', instance: 'primary', prompt: 'Ship.' })
  graph.transitions[0].target = 'release'
  graph.transitions.push({ id: 'done', source: 'release', target: 'end', condition: 'Released', prompt: 'Finish.' })
  await writeFile(join(a, '.vibe/skills.md'), serializeWorkflow(graph))
  const main = crypto.randomUUID()
  const audit = crypto.randomUUID()
  const run = JSON.parse(await cli(a, 'run', 'begin', '--provider', 'codex', '--session', main))
  await cli(a, 'run', 'bind', run.id, 'audit', 'codex', audit)
  await cli(a, 'run', 'advance', run.id, 'ok')
  await cli(a, 'run', 'pause', run.id, 'Ready?')
  await page.reload()
  await page.getByRole('tab', { name: 'Runs' }).click()
  for (const [selector, thread] of [['.progress-note', main], ['.run-history', audit]]) {
    const row = page.locator(selector)
    await row.getByText('codex resume ' + thread, { exact: true }).waitFor()
    const link = row.getByRole('link', { name: 'Open chat' })
    assert.equal(await link.getAttribute('href'), 'codex://threads/' + thread)
    await row.getByRole('button', { name: 'Copy session command' }).click()
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'codex resume ' + thread)
  }
})
