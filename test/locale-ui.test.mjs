import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { browserLab, browserOptions } from './browser.mjs';
import { workerFixture } from './daemon.mjs';
import { feature } from './conversation.mjs';

test('AG-242 · browser fallback, visible plural counts and custom stage IDs survive a language change', browserOptions, async t => {
  const lab = workerFixture(t);
  const title = 'Café · Cafe\u0301 · 東京 · مرحبًا · 📐';
  const file = join(lab.knowledge, 'workflow.yaml');
  const bytes = readFileSync(file, 'utf8').replace(/\bdesign(?=[:\n])/g, 'design_QA42').replace('role: design_QA42', 'role: design');
  writeFileSync(file, bytes);
  const first = feature(lab, title);
  const second = feature(lab, 'Inspection');
  const stored = [first, second].map(task => lab.invoke(['ticket', 'show', task.id]));
  const daemon = await lab.start(['--offline']);
  const { browser, snapshot } = await browserLab(t, 'AG-242');
  for (const locale of ['en-US', 'fr-CA', 'ar-EG']) {
    const page = await browser.newPage({ locale });
    page.setDefaultTimeout(5000);
    await page.goto(lab.invoke(['view']).url);
    await page.getByRole('heading', { name: 'Kanban' }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), 'en-US');
    assert.equal(await page.locator('header .count').innerText(), '2 tickets');
    await page.getByRole('heading', { name: /design_QA42/ }).waitFor();
    const search = page.getByRole('searchbox');
    await search.fill('東京');
    assert.equal(await page.locator('header .count').innerText(), '1 ticket');
    await page.getByText(title, { exact: true }).waitFor();
    await search.fill('unknown');
    assert.equal(await page.locator('header .count').innerText(), '0 tickets');
    await search.clear();
    if (locale === 'fr-CA') await snapshot(page, 'language-fallback');
    await page.close();
  }
  assert.deepEqual([first, second].map(task => lab.invoke(['ticket', 'show', task.id])), stored);
  assert.equal(readFileSync(file, 'utf8'), bytes);
  lab.invoke(['stop']);
  await daemon.closed;
});

test('MT-I18N-001 · an expanded test label stays readable and operable in a narrow header', browserOptions, async t => {
  const lab = workerFixture(t);
  const daemon = await lab.start(['--offline']);
  const { browser, snapshot } = await browserLab(t, 'AG-242');
  const page = await browser.newPage({ locale: 'de-DE', viewport: { width: 360, height: 800 } });
  page.setDefaultTimeout(5000);
  const pseudo = '[Create a substantially longer test task]';
  // Substitute a label only in this page's response. Never install a test locale in the product.
  await page.route('**/assets/*.js', async route => {
    const response = await route.fetch();
    const body = await response.text();
    await route.fulfill({ response, body: body.replaceAll('New task', pseudo) });
  });
  await page.goto(lab.invoke(['view']).url);
  const button = page.getByRole('button', { name: pseudo, exact: true });
  await button.waitFor();
  assert.ok(await button.evaluate(node => {
    const bounds = node.getBoundingClientRect();
    return bounds.right <= innerWidth && bounds.left >= 0 && node.scrollWidth <= node.clientWidth;
  }), 'Expanded control must fit the phone');
  assert.ok(await page.locator('.toolbar').evaluate(node => node.scrollWidth <= node.clientWidth),
    'Filter labels should remain visible');
  assert.ok(await page.locator('aside .worker').evaluate(node =>
    node.getBoundingClientRect().top < document.querySelector('.brand').getBoundingClientRect().bottom),
    'The worker stays beside the project selector');
  await snapshot(page, 'long-label');
  await button.click();
  await page.getByRole('dialog').getByLabel('Title', { exact: true }).fill('Δοκιμή');
  await page.getByRole('button', { name: 'Create task' }).click();
  await page.getByRole('button', { name: /Δοκιμή/ }).waitFor();
  assert.equal(lab.invoke(['ticket', 'list'])[0].title, 'Δοκιμή');
  lab.invoke(['stop']);
  await daemon.closed;
});
