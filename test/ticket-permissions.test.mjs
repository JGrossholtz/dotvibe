import assert from 'node:assert/strict';
import test from 'node:test';
import { agentProject } from './workflow-runner.mjs';
import { browserLab, browserOptions } from './browser.mjs';

test('DV-305 · resolve the required agent access immediately above the same ticket chat', browserOptions, async t => {
  const lab = await agentProject(t, 'normal', false);
  await lab.send('start');
  const { browser } = await browserLab(t, 'IT-TICKET-PERMISSIONS');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(7500);
  await page.goto(lab.link());
  await page.locator('.lane.stage-spec .card').click();
  const ticket = page.getByRole('dialog');
  const permissions = ticket.getByRole('region', { name: 'Agent permissions' });
  const button = (where, name) => where.getByRole('button', { name, exact: true });
  const chat = ticket.getByRole('textbox', { name: 'Message to analyst' });
  await permissions.waitFor();
  assert.ok(await permissions.evaluate(node => node.nextElementSibling?.classList.contains('print-compose')));
  assert.equal(await chat.isEditable(), false);
  assert.deepEqual(lab.calls(), []);
  await button(permissions, 'Open Agents').click();
  await button(page, 'Authorize project access').click();
  await page.getByText('Access authorized for this configuration.', { exact: true }).waitFor();
  await button(page, 'Back to ticket').click();
  assert.equal(await button(ticket, 'Start discussion').count(), 0);
  await permissions.waitFor({ state: 'hidden' });
  await ticket.getByRole('log').getByText('What should the new option do?', { exact: true }).waitFor();
  assert.equal(await chat.isEditable(), true);
  assert.equal(lab.calls().length, 1);
});

test('DV-308 · entering Spec with permission starts the first turn and opens the chat once', browserOptions, async t => {
  const lab = await agentProject(t);
  const { browser } = await browserLab(t, 'IT-STAGE-AUTO-START');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(7500);
  await page.goto(lab.link());
  await page.locator('.lane.stage-backlog .card').click();
  const ticket = page.getByRole('dialog');
  await ticket.getByRole('button', { name: 'Start specification', exact: true }).click();
  await ticket.getByRole('log').getByText('What should the new option do?', { exact: true }).waitFor();
  assert.equal(await ticket.getByRole('button', { name: 'Start discussion', exact: true }).count(), 0);
  assert.equal(lab.calls().length, 1);
  await page.reload();
  await page.locator('.lane.stage-spec .card').click();
  await ticket.getByRole('log').getByText('What should the new option do?', { exact: true }).waitFor();
  assert.equal(lab.calls().length, 1);
});
