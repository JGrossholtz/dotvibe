import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import test from 'node:test';
import { browserLab, browserOptions } from './browser.mjs';
import { isolated, transitionLab } from './transition.mjs';

const options = { skip: isolated.skip || browserOptions.skip };

async function open(t, lab) {
  const { browser, snapshot } = await browserLab(t, 'AG-224');
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  page.setDefaultTimeout(7500);
  await page.goto(lab.invoke(['view']).url);
  await page.getByRole('button', { name: /Check the paper/ }).click();
  const comment = page.getByLabel('Add a comment');
  await comment.fill('Keep this draft.');
  await page.getByRole('button', { name: 'Stage actions' }).click();
  const dialog = page.getByRole('dialog', { name: 'Stage actions' });
  const button = name => dialog.getByRole('button', { name, exact: true });
  const reason = dialog.getByLabel('Reason');
  return { page, dialog, button, reason, comment, snapshot };
}

test('DV-224 · inspect a failed check, visit Fix and queue the next check explicitly on a phone', options, async t => {
  const lab = await transitionLab(t);
  writeFileSync(lab.input, 'Letter');
  const failed = lab.check(1);
  const { page, dialog, button, reason, comment, snapshot } = await open(t, lab);
  await dialog.getByText('FAIL · Exit code 7').waitFor();
  await dialog.getByText(failed.run_id, { exact: true }).waitFor();
  await reason.fill('Check the units before retrying.');
  await snapshot(page, 'stage-test');
  await button('Apply result').click();
  await dialog.getByText('Fix', { exact: true }).first().waitFor();
  assert.equal(lab.read().stage, 'fix');
  assert.equal(lab.history().attempts[0].transition.reason, 'Check the units before retrying.');
  await page.setViewportSize({ width: 360, height: 800 });
  assert.ok(await button('Queue check').isDisabled());
  await dialog.getByText('Stage changed', { exact: true }).first().click();
  await dialog.getByText(failed.run_id, { exact: true }).first().waitFor();
  assert.ok((await dialog.innerText()).includes(failed.candidate));
  assert.ok((await dialog.innerText()).includes('local:owner'));
  await snapshot(page, 'stage-phone');
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  const resultLine = dialog.locator('dd').first();
  assert.equal(await resultLine.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el.lastChild);
    return range.getClientRects().length;
  }), 1, 'Keep the outcome word together on a narrow phone.');
  await reason.fill('Verify the selected paper size.');
  await button('Pause visit').click();
  await dialog.getByText('Blocked', { exact: true }).waitFor();
  assert.equal(await button('Queue check').count(), 0);
  assert.ok(await button('Resume visit').isDisabled());
  await reason.fill('Measurement complete.');
  await button('Resume visit').click();
  await dialog.getByText('Awaiting review', { exact: true }).waitFor();
  await reason.fill('Request a new run.');
  await button('Queue check').click();
  await dialog.getByText('Queued', { exact: true }).waitFor();
  assert.equal(await button('Apply result').count(), 0);
  assert.equal(lab.history().check.current, false);
  assert.equal(lab.history().attempts.length, 4);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await comment.inputValue(), 'Keep this draft.');
});

test('DV-FLOW-03 · review stale input instead of silently resubmitting a result', options, async t => {
  const lab = await transitionLab(t);
  lab.check();
  const { dialog, button } = await open(t, lab);
  await button('Apply result').waitFor();
  writeFileSync(lab.input, 'Letter');
  await button('Apply result').click();
  await dialog.getByRole('alert').getByText(/Refresh the ticket/).waitFor();
  assert.equal(await button('Apply result').count(), 0);
  await button('Refresh stage').click();
  await dialog.getByText(/Run the check again/).waitFor();
  assert.equal(await button('Apply result').count(), 0);
  assert.equal(lab.read().stage, 'test');
  assert.deepEqual(lab.history().attempts.map(m => m.transition.code), ['transitionChanged']);
});

test('AG-224 · inspect the exact workflow behind a denied agent approval', browserOptions, async t => {
  const lab = await transitionLab(t, 'spec');
  const before = lab.read();
  lab.propose('approved', undefined, [], 1);
  const { dialog, page, snapshot } = await open(t, lab);
  await dialog.getByText('Request blocked', { exact: true }).click();
  await dialog.getByText(/requires a human decision/).waitFor();
  await dialog.getByText('Supporting evidence', { exact: true }).waitFor();
  await dialog.getByText(before.workflow_snapshot, { exact: true }).scrollIntoViewIfNeeded();
  assert.ok((await dialog.innerText()).includes('Requested outcome · approved'));
  await snapshot(page, 'stage-denied');
  assert.deepEqual(lab.read(), before);
});
