import assert from 'node:assert/strict';
import test from 'node:test';
import { first, second, releaseLab } from './backlog.mjs';
import { browserLab, browserOptions } from './browser.mjs';

const button = (root, name) => root.getByRole('button', { name, exact: true });
const row = (page, id) => page.locator('[data-plan-ticket="' + id + '"]');
const fits = node => node.scrollWidth <= node.clientWidth + 1;

async function launch(t) {
  const lab = releaseLab(t);
  lab.seed();
  lab.edit(lab.late, { assignees: ['local:julien'] });
  const daemon = await lab.start(['--offline']);
  const { browser, snapshot } = await browserLab(t, 'AG-232');
  const view = async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
    page.setDefaultTimeout(6000);
    await page.goto(lab.invoke(['view']).url);
    await button(page, 'Backlog').click();
    await row(page, lab.late).waitFor();
    return page;
  };
  return { lab, snapshot, view, close: async () => { lab.invoke(['stop']); await daemon.closed; } };
}

test('AG-232 · restore a blocked urgent ticket from a personal filter and reconcile the other view', browserOptions, async t => {
  const { lab, snapshot, view, close } = await launch(t);
  const page = await view(), peer = await view();
  const urgent = page.locator('[data-immediate]');
  const late = row(page, lab.late);
  const order = page.locator('[data-plan-ticket] strong');
  const dialog = page.getByRole('dialog');
  await button(late, 'Move ticket up').press('Enter');
  await order.nth(1).getByText('Print report').waitFor();
  await row(peer, lab.late).waitFor();
  await peer.locator('[data-plan-ticket]').nth(1).getByText('Print report').waitFor();
  await button(row(peer, lab.early), 'Move to version').click();
  const baseline = lab.invoke(['ticket', 'show', lab.late]);
  await button(late, 'Make immediate').click();
  await row(urgent, lab.late).waitFor();
  assert.equal(await late.count(), 1);
  assert.match(await late.innerText(), /VER-A/);
  assert.ok((await late.innerText()).includes(lab.early.slice(0, 11)));
  await button(peer.getByRole('dialog'), 'Review latest order').waitFor();
  assert.ok(await button(peer.getByRole('dialog'), 'Save move').isDisabled());
  await page.getByLabel('Filter by assignee', { exact: true }).selectOption('me');
  await dialog.getByLabel('Local identity').fill('local:julien');
  await button(dialog, 'Save identity').click();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await order.count(), 1);
  assert.ok(await button(late, 'Move ticket down').isDisabled());
  await page.setViewportSize({ width: 360, height: 780 });
  assert.equal(await button(late, 'Restore priority').innerText(), 'Restore priority');
  await snapshot(page, 'urgent-phone');
  assert.ok(await late.evaluate(fits));
  assert.ok(await late.evaluate(node => node.querySelector('.drag-ticket').offsetTop >= node.querySelector('.plan-card').offsetTop),
    'The handle stays beside its ticket on a narrow phone');
  assert.ok(await page.locator('.release-plan').evaluate(fits));
  await button(late, 'Restore priority').press('Enter');
  await row(page.locator('[data-version="' + first + '"]'), lab.late).waitFor();
  assert.equal(await page.getByLabel('Filter by assignee', { exact: true }).inputValue(), 'me');
  await button(page, 'Clear filters').click();
  assert.deepEqual(await order.allTextContents(), ['Export reports', 'Print report', 'Paper settings']);
  await late.getByText('Print report').click();
  await button(dialog, 'Ticket info').click();
  assert.match(await dialog.innerText(), /Made immediate[\s\S]*Priority restored/);
  assert.ok(await dialog.getByText('Open worktree').count() === 0);
  await page.keyboard.press('Escape');
  await button(peer.getByRole('dialog'), 'Review latest order').click();
  assert.deepEqual(lab.invoke(['ticket', 'show', lab.late]), baseline);
  assert.equal(lab.read('planning/backlog.yaml').immediate.length, 0);
  await close();
});

test('DV-232 · keyboard and drag controls order urgent work independently of the source version', browserOptions, async t => {
  const { lab, snapshot, view, close } = await launch(t);
  const page = await view();
  const urgent = page.locator('[data-immediate]');
  const late = row(urgent, lab.late), early = row(urgent, lab.early);
  for (const id of [lab.late, lab.early]) {
    await button(row(page, id), 'Make immediate').click();
    await row(urgent, id).waitFor();
  }
  await button(early, 'Move ticket up').press('Enter');
  const top = urgent.locator('[data-plan-ticket]').first();
  await top.getByText('Paper settings').waitFor();
  await late.locator('.drag-ticket').dragTo(early, { targetPosition: { x: 52, y: 7 } });
  await top.getByText('Print report').waitFor();
  await button(late, 'Move to version').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Target version').selectOption(second);
  await dialog.getByLabel('Reason').fill('Prepare separately');
  await button(dialog, 'Save move').click();
  await late.getByText(new RegExp(second)).waitFor();
  await page.locator('[data-version="' + second + '"]').getByText('All tickets in this version are in Immediate.').waitFor();
  await snapshot(page, 'urgent-queue');
  await button(page, 'Kanban').click();
  assert.equal(await page.locator('.card').getByText('Immediate', { exact: true }).count(), 2);
  await button(page, 'Backlog').click();
  await button(late, 'Restore priority').click();
  await row(page.locator('[data-version="' + second + '"]'), lab.late).waitFor();
  assert.deepEqual(lab.read('planning/backlog.yaml').immediate, [lab.early]);
  await close();
});

test('REQ-BLG-004 · identity save waits for the newest board before revealing My tickets', {
  ...browserOptions, timeout: 30000
}, async t => {
  const { lab, view, close } = await launch(t);
  const page = await view(), peer = await view();
  const dialog = page.getByRole('dialog');
  await page.getByLabel('Filter by assignee', { exact: true }).selectOption('me');
  await dialog.getByLabel('Local identity').fill('local:julien');
  // Delay the identity event and the explicit refresh, then let a peer cause a newer board read.
  await page.evaluate(() => {
    const fetch = window.fetch;
    window.boardGates = [];
    window.fetch = async (...args) => {
      if (args[0] !== '/v1/board') return fetch(...args);
      const response = await fetch(...args);
      await new Promise(resolve => window.boardGates.push(resolve));
      return response;
    };
  });
  await button(dialog, 'Save identity').click();
  await page.waitForFunction(() => window.boardGates.length === 2);
  await button(row(peer, lab.early), 'Make immediate').click();
  await page.waitForFunction(() => window.boardGates.length === 3);
  await page.evaluate(() => {
    window.boardGates[0]();
    window.boardGates[1]();
    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  assert.ok(await dialog.isVisible(), 'A superseded read must not close the editor over an empty personal view.');
  await page.evaluate(() => window.boardGates[2]());
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await page.getByLabel('Filter by assignee', { exact: true }).inputValue(), 'me');
  assert.deepEqual(await page.locator('[data-plan-ticket] strong').allTextContents(), ['Print report']);
  assert.deepEqual(lab.read('planning/backlog.yaml').immediate, [lab.early]);
  await close();
});
