import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { browserLab, browserOptions } from './browser.mjs';
import { connectMigration } from './migration.mjs';
import { runnerLab, until } from './runner.mjs';
import { isolated } from './transition.mjs';

async function open(t) {
  const lab = runnerLab(t, 'wait');
  await lab.start(['--offline']);
  const { browser, snapshot } = await browserLab(t, 'AG-205');
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(lab.invoke(['view']).url);
  const card = page.getByRole('button', { name: /Choose a paper size/ });
  await card.click();
  const comment = page.getByLabel('Add a comment');
  await comment.fill('My unsent draft');
  const dialog = page.getByRole('dialog', { name: /Switch to prototyping|Resume normal workflow/ });
  const button = name => page.getByRole('button', { name, exact: true });
  const click = async name => {
    await button(name).focus();
    await page.keyboard.press('Enter');
  };
  return { lab, page, errors, dialog, button, click, comment, snapshot };
}

test('AG-205 · decline during a run, pause separately and confirm each direction in the viewer',
  { skip: isolated.skip || browserOptions.skip }, async t => {
  const { lab, page, errors, dialog, button, click, comment, snapshot } = await open(t);
  const read = () => lab.invoke(['ticket', 'show', lab.id]);
  const start = read();
  const turn = lab.ask(lab.ask().revision);
  await until(lab, turn.run_id, item => item.events.some(e => e.type === 'turn_started'));
  await click('Switch to prototyping');
  await dialog.getByText('Automation running', { exact: true }).waitFor();
  const plan = await dialog.innerText();
  for (const item of ['standard-sdd@4', 'prototype@1', 'Spec', 'Trial', 'Independent review', 'Human approval',
    'Requirements', 'Workspace changes', 'Branch checks', 'Tests', turn.run_id, start.source.work_branch]) {
    assert.ok(plan.includes(item), item);
  }
  assert.match(plan, /This visit's session cannot resume after switching/);
  assert.equal(await button('Confirm switch').count(), 0);
  await snapshot(page, 'migration-running');
  await click('Cancel');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(lab.runs()[0].status, 'running');
  assert.deepEqual(read(), start);
  await click('Switch to prototyping');
  await click('Pause automation');
  await dialog.getByText('Workspace reserved', { exact: true }).waitFor();
  assert.equal(lab.runs()[0].status, 'cancelled');
  assert.deepEqual(read(), start);
  await click('Confirm switch');
  await button('Resume normal workflow').waitFor();
  assert.equal(await comment.inputValue(), 'My unsent draft');
  assert.equal(read().type, 'feature');
  assert.equal(read().stage, 'trial');
  await button('Record finding').waitFor();
  writeFileSync(join(lab.workspace.path, 'notes.txt'), 'Keep the footer.');
  await page.setViewportSize({ width: 360, height: 820 });
  await click('Resume normal workflow');
  await dialog.getByText('notes.txt', { exact: true }).waitFor();
  assert.ok((await dialog.innerText()).includes('standard-sdd@4'));
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  await snapshot(page, 'migration-restore');
  await click('Restore workflow');
  await button('Switch to prototyping').waitFor();
  assert.equal(await comment.inputValue(), 'My unsent draft');
  assert.equal(read().stage, 'spec');
  assert.notEqual(read().visit_id, start.visit_id);
  assert.equal(lab.runs().length, 1);
  assert.deepEqual(errors, []);
});

test('DV-205 · a new edit requires another review and declining a paused switch keeps the visit', browserOptions, async t => {
  const { lab, dialog, page, click, comment, button, errors } = await open(t);
  const control = () => lab.invoke(['ticket', 'takeover', lab.id]);
  const before = control();
  await click('Switch to prototyping');
  await click('Pause automation');
  await button('Confirm switch').waitFor();
  writeFileSync(join(lab.workspace.path, 'late.txt'), 'Extra change');
  await click('Confirm switch');
  await dialog.getByRole('alert').filter({ hasText: /workspace changed/i }).waitFor();
  assert.equal(await button('Confirm switch').count(), 0);
  assert.equal(control().phase, 'paused');
  const { promise, resolve } = Promise.withResolvers();
  await page.route('**/migration', resolve, { times: 1 });
  await click('Refresh preview');
  const stale = await promise;
  const offered = await button('Confirm switch').count();
  await stale.continue();
  assert.equal(offered, 0, 'An outdated revision must stay unavailable until the fresh preview arrives.');
  await dialog.getByText('late.txt', { exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(control().phase, 'paused');
  await click('Switch to prototyping');
  await click('Resume without switching');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(control().phase, 'automatic');
  assert.equal(control().visit_id, before.visit_id);
  assert.equal(await comment.inputValue(), 'My unsent draft');
  assert.deepEqual(errors, []);
});

test('DV-205 · the prototype view follows a diverted feature without relabeling it', browserOptions, async t => {
  const lab = runnerLab(t);
  const migration = await connectMigration(lab, await lab.start(['--offline']));
  await migration.control.request({ action: 'pause' }, await migration.control.check());
  await migration.submit(await migration.read());
  const { browser } = await browserLab(t, 'AG-205');
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  await page.goto(lab.invoke(['view']).url);
  const card = page.getByRole('button', { name: /Choose a paper size/ });
  await card.waitFor();
  await page.getByRole('button', { name: 'Prototypes', exact: true }).click();
  await page.locator('nav button[aria-pressed=true]').filter({ hasText: 'Prototypes' }).waitFor();
  assert.equal(await card.count(), 1);
  assert.match(await card.innerText(), /feature/i);
  await card.click();
  await page.getByRole('button', { name: 'Resume normal workflow' }).click();
  await page.getByRole('button', { name: 'Restore workflow' }).click();
  await page.getByRole('button', { name: 'Switch to prototyping' }).waitFor();
  await page.keyboard.press('Escape');
  await card.waitFor({ state: 'hidden' });
});
