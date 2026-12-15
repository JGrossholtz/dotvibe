import assert from 'node:assert/strict';
import test from 'node:test';
import { installPeer } from './claude-peer.mjs';
import { agentProject } from './workflow-runner.mjs';
import { printLab, post } from './print-lab.mjs';
import { browserLab, browserOptions } from './browser.mjs';

test('DV-303 · report both CLI catalogs without authorizing or starting a turn', async t => {
  const lab = await agentProject(t, 'catalog', false);
  installPeer(lab.home, 'catalog');
  const models = await lab.get('agents/models');
  assert.deepEqual(models.codex.models.map(({ model }) => model), ['gpt-6.3-astra', 'gpt-6.2-sol', 'gpt-6.1-terra']);
  assert.deepEqual(models.claude.models.map(({ model }) => model), ['claude-opus-5-5', 'claude-sonnet-5-5']);
  assert.deepEqual(models.codex.models.at(-1), { model: 'gpt-6.1-terra', efforts: ['medium'], allowed: false });
  assert.equal(models.claude.models[0].allowed, true);
  const ordinary = await lab.connect(lab.ordinary());
  assert.equal((await ordinary('agents/models')).status, 403);
  const config = await lab.get('agents');
  const analyst = config.profiles.find(p => p.used_by.includes('spec'));
  const settings = { name: analyst.name, markdown: analyst.markdown, runner: 'codex', model: 'gpt-6.1-terra', effort: 'medium' };
  const saved = await lab.request('agents', post({ agent: analyst.id, settings }, config.revision));
  assert.equal(saved.status, 200, await saved.clone().text());
  await lab.restart();
  assert.equal((await lab.get('agents')).profiles.find(p => p.id === analyst.id).model, settings.model);
  assert.deepEqual(lab.calls(), []);
  const enabled = await lab.request('agents/models', post({ runner: 'codex', model: 'gpt-6.1-terra' }, models.revision));
  assert.equal(enabled.status, 200, await enabled.clone().text());
  assert.equal((await lab.get('agents/models')).codex.models.at(-1).allowed, true);
  assert.deepEqual(lab.calls(), []);
});

test('DV-303 · show all discovered models and only compatible effort levels in Agents', browserOptions, async t => {
  const lab = await agentProject(t, 'catalog', false);
  installPeer(lab.home, 'catalog');
  const { browser } = await browserLab(t, 'IT-MODEL-CATALOG');
  const page = await browser.newPage();
  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto(lab.link());
  await button('Configuration').click();
  await page.getByRole('tab', { name: 'Agents', exact: true }).click();
  await button('Agent files').click();
  await button('Edit Spec analyst').click();
  const model = page.getByRole('combobox', { name: 'Model', exact: true });
  await model.selectOption('gpt-6.1-terra', { timeout: 8000 });
  assert.deepEqual(await page.getByLabel('Reasoning effort').locator('option').evaluateAll(options =>
    options.map(option => option.value)), ['default', 'medium']);
  await page.getByText('This model needs permission in the local worker before it can run.').waitFor();
  await button('Cancel').click();
  await button('Edit Independent reviewer').click();
  await page.getByLabel('Runner').selectOption('claude');
  await model.selectOption('claude-sonnet-5-5', { timeout: 8000 });
  assert.deepEqual(await page.getByLabel('Reasoning effort').locator('option').evaluateAll(options =>
    options.map(option => option.value)), ['default', 'low', 'medium']);
  assert.deepEqual(lab.calls(), []);
});

test('DV-303 · offline practice reports unavailable providers', async t => {
  const lab = await printLab(t);
  const models = await lab.get('agents/models');
  for (const runner of ['codex', 'claude']) {
    assert.deepEqual(models[runner].models, []);
    assert.ok(models[runner].issue);
  }
  assert.equal((await lab.get('agents')).profiles[0].model, 'print-rules-v1');
});
