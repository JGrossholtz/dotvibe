import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { browserLab, browserOptions } from './browser.mjs';
import { feature, message } from './conversation.mjs';
import { workerFixture } from './daemon.mjs';
import { developer, publisher } from './publication.mjs';
import { proposed, inspectSpec } from './corrections.mjs';
import { isolated } from './transition.mjs';
import { versioned } from './workflow-migration.mjs';

async function open(t, lab, width) {
  const { browser, snapshot } = await browserLab(t, 'AG-216');
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.setDefaultTimeout(7500);
  const errors = [], writes = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', req => {
    const url = new URL(req.url());
    if (url.hostname !== '127.0.0.1') errors.push(url.hostname);
    if (req.method() === 'POST' && url.pathname !== '/v1/session') writes.push(url.pathname);
  });
  const button = name => page.getByRole('button', { name, exact: true });
  const enter = name => page.getByRole('button', { name, exact: true, disabled: false }).press('Enter');
  const field = name => page.getByLabel(name, { exact: true });
  const record = async (dialog, name) => {
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await snapshot(page, name);
  };
  await page.goto(lab.invoke(['view']).url);
  return { page, button, enter, field, errors, writes, record };
}

test('MT-AGP-004 · inspect both policy files and publish for new tickets by keyboard', browserOptions, async t => {
  const lab = workerFixture(t);
  const { id } = feature(lab);
  lab.invoke(['ticket', 'open', id]);
  const p = await publisher(lab, await lab.start(['--offline']));
  p.instructions();
  const { page, enter, button, field, errors, writes, record } = await open(t, lab, 1280);
  await enter('Settings');
  await field('Agent profile').selectOption('developer');
  assert.equal(await button('Remove profile').isDisabled(), true);
  await field('Instructions file').fill(developer.instructions);
  await enter('Save draft');
  await page.getByText('Draft saved', { exact: true }).waitFor();
  await enter('Stages');
  await field('Stage').selectOption('fix');
  await field('Session policy').selectOption('fresh');
  await enter('Save draft');
  await page.getByText('Draft saved', { exact: true }).waitFor();
  await enter('Review draft');
  const dialog = page.getByRole('dialog', { name: 'Publish workflow' });
  await dialog.getByText('standard-sdd@5', { exact: true }).waitFor();
  assert.match(await dialog.innerText(), /Development/);
  assert.match(await dialog.innerText(), /Fix/);
  assert.match(await dialog.innerText(), /print\.agent\.md/);
  assert.doesNotMatch(await dialog.innerText(), /Implement the approved paper layout/);
  assert.match(await dialog.innerText(), /Resume if compatible → Fresh on entry/);
  assert.doesNotMatch(await dialog.innerText(), /Resume if compatible → Resume if compatible/);
  await record(dialog, 'workflow-publication');
  await dialog.getByText('workflow.yaml', { exact: true }).click();
  await dialog.getByText('agents/index.yaml', { exact: true }).click();
  assert.match(await dialog.innerText(), /session_policy: fresh/);
  assert.match(await dialog.innerText(), /-\s+instructions: agents\/dev\.agent\.md/);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal((await p.current()).active_revision, 'standard-sdd@4');
  assert.ok(!writes.includes('/v1/workflow/publish'));
  await page.setViewportSize({ width: 360, height: 830 });
  await enter('Review draft');
  await dialog.getByText('standard-sdd@5', { exact: true }).waitFor();
  await record(dialog, 'workflow-publication-phone');
  await enter('Publish for new tickets');
  await dialog.waitFor({ state: 'hidden' });
  await page.getByText('Workflow published', { exact: true }).waitFor();
  assert.equal((await p.current()).active_revision, 'standard-sdd@5');
  assert.equal(lab.invoke(['ticket', 'show', id]).workflow_revision, 'standard-sdd@4');
  assert.equal(writes.filter(path => path.endsWith('/publish')).length, 1);
  assert.deepEqual(errors, []);
});

test('AG-216 · cancel and refresh a stale migration before confirming on a narrow screen',
  { ...browserOptions, skip: browserOptions.skip || isolated.skip }, async t => {
  const { lab } = await proposed(t);
  const review = await inspectSpec(lab);
  const url = '/v1/tickets/' + lab.id;
  const response = await lab.viewer(url + '/specification/approve',
    message({ decision: 'approve', proposal: review.latest.id }, review.latest.revision));
  assert.equal(response.status, 201);
  const decision = await response.json();
  const p = await versioned(lab);
  const before = await lab.read();
  const { page, enter, field, writes, record, errors } = await open(t, lab, 1280);
  await page.getByRole('button', { name: /Choose a paper size/ }).click();
  await field('Add a comment').fill('Review again tomorrow.');
  const dialog = page.getByRole('dialog', { name: 'Review workflow migration' });
  await enter('Migrate workflow');
  await dialog.getByText('standard-sdd@5', { exact: true }).waitFor();
  const info = await dialog.innerText();
  for (const word of [before.visit_id, decision.id, 'analysis', 'Resume if compatible', 'Fresh on entry', 'agents/print.agent.md']) {
    assert.ok(info.includes(word), word);
  }
  await record(dialog, 'workflow-migration');
  await enter('Cancel');
  await dialog.waitFor({ state: 'hidden' });
  assert.deepEqual(await lab.read(), before);
  assert.deepEqual(writes, []);
  assert.equal(await field('Add a comment').inputValue(), 'Review again tomorrow.');
  await enter('Migrate workflow');
  await dialog.getByText('standard-sdd@5', { exact: true }).waitFor();
  writeFileSync(join(lab.workspace.path, 'margin.txt'), '12 mm');
  await enter('Restart at Spec');
  await dialog.getByRole('alert').waitFor();
  assert.deepEqual(await lab.read(), before);
  await enter('Refresh preview');
  await dialog.getByText('margin.txt', { exact: true }).waitFor();
  await page.setViewportSize({ width: 360, height: 840 });
  await record(dialog, 'workflow-migration-phone');
  await enter('Restart at Spec');
  await dialog.waitFor({ state: 'hidden' });
  await enter('Ticket info');
  await page.locator('.workflow').getByText('standard-sdd@5', { exact: true }).waitFor();
  await enter('Current stage');
  assert.equal(await field('Add a comment').inputValue(), 'Review again tomorrow.');
  assert.equal((await lab.read()).messages.length, before.messages.length + 1);
  assert.equal((await p.inspect()).blocker, 'workflowCurrent');
  assert.deepEqual(writes, [p.route, p.route]);
  assert.deepEqual(errors, []);
});
