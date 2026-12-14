import assert from 'node:assert/strict';
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { workerFixture } from './daemon.mjs';
import { connectViewer, message } from './conversation.mjs';
import { browserOptions, browserLab } from './browser.mjs';

const update = { kind: 'profile', id: 'developer', name: 'Local developer', instructions: 'agents/dev.agent.md',
  runner: 'codex', provider: 'openai', model: 'example-model' };
const stage = { kind: 'stage', id: 'design', mode: 'assisted', agent_id: 'developer', session_policy: 'fresh' };

test('DV-215 · a private workflow draft survives restart and refuses invalid or concurrent changes', async t => {
  const lab = workerFixture(t);
  const files = ['workflow.yaml', 'agents/index.yaml'].map(path => join(lab.knowledge, path));
  const read = () => files.map(path => readFileSync(path, 'utf8'));
  const original = read();
  const first = await lab.start(['--offline']);
  assert.equal((await fetch(first.status.url + '/v1/workflow')).status, 403);
  let request = await connectViewer(lab, first);
  const get = async () => {
    const response = await request('/v1/workflow');
    assert.equal(response.status, 200);
    return response.json();
  };
  const save = post => request('/v1/workflow/drafts', post);
  const initial = await get();
  assert.equal(initial.has_draft, false);
  assert.deepEqual(initial.workflow, lab.invoke(['workflow', 'show']));
  for (const [body, code] of [
    [{ ...stage, id: 'backlog', agent_id: 'analyst' }, 'agentForbidden'],
    [{ ...stage, id: 'validation' }, 'agentForbidden'], [{ ...stage, agent_id: 'unknown' }, 'unknownProfile'],
    [{ ...update, instructions: '../private' }, 'missingInstructions'], [{ ...update, token: 'secret' }, 'invalidRequest'],
    [{ ...update, model: null }, 'invalidProfile'], [{ ...update, model: 'sk-test-secret' }, 'invalidProfile'],
    [{ ...update, kind: 'publish' }, 'invalidRequest']
  ]) {
    const result = await save(message(body, initial.revision));
    assert.ok([400, 409].includes(result.status));
    const error = await result.json();
    assert.equal(error.code, code);
    assert.doesNotMatch(JSON.stringify(error), /sk-test-secret/);
  }
  assert.deepEqual(await get(), initial);
  const edit = message(update, initial.revision);
  const response = await save(edit);
  assert.equal(response.status, 200);
  const draft = await response.json();
  assert.equal(draft.has_draft, true);
  assert.equal(draft.workflow.registry_revision, 3);
  assert.equal(draft.workflow.revision, 'standard-sdd@5');
  assert.equal(draft.active_revision, initial.workflow.revision);
  const developer = data => data.workflow.profiles.find(p => p.id === 'developer');
  assert.equal(developer(draft).model, update.model);
  assert.deepEqual(developer(draft).used_by, ['dev', 'fix']);
  assert.equal((await save(message(stage, initial.revision))).status, 409);
  lab.invoke(['stop']);
  await first.closed;
  const second = await lab.start(['--offline']);
  request = await connectViewer(lab, second);
  assert.deepEqual(await get(), draft);
  assert.deepEqual(await (await save(edit)).json(), draft);
  const changed = await (await save(message(stage, draft.revision))).json();
  assert.deepEqual(developer(changed).used_by, ['design', 'dev', 'fix']);
  assert.equal(changed.workflow.revision, 'standard-sdd@5');
  assert.deepEqual(read(), original);
  writeFileSync(files[0], original[0] + '\n# Other writer\n');
  const stale = await get();
  assert.equal(stale.conflict, true);
  assert.equal((await save(message(stage, stale.revision))).status, 409);
  const cleared = await (await save(message({ kind: 'discard' }, stale.revision))).json();
  assert.equal(cleared.has_draft, false);
  assert.equal(cleared.conflict, false);
  assert.equal(developer(cleared).configured, false);
  assert.equal(read()[0], original[0] + '\n# Other writer\n');
  lab.invoke(['stop']);
  await second.closed;
});

test('DV-215 · a draft with a changed or missing instruction stays recoverable and can be discarded', async t => {
  const lab = workerFixture(t);
  const daemon = await lab.start(['--offline']);
  const request = await connectViewer(lab, daemon);
  const get = async () => {
    const response = await request('/v1/workflow');
    assert.equal(response.status, 200);
    return response.json();
  };
  const save = post => request('/v1/workflow/drafts', post);
  const initial = await get();
  const instructions = 'agents/extra.md';
  const file = join(lab.knowledge, instructions);
  writeFileSync(file, 'Original');
  const draft = await (await save(message({ ...update, instructions }, initial.revision))).json();
  writeFileSync(file, 'Other instructions');
  assert.equal((await get()).conflict, true);
  assert.equal((await save(message(stage, draft.revision))).status, 409);
  writeFileSync(file, 'Original');
  assert.deepEqual(await get(), draft);
  unlinkSync(file);
  const missing = await get();
  assert.equal(missing.conflict, true);
  assert.deepEqual(await (await save(message({ kind: 'discard' }, missing.revision))).json(), initial);
  lab.invoke(['stop']);
  await daemon.closed;
});

test('MT-AGP-001/002 · review profile usage and assignments in Settings before saving a draft', browserOptions, async t => {
  const lab = workerFixture(t);
  const daemon = await lab.start(['--offline']);
  const { browser, snapshot } = await browserLab(t, 'AG-215');
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const dialog = page.getByRole('dialog');
  const click = name => dialog.getByRole('button', { name, exact: true }).click();
  const field = name => page.getByLabel(name, { exact: true });
  const settings = async () => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await click('Agents');
  };
  await page.goto(lab.invoke(['view']).url);
  await settings();
  await field('Agent profile').selectOption('developer');
  await page.getByText('Development', { exact: true }).waitFor();
  await page.getByText('Fix', { exact: true }).waitFor();
  assert.equal(await field('Instructions file').inputValue(), 'agents/dev.agent.md');
  await field('Runner').selectOption('codex');
  await field('Provider').fill('openai');
  await field('Model').fill('example-model');
  await click('Agents');
  assert.equal(await field('Model').inputValue(), 'example-model');
  await field('Instructions file').fill('agents/missing.md');
  await click('Save draft');
  await page.getByRole('alert').filter({ hasText: /instructions file/i }).waitFor();
  await field('Instructions file').fill('agents/dev.agent.md');
  await snapshot(page, 'agents');
  await click('Save draft');
  await page.getByText('Draft saved', { exact: true }).waitFor();
  await page.reload();
  await settings();
  await field('Agent profile').selectOption('developer');
  assert.equal(await field('Model').inputValue(), 'example-model');
  await click('Stages');
  const selectStage = id => field('Stage').selectOption(id);
  await selectStage('design');
  assert.equal(await field('Agent').inputValue(), '');
  await field('Mode').selectOption('assisted');
  await click('Save draft');
  await page.getByRole('alert').filter({ hasText: /Choose an agent/ }).waitFor();
  await field('Agent').selectOption('developer');
  await click('Save draft');
  await page.getByText('Draft saved', { exact: true }).waitFor();
  await snapshot(page, 'stages');
  for (const id of ['dev', 'fix']) {
    await selectStage(id);
    assert.equal(await field('Agent').inputValue(), 'developer');
    assert.equal(await field('Session policy').inputValue(), 'resume_if_compatible');
    assert.match(await page.getByRole('dialog').innerText(), /example-model/);
  }
  await selectStage('validation');
  assert.ok(await field('Agent').isDisabled());
  assert.equal(await field('Agent').inputValue(), '');
  await page.setViewportSize({ width: 390, height: 844 });
  await snapshot(page, 'mobile');
  assert.ok(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth));
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(lab.invoke(['workflow', 'show']).revision, 'standard-sdd@4');
  assert.deepEqual(errors, []);
  lab.invoke(['stop']);
  await daemon.closed;
});
