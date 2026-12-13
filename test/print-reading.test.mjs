import test from 'node:test';
import assert from 'node:assert/strict';
import { browserLab, browserOptions } from './browser.mjs';
import { newTicket, printLab, toDesign, waitForStage } from './print-lab.mjs';

const button = (page, name) => page.getByRole('button', { name, exact: true });

async function tabs(t) {
  const lab = await printLab(t);
  const { browser, snapshot } = await browserLab(t, 'IT-PRINT-285');
  const errors = [];
  t.after(() => assert.deepEqual(errors, []));
  async function tab(width = 881, height = 904, fragment = '') {
    const page = await browser.newPage({ viewport: { width, height } });
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(7500);
    await page.goto(lab.link() + fragment);
    if (!fragment) await button(page, 'Specs').waitFor();
    return page;
  }
  return { lab, snapshot, tab };
}

test('DV-285 · follow local main without changing a pinned revision or leaving Markdown', browserOptions, async t => {
  const { lab, tab, snapshot } = await tabs(t);
  const base = lab.git(lab.repo, 'rev-parse', 'main');
  const current = await tab();
  await button(current, 'Specs').click();
  const root = current.locator('.spec-reader');
  await button(root, 'Markdown').click();
  const source = root.locator('.spec-source');
  await source.filter({ hasText: 'Leave at least 20 mm' }).waitFor();
  const initial = await source.textContent();
  const pinned = await tab(1024, 800, '&spec=SPEC-PRINT-001&revision=' + base);
  await button(pinned, 'Markdown').click();
  const historical = pinned.locator('.spec-source');
  assert.equal(await historical.textContent(), initial);
  await toDesign(lab, 'standard', 'A4, 13 mm');
  await lab.send('approveDesign');
  const ready = await waitForStage(lab, 'merge');
  assert.equal(await source.textContent(), initial);
  await lab.send('merge');
  await source.filter({ hasText: 'Leave at least 13 mm' }).waitFor();
  assert.match(await source.textContent(), /Start new pages on A4/);
  assert.equal(await button(root, 'Markdown').getAttribute('aria-pressed'), 'true');
  await snapshot(current, 'working');
  assert.equal(await historical.textContent(), initial);
  assert.ok(pinned.url().endsWith('revision=' + base));
  await button(root, 'History').click();
  await root.getByRole('link', { name: 'Open revision 2' }).waitFor();
  await root.getByText(/Leave at least 13 mm/).first().waitFor();
  const second = await root.getByRole('link', { name: 'Open revision 2' }).getAttribute('href');
  assert.ok(second.includes(ready.run.spec));
  await button(root, 'Related').click();
  await root.getByText(lab.id, { exact: true }).waitFor();
  const extra = await newTicket(lab, 'New A5 size');
  await extra.send('start');
  await root.getByText(extra.id, { exact: true }).waitFor();
  assert.equal(await historical.textContent(), initial);
  assert.equal(lab.git(lab.repo, 'rev-parse', 'main'), ready.run.head);
  assert.equal(lab.git(lab.root + '/delivery.git', 'for-each-ref', 'refs/heads/main'), '');
});
