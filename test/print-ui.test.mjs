import test from 'node:test';
import assert from 'node:assert/strict';
import { browserLab, browserOptions } from './browser.mjs';
import { printLab } from './print-lab.mjs';

test('DV-280 · two tabs see chat, an editable design and both real commits without refreshing', browserOptions, async t => {
  const lab = await printLab(t);
  const { browser, snapshot } = await browserLab(t, 'IT-PRINT-280');
  const desktop = await browser.newPage({ viewport: { width: 1370, height: 860 } });
  const small = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  const button = (page, name) => page.getByRole('button', { name, exact: true });
  for (const page of [desktop, small]) {
    page.setDefaultTimeout(7500);
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(lab.link());
    await page.getByText('Choose a paper size and margins', { exact: true }).first().click();
    await button(page, 'Start specification').waitFor();
  }
  await button(desktop, 'Start specification').click();
  const turns = desktop.getByLabel('Maximum turns');
  assert.equal(await turns.inputValue(), '10');
  await button(desktop, 'Start discussion').click();
  const input = desktop.getByLabel('Message to analyst', { exact: true });
  await input.fill('A5');
  await button(desktop, 'Send to analyst').click();
  await small.getByText(/proposed default is A5 with at least 20 mm/).waitFor();
  await input.fill('Finalement, marge de 10 mm');
  assert.equal(await button(desktop, 'Approve & commit Spec').isDisabled(), true);
  await input.press('Enter');
  await small.getByText(/proposed default is A5 with at least 10 mm/).waitFor();
  await desktop.getByText(/Leave at least 10 mm on all sides/).first().waitFor();
  const visible = async name => {
    const box = await button(desktop, name).boundingBox();
    assert.ok(box && box.y + box.height <= desktop.viewportSize().height - 20, name + ' stays visible');
  };
  await visible('Approve & commit Spec');
  await button(desktop, 'Show full diff').click();
  await button(desktop, 'Changed lines only').click();
  await snapshot(desktop, 'spec');
  await snapshot(small, 'mobile');
  for (const page of [desktop, small]) {
    assert.equal(await page.locator('dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
  }
  await button(desktop, 'Approve & commit Spec').click();
  await button(small, 'Approve & commit Design').waitFor();
  await button(desktop, 'IF-PAGE').click();
  await desktop.getByLabel('Edit description').fill('Validate first. Use one margin for all sides.');
  assert.equal(await button(desktop, 'Approve & commit Design').isDisabled(), true);
  await button(desktop, 'Update design').click();
  await small.getByText(/Validate first. Use one margin for all sides/).first().waitFor();
  await visible('Approve & commit Design');
  await snapshot(desktop, 'design');
  await button(desktop, 'Approve & commit Design').click();
  await small.getByRole('button', { name: /History/ }).first().click();
  await small.getByText(/docs\(print\): align validation/).first().waitFor();
  const state = await lab.view();
  assert.equal(lab.git(lab.repo, 'rev-parse', state.run.design + '^'), state.run.spec);
  assert.deepEqual(errors, []);
});
