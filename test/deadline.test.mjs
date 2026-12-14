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

test('DV-296 · omit scheduling and assignments without changing existing tickets', browserOptions, async t => {
  const { start, invoke } = workerFixture(t);
  const existing = invoke(['ticket', 'create', '--type', 'feature', '--title', 'Imported date', '--branch', 'main',
    '--assignee', 'local:alex', '--deadline', '2027-01-03T08:30:00Z']);
  const before = invoke(['ticket', 'show', existing.id]);
  const daemon = await start(['--offline']);
  const { browser } = await browserLab(t, 'IT-INTAKE-296');
  const page = await browser.newPage({ timezoneId: 'America/New_York' });
  page.setDefaultTimeout(5000);
  await page.goto(invoke(['view']).url);
  const button = name => page.getByRole('button', { name });
  await button('New task').click();
  await page.getByLabel('Title', { exact: true }).fill('Decide on paper');
  assert.equal(await page.getByLabel(/Decision deadline|Assignee/).count(), 0);
  await button('Create task').click();
  await button(/Decide on paper/).click();
  const dialog = page.getByRole('dialog');
  assert.doesNotMatch(await dialog.innerText(), /Assignee|Unassigned|Decision deadline/);
  const created = invoke(['ticket', 'list']).find(t => t.id !== existing.id);
  assert.deepEqual(created.assignees, []);
  assert.ok(!created.deadline);
  await page.keyboard.press('Escape');
  await button(/Imported date/).click();
  assert.doesNotMatch(await dialog.innerText(), /Assignee|Decision deadline|local:alex|08:30 UTC/);
  assert.deepEqual(invoke(['ticket', 'show', existing.id]), before);
  invoke(['stop']);
  await daemon.closed;
});
