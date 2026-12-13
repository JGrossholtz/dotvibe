import test from 'node:test';
import assert from 'node:assert/strict';
import { browserLab, browserOptions } from './browser.mjs';
import { newTicket, printLab, toDesign, waitForStage } from './print-lab.mjs';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const visible = async element => element.evaluate(node => {
  const box = node.getBoundingClientRect();
  const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
  return !!top && node.contains(top) && box.x >= 0 && box.right <= innerWidth && box.y >= 0 && box.bottom <= innerHeight;
});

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

test('DV-285 · create a P0 from a filtered, pinned specification and open the right card with Enter', browserOptions, async t => {
  const { lab, tab, snapshot } = await tabs(t);
  const base = lab.git(lab.repo, 'rev-parse', 'main');
  const page = await tab(881, 675, '&spec=SPEC-PRINT-001&revision=' + base);
  await page.getByRole('searchbox').first().fill('MARGIN');
  await button(page, 'New task').first().click();
  const title = 'Change the margin to 11 mm after reviewing the printed page';
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.locator('select[name="priority"]').selectOption('P0');
  await button(page, 'Create task').click();
  await page.locator('dialog').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('main header h1').innerText(), 'Backlog');
  assert.equal(new URL(page.url()).hash, '');
  const card = page.locator('.rows .card').filter({ hasText: title });
  await card.waitFor();
  assert.equal(await card.locator('strong').innerText(), title);
  assert.equal(await card.locator('.priority').innerText(), 'P0');
  assert.equal(await card.locator('.stage').innerText(), 'Backlog');
  assert.ok(await visible(card));
  assert.ok(await card.evaluate(node => document.activeElement === node));
  assert.ok(await card.evaluate(node => ['solid', 'auto'].includes(getComputedStyle(node).outlineStyle)
    && parseFloat(getComputedStyle(node).outlineWidth) >= 2), 'a pointer-created ticket has a visible focus ring');
  await snapshot(page, 'new-task');
  await page.keyboard.press('Enter');
  await button(page, 'Start specification').waitFor();
  assert.equal(await page.locator('dialog h2').innerText(), title);
  assert.equal(lab.git(lab.repo, 'rev-parse', 'main'), base);
  assert.equal((await lab.board()).tickets.length, 2);
});
