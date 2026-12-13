import assert from 'node:assert/strict';
import test from 'node:test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { browserLab, browserOptions } from './browser.mjs';
import { discussionLab, linux } from './discussion.mjs';

test('DV-213 · see a handoff, keep a blocked reply and recognize recovery in the browser',
  { skip: linux.skip || browserOptions.skip }, async t => {
  const lab = await discussionLab(t, 'expired');
  const { browser, snapshot } = await browserLab(t, 'AG-213');
  writeFileSync(join(lab.workspace.path, 'scratch-paper.txt'), 'synthetic-only');
  lab.start(2);
  const initial = await lab.question();
  const checkpoint = initial.messages.at(-1).checkpoint;
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(5000);
  await page.goto(lab.invoke(['view']).url);
  await page.getByRole('button', { name: /Choose a paper size/ }).click();
  const log = page.getByRole('log');
  const section = log.locator('details');
  const heading = section.locator('summary');
  await heading.getByText('Handoff', { exact: true }).waitFor();
  assert.equal(await section.evaluate(el => el.open), false);
  await heading.click();
  const facts = await section.innerText();
  assert.ok(facts.includes(checkpoint.candidate_revision.slice(0, 10)));
  assert.match(facts, /Uncommitted changes/);
  assert.match(facts, /scratch-paper.txt/);
  assert.doesNotMatch(facts, /synthetic-only|fixture-private|private-test|native-error/);
  async function visibleInLog(element) {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const box = await log.boundingBox();
    const item = await element.boundingBox();
    assert.ok(item.y >= box.y - 1 && item.y + item.height <= box.y + box.height + 1,
      'The selected handoff fits in the visible timeline');
  }
  await visibleInLog(section);
  await snapshot(page, 'handoff');
  await heading.click();
  await page.getByLabel('Answer question').fill('Letter');
  await page.getByRole('button', { name: 'Send answer' }).click();
  const alert = page.getByRole('alert').filter({ hasText: /ticket recover/ });
  await alert.waitFor();
  assert.ok((await alert.innerText()).includes(lab.id));
  await log.getByText('Letter', { exact: true }).waitFor();
  assert.equal(lab.inputs().length, 1);
  await page.setViewportSize({ width: 390, height: 844 });
  await alert.scrollIntoViewIfNeeded();
  await snapshot(page, 'recover-phone');
  assert.ok(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth));
  lab.recover(1, lab.recover().revision);
  await log.getByText('Orientation?').waitFor();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole('button', { name: 'Show session log' }).click();
  const panel = page.getByRole('region', { name: 'Local sessions' });
  await panel.getByText('Recovered session').waitFor();
  assert.equal(await alert.count(), 0);
  assert.equal(await section.count(), 2);
  assert.equal(lab.inputs().length, 2);
  await visibleInLog(section.last().locator('summary'));
  await snapshot(page, 'recovered');
  await lab.disconnect();
});
