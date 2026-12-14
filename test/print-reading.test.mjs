import test from 'node:test';
import assert from 'node:assert/strict';
import { browserLab, browserOptions } from './browser.mjs';
import { newTicket, printLab, toDesign, acceptForMerge } from './print-lab.mjs';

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
  const ready = await acceptForMerge(lab);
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

for (const width of [881, 360]) {
  test('DV-285 · inspect both proposals and both committed changes at ' + width + ' px', browserOptions, async t => {
    const { lab, snapshot, tab } = await tabs(t);
    const page = await tab(width, width === 881 ? 904 : 740);
    const open = name => button(page, name).click();
    await page.getByText('Choose a paper size and margins', { exact: true }).click();
    await open('Start specification');
    await open('Start discussion');
    await page.getByLabel('Message to analyst', { exact: true }).fill('A5, 10 mm');
    await open('Send to analyst');
    await button(page, 'Review diff').waitFor();
    const base = lab.git(lab.repo, 'rev-parse', 'main');
    async function inspect(name, title, source) {
      const previous = await lab.view();
      const commit = name !== 'Review diff';
      if (commit) await open('History');
      const trigger = button(page, name);
      assert.equal(await trigger.count(), 1, name);
      await trigger.click();
      const reader = page.getByRole('dialog', { name: title, exact: true });
      const patch = reader.locator('.candidate-diff');
      await patch.waitFor();
      assert.equal(await patch.textContent(), source);
      assert.ok(await visible(patch));
      assert.ok(await reader.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await snapshot(page, title.replaceAll(' ', '-') + '-' + width);
      await page.keyboard.press('Escape');
      await reader.waitFor({ state: 'hidden' });
      assert.ok(await trigger.evaluate(node => document.activeElement === node), 'Escape returns focus to ' + name);
      if (commit) await page.keyboard.press('Escape');
      assert.equal(await page.locator('dialog[open]').count(), 1);
      assert.equal((await lab.view()).revision, previous.revision);
      assert.equal(lab.git(lab.repo, 'rev-parse', 'main'), base);
    }
    await inspect('Review diff', 'Proposed specification', (await lab.view()).changes[0].patch);
    await open('Review diff');
    await open('Approve & commit Spec');
    await page.getByText('Proposed design', { exact: true }).waitFor();
    const current = await lab.view();
    const show = hash => lab.git(lab.repo, 'show', '--no-ext-diff', '--no-textconv', '--format=fuller', hash, '--') + '\n';
    await inspect('Review diff', 'Proposed design', current.changes[0].patch);
    await inspect('Inspect Spec commit', 'Spec commit', show(current.run.spec));
    await open('Review diff');
    await open('Approve & commit Design');
    await button(page, 'Review feature').waitFor({ timeout: 20000 });
    await open('Review feature');
    await open('Accept feature');
    await button(page, 'Review local merge').waitFor();
    const final = await lab.view();
    await inspect('Inspect Spec commit', 'Spec commit', show(final.run.spec));
    await inspect('Inspect Design commit', 'Design commit', show(final.run.design));
    assert.equal((await lab.view()).stage, 'merge');
    assert.equal(lab.git(lab.root + '/delivery.git', 'for-each-ref', 'refs/heads/main'), '');
  });
}

test('DV-285 · keep the diff stable when another tab revises the proposal', browserOptions, async t => {
  const { lab, tab } = await tabs(t);
  const base = lab.git(lab.repo, 'rev-parse', 'main');
  await lab.send('start');
  await lab.send('discuss');
  const first = await lab.send('message', { text: 'A4, 10 mm' });
  const page = await tab();
  const writer = await tab();
  for (const p of [page, writer]) await p.getByText('Choose a paper size and margins', { exact: true }).click();
  const inspect = button(page, 'Review diff');
  await inspect.click();
  const dialog = page.getByRole('dialog', { name: 'Proposed specification', exact: true });
  const diff = dialog.locator('.candidate-diff');
  assert.equal(await diff.textContent(), first.changes[0].patch);
  await lab.send('note', { text: 'Consider 25 mm in a different ticket' });
  await page.getByText('Consider 25 mm in a different ticket').waitFor();
  assert.equal(await dialog.getByRole('alert').count(), 0, 'a private note leaves the displayed diff current');
  assert.equal(await diff.textContent(), first.changes[0].patch);
  await writer.getByText('Consider 25 mm in a different ticket').waitFor();
  await writer.getByLabel('Message to analyst', { exact: true }).fill('Actually A5, 14 mm');
  await button(writer, 'Send to analyst').click();
  await dialog.getByRole('alert').filter({ hasText: 'This draft changed' }).waitFor();
  assert.equal(await diff.textContent(), first.changes[0].patch);
  const revised = await lab.view();
  assert.notEqual(revised.revision, first.revision);
  assert.match(revised.changes[0].patch, /Leave at least 14 mm/);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.ok(await inspect.evaluate(node => document.activeElement === node), 'Escape returns focus to the diff button');
  await page.keyboard.press('Enter');
  assert.equal(await diff.textContent(), revised.changes[0].patch);
  assert.equal((await lab.view()).run.head, base);
  assert.equal((await lab.view()).stage, 'spec');
  assert.equal(lab.git(lab.repo, 'rev-parse', 'main'), base);
});
