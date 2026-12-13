import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { browserLab, browserOptions } from './browser.mjs';
import { selectionLab } from './selection.mjs';

async function open(t, lab, width = 1220) {
  const { browser, snapshot } = await browserLab(t, 'AG-203');
  const page = await browser.newPage({ viewport: { width, height: width < 500 ? 810 : 960 } });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on('pageerror', e => errors.push(e.name));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(lab.invoke(['view']).url);
  const button = name => page.getByRole('button', { name, exact: true });
  const enter = () => page.getByRole('button', { name: /Try print layouts/ }).click();
  await enter();
  const capture = async name => {
    const top = page.getByRole('dialog').last();
    assert.ok(await top.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await snapshot(page, name);
  };
  return { page, button, enter, capture };
}

test('record and correct a finding from a narrow ticket without turning ordinary comments into observations', browserOptions, async t => {
  const lab = await selectionLab(t);
  const { page, button, capture } = await open(t, lab, 360);
  const input = page.getByLabel('Add a comment');
  const log = page.getByRole('log', { name: 'Discussion' });
  await input.fill('There is a second page at 110%.');
  assert.equal(await button('Record finding').count(), 1);
  await button('Record finding').press('Enter');
  await log.getByText('Clean worktree', { exact: false }).waitFor();
  assert.ok((await log.innerText()).includes(lab.head.slice(0, 10)));
  await log.getByRole('button', { name: 'Correct' }).click();
  assert.equal(await button('Record finding').count(), 0);
  writeFileSync(join(lab.trial.path, 'sample.txt'), 'local only');
  await input.fill('There is a second page at 120%.');
  await button('Save correction').click();
  await log.getByText('There is a second page at 120%.').waitFor();
  await input.fill('Print on the other device next.');
  await button('Post comment').click();
  await log.getByText('Print on the other device next.').waitFor();
  await input.fill('The wide layout clips the caption.');
  await button('Record finding').click();
  await log.getByText('Uncommitted changes', { exact: false }).waitFor();
  const { observations } = lab.cli('findings');
  assert.deepEqual(observations.map(o => o.finding.workspace_state), ['clean', 'dirty']);
  assert.ok(observations.every(o => o.author === 'local:owner'));
  const record = await button('Record finding').boundingBox();
  const comment = await button('Post comment').boundingBox();
  assert.ok(Math.abs(record.y - comment.y) < 2);
  await capture('finding-phone');
});
