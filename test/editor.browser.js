import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { openApp } from './browser.js'
import { parseWorkflow } from '../src/workflow.js'
import { linearPath } from '../src/linear.js'

test('edit and save two steps with their own named transitions and conditions', async t => {
  const { page, button, a } = await openApp(t)
  const title = page.getByLabel('Title', { exact: true })
  const prompt = page.getByLabel('Text', { exact: true })
  const condition = page.getByLabel('Exit condition', { exact: true })
  const file = join(a, '.vibe', 'skills.md')
  for (const [name, exit, action] of [
    ['Find', 'Command found', 'Pass on the command'],
    ['Explain', 'Explanation ready', 'Wrap up']
  ]) {
    await button('Add step').click()
    await title.fill(name)
    await prompt.fill('Step content for ' + name)
    await condition.fill(exit)
    await button('Edit transition').click()
    await title.fill(action)
    await prompt.fill('Transition content for ' + name)
  }
  await button('Step 1: Find').click()
  assert.equal(await condition.inputValue(), 'Command found')
  await page.getByRole('tab', { name: 'Home' }).click()
  await page.getByRole('tab', { name: 'Alpha' }).click()
  assert.equal(await prompt.inputValue(), 'Step content for Find')
  await button('Transition: Pass on the command').click()
  assert.equal(await prompt.inputValue(), 'Transition content for Find')
  await button('Save workflow').click()
  await page.getByText('Workflow saved', { exact: true }).waitFor()
  const original = await readFile(file, 'utf8')
  await page.reload()
  await button('Step 2: Explain').click()
  assert.equal(await prompt.inputValue(), 'Step content for Explain')
  await condition.fill('')
  await button('Save workflow').click()
  await page.getByText('Exit condition is required.').waitFor()
  assert.equal(await readFile(file, 'utf8'), original)
  await condition.fill('Explanation ready')
  await button('Move up').click()
  await button('Step 1: Explain').waitFor()
  await button('Save workflow').click()
  await page.getByText('Workflow saved', { exact: true }).waitFor()
  const [first, second] = linearPath(parseWorkflow(await readFile(file, 'utf8')))
  assert.equal(first.step.title, 'Explain')
  assert.equal(first.transition.title, 'Wrap up')
  assert.equal(first.transition.target, second.step.id)
  assert.deepEqual(second.step, linearPath(parseWorkflow(original))[0].step)
  assert.equal(second.transition.title, 'Pass on the command')
  assert.equal(second.transition.target, 'end')
  await button('Move down').click()
  page.once('dialog', dialog => dialog.accept())
  await button('Delete').click()
  assert.equal(await button('Step 2: Explain').count(), 0)
  await button('Step 1: Find').waitFor()
})

test('the editor leaves unknown on-disk workflows alone', async t => {
  const { page, a, button } = await openApp(t)
  await writeFile(join(a, '.vibe/skills.md'), 'do not overwrite')
  await page.reload()
  await page.getByText(/Unrecognized .vibe\/skills.md/).waitFor()
  assert.equal(await button('Add step').count(), 0)
  assert.equal(await button('Save workflow').isDisabled(), true)
})
