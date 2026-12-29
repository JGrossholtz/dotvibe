import test from 'node:test'
import assert from 'node:assert/strict'
import { openApp } from './browser.js'

test('the mobile empty state leaves the Add step button clear of the instructions', async t => {
  const { page, button } = await openApp(t)
  await page.setViewportSize({ width: 390, height: 844 })
  const help = await page.getByText('Add your first step', { exact: false }).boundingBox()
  const add = await button('Add step').boundingBox()
  assert.ok(add.y > help.y + help.height + 8)
  await button('Add step').click()
  const title = page.getByLabel('Title', { exact: true })
  await title.fill('Plan')
  assert.ok((await title.boundingBox()).y < 844)
})

test('fit the full path, zoom, and pan to a distant step without changing the draft', async t => {
  const { page, button } = await openApp(t)
  await page.setViewportSize({ width: 1080, height: 760 })
  for (let i = 1; i <= 5; i++) {
    await button('Add step').click()
    await page.getByLabel('Title', { exact: true }).fill('Card ' + i)
  }
  await button('Close panel').click()
  await button('Fit workflow').click()
  const first = button('Step 1: Card 1')
  const last = button('Step 5: Card 5')
  assert.ok((await first.boundingBox()).x >= 0)
  assert.ok((await last.boundingBox()).x + (await last.boundingBox()).width <= 1080)
  const size = (await last.boundingBox()).width
  await button('Zoom in').click()
  assert.ok((await last.boundingBox()).width > size)
  await button('Reset zoom').click()
  const previous = (await last.boundingBox()).x
  await page.mouse.move(800, 280)
  await page.mouse.down()
  await page.mouse.move(400, 280, { steps: 4 })
  await page.mouse.up()
  assert.ok((await last.boundingBox()).x < previous)
  await last.click()
  assert.equal(await page.getByLabel('Title', { exact: true }).inputValue(), 'Card 5')
})
