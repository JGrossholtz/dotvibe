import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { emptyGraph } from '../src/graph.js'
import { parseWorkflow, serializeWorkflow } from '../src/workflow.js'
import { openApp } from './browser.js'

async function editDraft(t) {
  const { a, page, button } = await openApp(t)
  const file = join(a, '.vibe', 'skills.md')
  const original = serializeWorkflow({
    ...emptyGraph(), entry: 'check',
    steps: [{ id: 'check', title: 'Review', prompt: 'Check the work.', instance: 'primary' }],
    transitions: [{ id: 'done', source: 'check', target: 'end', title: 'Finish', condition: 'Approved', prompt: 'Report.' }]
  })
  await writeFile(file, original)
  await page.reload()
  await button('Step 1: Review').click()
  const text = page.getByLabel('Text', { exact: true })
  await text.fill('Check the test results.')
  return { page, text, file, original, save: button('Save workflow') }
}

test('a lost workflow request is retried once after checking the saved version', async t => {
  const { page, file, save } = await editDraft(t)
  const requests = []
  await page.route('**/workflow', route => {
    requests.push(route.request().method())
    return requests.length === 1 ? route.abort('connectionreset') : route.continue()
  })
  await save.click()
  await page.getByRole('status').waitFor()
  assert.deepEqual(requests, ['PUT', 'GET', 'PUT'])
  assert.equal(await save.isDisabled(), true)
  assert.equal(parseWorkflow(await readFile(file, 'utf8')).steps[0].prompt, 'Check the test results.')
})

test('a lost acknowledgement is confirmed without rewriting the workflow', async t => {
  const { page, text, save, file } = await editDraft(t)
  let writes = 0
  await page.route('**/workflow', async route => {
    if (route.request().method() === 'PUT' && ++writes === 1) {
      await route.fetch()
      return route.abort('connectionreset')
    }
    return route.continue()
  })
  await save.click()
  await page.getByRole('status').waitFor()
  assert.equal(await save.isDisabled(), true)
  assert.equal(writes, 1)
  await text.fill('Report failed checks.')
  await save.click()
  await page.getByText('Saved', { exact: true }).waitFor()
  assert.equal(parseWorkflow(await readFile(file, 'utf8')).steps[0].prompt, 'Report failed checks.')
})

test('an outage leaves the draft editable and a later save protects other changes', async t => {
  const { page, file, original, text, save } = await editDraft(t)
  await page.route('**/workflow', route => route.abort('connectionrefused'))
  await save.click()
  const status = page.getByRole('status')
  await status.waitFor()
  assert.match(await status.textContent(), /keep this tab open/i)
  assert.equal(await text.inputValue(), 'Check the test results.')
  assert.equal(await save.isEnabled(), true)
  assert.equal(await readFile(file, 'utf8'), original)
  await page.unroute('**/workflow')
  const external = original.replace('Check the work.', 'A different edit.')
  await writeFile(file, external)
  await save.click()
  await page.getByText(/changed on disk/).waitFor()
  assert.equal(await readFile(file, 'utf8'), external)
  assert.equal(await text.inputValue(), 'Check the test results.')
})

test('edits made during an outage build on a save whose response was lost', async t => {
  const { page, text, file, save } = await editDraft(t)
  await page.route('**/workflow', async route => {
    if (route.request().method() === 'PUT') await route.fetch()
    return route.abort('connectionreset')
  })
  await save.click()
  await page.getByRole('status').waitFor()
  await text.fill('More checks.')
  await page.unroute('**/workflow')
  await save.click()
  await page.getByText('Saved', { exact: true }).waitFor()
  assert.equal(parseWorkflow(await readFile(file, 'utf8')).steps[0].prompt, 'More checks.')
})

test('saving an identical edit from another tab accepts the stored revision without rewriting it', async t => {
  const { page, text, file, original, save } = await editDraft(t)
  const stored = original.replace('Check the work.', await text.inputValue())
  await writeFile(file, stored)
  let writes = 0
  page.on('request', request => {
    if (request.method() === 'PUT') writes++
  })
  await save.click()
  await page.getByRole('status').waitFor()
  assert.equal(await page.getByRole('status').textContent(), 'Workflow saved')
  assert.equal(await save.isDisabled(), true)
  assert.equal(writes, 1)
  await text.fill('Next change.')
  await save.click()
  await page.getByText('Saved', { exact: true }).waitFor()
  assert.equal(parseWorkflow(await readFile(file, 'utf8')).steps[0].prompt, 'Next change.')
})

test('a different saved edit keeps both versions and warns against losing the draft', async t => {
  const { page, text, file, original, save } = await editDraft(t)
  const stored = original.replace('Check the work.', 'A different edit.')
  await writeFile(file, stored)
  await save.click()
  const status = page.getByRole('status')
  await status.waitFor()
  assert.match(await status.textContent(), /changed on disk.*still in this tab/)
  assert.equal(await readFile(file, 'utf8'), stored)
  assert.equal(await text.inputValue(), 'Check the test results.')
  assert.equal(await save.isEnabled(), true)
})
