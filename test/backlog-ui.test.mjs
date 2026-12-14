import assert from 'node:assert/strict';
import test from 'node:test';
import { first, second, releaseLab } from './backlog.mjs';
import { browserLab, browserOptions } from './browser.mjs';

const button = (root, name) => root.getByRole('button', { name, exact: true });
const group = (page, id) => page.locator('[data-version="' + id + '"]');
const row = (page, id) => page.locator('[data-plan-ticket="' + id + '"]');
const fits = node => node.scrollWidth <= node.clientWidth + 1;
async function launch(t, seed = true) {
  const lab = releaseLab(t);
  if (seed) lab.seed();
  const daemon = await lab.start(['--offline']);
  const { browser, snapshot } = await browserLab(t, 'AG-231');
  const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
  page.setDefaultTimeout(5000);
  await page.goto(lab.invoke(['view']).url);
  const close = async () => {
    lab.invoke(['stop']);
    await daemon.closed;
  };
  return { lab, page, browser, snapshot, close };
}

test('AG-231 · create and rank two versions with keys, defer one child and inspect its Git history', browserOptions, async t => {
  const { page, lab, snapshot, close } = await launch(t, false);
  await button(page, 'Project details').click();
  await button(page, 'Versions').click();
  const dialog = page.getByRole('dialog');
  for (const [id, name] of [[first, '2.1'], [second, '2.2']]) {
    await button(page, 'New version').click();
    await dialog.getByLabel('Version ID').fill(id);
    await dialog.getByLabel('Display name').fill(name);
    await dialog.getByLabel('Description').fill('Export reports with reliable paper settings');
    await dialog.getByLabel('Suggested branch').fill('release/' + name);
    await button(dialog, 'Create version').click();
    await dialog.waitFor({ state: 'hidden' });
    await group(page, id).getByText(name, { exact: true }).waitFor();
  }
  await button(group(page, second), 'Move version up').press('Enter');
  await page.locator('[data-version]').first().getByText('2.2', { exact: true }).waitFor();
  assert.match(await page.locator('.versions button').nth(1).innerText(), /VER-B/);
  await button(page, 'New task').click();
  const targets = dialog.getByLabel('Target version');
  await targets.locator('option[value="' + second + '"]').waitFor({ state: 'attached' });
  assert.deepEqual(await targets.locator('option').allTextContents(),
    ['Unscheduled', '2.2 · ' + second, '2.1 · ' + first, 'New version']);
  await page.keyboard.press('Escape');
  await button(row(page, lab.late), 'Move to version').click();
  await dialog.getByLabel('Target version').selectOption(second);
  await dialog.getByText('main', { exact: true }).waitFor();
  await dialog.getByLabel('Reason').fill('Test paper settings before printing');
  await button(dialog, 'Save move').press('Enter');
  await row(group(page, second), lab.late).waitFor();
  assert.match(await row(page, lab.parent).innerText(), /Split across versions/);
  assert.match(await row(page, lab.late).innerText(), /Later prerequisite/);
  await snapshot(page, 'version-split');
  await page.reload();
  await button(page, 'Backlog').click();
  await row(group(page, second), lab.late).waitFor();
  await row(page, lab.late).getByText('Print report').click();
  await dialog.getByText('Test paper settings before printing').waitFor();
  assert.match(await dialog.innerText(), /local:owner/);
  assert.match(await dialog.innerText(), /VER-A.*VER-B/);
  await page.keyboard.press('Escape');
  const task = lab.invoke(['ticket', 'show', lab.late]);
  assert.equal(task.source.target_branch, 'main');
  assert.equal(task.target_history.length, 1);
  assert.equal(task.stage, 'backlog');
  await close();
});

test('DV-231 · drag a task and a version, clear filters and reopen the planner on a phone', browserOptions, async t => {
  const { page, lab, snapshot, close } = await launch(t);
  await button(page, 'Backlog').click();
  const early = row(page, lab.early);
  const late = row(page, lab.late);
  await late.locator('.drag-ticket').dragTo(early, { targetPosition: { x: 45, y: 6 } });
  await page.locator('[data-plan-ticket]').nth(1).getByText('Print report').waitFor();
  await group(page, first).locator('.drag-group').dragTo(group(page, second).locator('.release-title'));
  await page.locator('[data-version]').first().getByText('2.2', { exact: true }).waitFor();
  await page.getByRole('searchbox').fill('Print report');
  assert.ok(await button(late, 'Move to version').isDisabled());
  await button(page, 'Clear filters').click();
  await page.setViewportSize({ width: 360, height: 800 });
  assert.ok(await page.locator('nav').evaluate(fits), 'Planning and prototypes must both fit');
  assert.ok(await page.locator('.release-plan').evaluate(fits));
  assert.ok(await early.evaluate(fits));
  await snapshot(page, 'version-phone');
  await button(early, 'Move to version').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Target version').selectOption('');
  assert.ok(await button(dialog, 'Save move').isDisabled());
  await dialog.getByLabel('Reason').fill('Wait for a new printer');
  await snapshot(page, 'defer-phone');
  await button(dialog, 'Save move').click();
  await row(group(page, ''), lab.early).waitFor();
  assert.equal(lab.invoke(['ticket', 'show', lab.early]).source.pull_request, 17);
  await close();
});

test('DV-231 · reconcile a stale edit from another viewer without changing ticket scope', browserOptions, async t => {
  const { page, lab, browser, close } = await launch(t);
  const peer = await browser.newPage();
  peer.setDefaultTimeout(5000);
  await peer.goto(lab.invoke(['view']).url);
  for (const view of [page, peer]) await button(view, 'Backlog').click();
  await button(row(page, lab.early), 'Move to version').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Reason').fill('Review again');
  await button(group(peer, second), 'Move version up').press('Enter');
  await button(dialog, 'Review latest order').waitFor();
  assert.ok(await button(dialog, 'Save move').isDisabled());
  await button(dialog, 'Review latest order').click();
  await page.locator('[data-version]').first().getByText('2.2', { exact: true }).waitFor();
  assert.equal(lab.invoke(['ticket', 'show', lab.early]).target_version, first);
  await close();
});
