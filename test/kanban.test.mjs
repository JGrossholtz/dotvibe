import test from 'node:test';
import assert from 'node:assert/strict';
import { workerFixture } from './daemon.mjs';
import { planClient } from './backlog.mjs';
import { remoteFixture } from './targets.mjs';
import { browserOptions, browserLab } from './browser.mjs';

test('AG-209 · create two typed cards in Chromium, reload and verify the missing remote refusal', browserOptions, async t => {
  const lab = workerFixture(t);
  const remote = remoteFixture(lab);
  const daemon = await lab.start();
  const { browser, snapshot } = await browserLab(t, 'AG-209');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const button = name => page.getByRole('button', { name, exact: true });
  const click = async name => button(name).click();
  const field = name => page.getByLabel(name, { exact: true });
  await page.goto(lab.invoke(['view']).url);
  await page.getByRole('heading', { name: 'Kanban' }).waitFor();
  assert.ok(!page.url().includes('connect='));
  await snapshot(page, 'empty');
  const cards = [
    ['feature', 'Support release builds', 'P1', 'VER-003', 'origin/release'],
    ['bug', 'Keep the original input', 'P0', 'VER-001', 'origin/main']
  ];
  const plans = await planClient(daemon);
  for (const [, title, , id] of cards) {
    await plans.post(await plans.get(), { action: 'create_version', id, name: id, description: title });
  }
  for (const [type, title, priority, version, target] of cards) {
    await click('New task');
    await field('Title').fill(title);
    await field('Description').fill('Review the selected base. <b>Use literal text.</b>');
    await field('Type').selectOption(type);
    await field('Priority').selectOption(priority);
    await field('Git target').selectOption({ label: target });
    await field('Target version').selectOption(version);
    assert.equal(await field('Assignee').count(), 0);
    if (type === 'feature') await snapshot(page, 'form');
    await click('Create task');
    await page.getByText(title, {exact: true}).first().waitFor();
  }
  await page.reload();
  for (const [type, title, priority, version, target] of cards) {
    const card = page.getByRole('button', { name: new RegExp(title) });
    await card.waitFor();
    const text = (await card.innerText()).toLowerCase();
    for (const needle of [type, priority, version, target]) assert.ok(text.includes(needle.toLowerCase()), text);
  }
  await snapshot(page, 'board');
  remote('update-ref', '-d', 'refs/heads/release');
  const before = lab.git('show-ref');
  await page.getByRole('button', { name: /Support release builds/ }).click();
  await page.getByText(/<b>Use literal text/).waitFor();
  await click('Start specification');
  await page.getByRole('alert').filter({ hasText: /missing, unavailable or changed/ }).waitFor();
  assert.equal(lab.git('show-ref'), before);
  await snapshot(page, 'refusal');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Keep the original input/ }).click();
  await click('Start specification');
  await button('Copy path').waitFor();
  await page.keyboard.press('Escape');
  await page.setViewportSize({width: 390, height: 844});
  await snapshot(page, 'mobile');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
  lab.invoke(['stop']);
  await daemon.closed;
});

test('DV-209 · keep a trial in Prototypes and recover its directory after an explicit closure', browserOptions, async t => {
  const lab = workerFixture(t);
  const daemon = await lab.start(['--offline']);
  const { browser } = await browserLab(t, 'AG-209');
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(5000);
  const button = name => page.getByRole('button', { name, exact: true });
  const click = async name => button(name).click();
  const field = name => page.getByLabel(name, { exact: true });
  const open = () => page.getByRole('button', { name: /Measure a local change/ }).click();
  await page.goto(lab.invoke(['view']).url);
  await click('Prototypes');
  await click('New prototype');
  await field('Title').fill('Measure a local change');
  await field('Git target').selectOption({ label: 'Local only/trial' });
  await click('Create task');
  await page.getByText('Measure a local change', {exact: true}).first().waitFor();
  assert.equal(await button('Prototypes').getAttribute('aria-pressed'), 'true');
  await open();
  await click('Open worktree');
  await button('Copy path').waitFor();
  const before = lab.git('worktree', 'list', '--porcelain');
  await click('Abandon trial');
  assert.equal(await button('Abandon trial').isDisabled(), true);
  await field('Reason for closing').fill('Return after measuring the baseline.');
  await click('Abandon trial');
  await button('Reopen trial').waitFor();
  await page.reload();
  await click('Prototypes');
  await open();
  await click('Ticket info');
  await page.getByText('Return after measuring the baseline.').waitFor();
  await click('Current stage');
  await click('Reopen trial');
  await button('Copy path').waitFor();
  assert.equal(lab.git('worktree', 'list', '--porcelain'), before);
  await page.keyboard.press('Escape');
  await click('All tickets');
  await field('Search tickets').fill('unknown');
  await page.getByText('No matching tickets').waitFor();
  await click('Clear filters');
  await open();
  assert.equal(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth), true);
  lab.invoke(['stop']);
  await daemon.closed;
});
