import assert from 'node:assert/strict';
import test from 'node:test';
import { browserLab, browserOptions } from './browser.mjs';
import { printLab, toDesign, waitForStage } from './print-lab.mjs';

test('DV-309 · decisions retain a distinct chat entry and open the exact approved Git patch', browserOptions, async t => {
  const lab = await printLab(t);
  const design = await toDesign(lab);
  await lab.send('approveDesign');
  const final = await waitForStage(lab, 'human_validation', 20000, true);
  await lab.restart();
  const { browser } = await browserLab(t, 'IT-CHAT-DECISIONS');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(7500);
  await page.goto(lab.link());
  await page.locator('[data-ticket-id="' + lab.id + '"]').first().click();
  const approved = page.getByRole('log').locator('.print-decision');
  for (const [i, hash] of [design.run.spec, final.run.design].entries()) {
    const message = approved.nth(i);
    await message.getByText('Decision approved', { exact: true }).waitFor();
    assert.notEqual(await message.evaluate(node => getComputedStyle(node).backgroundColor),
      await page.getByRole('log').locator('.by-owner:not(.print-decision)').first().evaluate(node => getComputedStyle(node).backgroundColor));
    await message.getByRole('button', { name: 'View approved commit', exact: true }).click();
    const modal = page.getByRole('dialog', { name: 'View approved commit', exact: true });
    await modal.getByText(hash, { exact: true }).waitFor();
    const patch = await modal.locator('.candidate-diff').textContent();
    assert.equal(patch.trimEnd(), lab.git(lab.repo, 'show', '--no-ext-diff', '--no-textconv', '--format=fuller', hash, '--'));
    await page.keyboard.press('Escape');
  }
  assert.equal(await approved.count(), 2);
});
