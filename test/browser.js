import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { workspace } from './setup.js'

export async function openApp(t, project = true) {
  const env = await workspace(t)
  await env.cli(env.root, 'install')
  if (project) await env.cli(env.a, 'init')
  const { url } = await env.connect()
  const browser = await chromium.launch()
  const errors = []
  t.after(async () => {
    await browser.close()
    assert.deepEqual(errors, [])
  })
  const page = await browser.newPage({ locale: 'de-DE', permissions: ['clipboard-read', 'clipboard-write'] })
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(4000)
  await page.goto(url.href)
  const button = name => page.getByRole('button', { name, exact: true })
  return { ...env, page, button }
}
