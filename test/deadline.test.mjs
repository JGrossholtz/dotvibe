import assert from 'node:assert/strict';
import test from 'node:test';
import { browserLab, browserOptions } from './browser.mjs';
import { workerFixture } from './daemon.mjs';

test('DV-003 · preserve an optional UTC deadline and reject ambiguous times before writing a task', t => {
  const { invoke } = workerFixture(t);
  const create = ['ticket', 'create', '--type', 'feature', '--title', 'Choose the default', '--branch', 'main'];
  const plain = invoke(create);
  assert.ok(!('deadline' in plain));
  for (const bad of ['2027-01-03T08:30', 'tomorrow', '2027-02-29T00:00:00Z', '2027-01-01T24:00:00Z']) {
    assert.equal(invoke([...create, '--deadline', bad], 1).code, 'invalidDeadline');
  }
  assert.equal(invoke(['ticket', 'list']).length, 1);
  const deadline = '2027-01-03T08:30:00Z';
  const task = invoke([...create, '--deadline', deadline]);
  assert.equal(invoke(['ticket', 'show', task.id]).deadline, deadline);
  invoke(['ticket', 'open', task.id]);
  assert.equal(invoke(['ticket', 'show', task.id]).deadline, deadline);
});

test('DV-003 · the creation form and reopened ticket agree on the UTC deadline', browserOptions, async t => {
  const { start, invoke } = workerFixture(t);
  const daemon = await start(['--offline']);
  const { browser } = await browserLab(t, 'AG-003');
  const page = await browser.newPage({ timezoneId: 'America/New_York' });
  page.setDefaultTimeout(5000);
  await page.goto(invoke(['view']).url);
  const button = name => page.getByRole('button', { name });
  await button('New task').click();
  await page.getByLabel('Title', { exact: true }).fill('Decide on paper');
  await page.getByLabel('Decision deadline (UTC)').fill('2027-01-03T08:30');
  await button('Create task').click();
  await button(/Decide on paper/).click();
  const time = page.getByRole('dialog').locator('time');
  assert.equal(await time.getAttribute('datetime'), '2027-01-03T08:30:00Z');
  assert.match(await time.innerText(), /08:30 UTC/);
  assert.equal(invoke(['ticket', 'list'])[0].deadline, '2027-01-03T08:30:00Z');
  invoke(['stop']);
  await daemon.closed;
});
