import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { parse, stringify } from 'yaml';
import { workerFixture } from './daemon.mjs';
import { connectViewer, message } from './conversation.mjs';
import { sampleRunner } from './workflow-runner.mjs';
import { browserLab, browserOptions } from './browser.mjs';
import { waiting, linux } from './discussion.mjs';

const model = 'gpt-6.3-astra';
async function setup(t, mode) {
  const lab = workerFixture(t);
  const init = await lab.start(['--offline']);
  init.child.kill();
  await init.closed;
  const file = join(lab.home, 'worker.yaml');
  const raw = parse(readFileSync(file, 'utf8'));
  raw.runners = { codex: { enabled: true, executable: sampleRunner(lab.home, mode), models: mode === 'catalog' ? [] : [model],
    allow_network: false, use_cli_login: false } };
  writeFileSync(file, stringify(raw));
  const worker = await lab.start(['--offline']);
  const owner = await connectViewer(lab, worker, ['--allow-spec']);
  return { ...lab, worker, owner, file, seen: join(lab.home, 'providers/codex/seen') };
}
const browser = { ...browserOptions, ...(linux.skip && linux) };
test('DV-319 · connect a worker model explicitly without sending files, losing settings or restarting', browser, async t => {
  const lab = await setup(t, 'catalog');
  const guest = await connectViewer(lab, lab.worker);
  assert.equal((await guest('/v1/discovery/connection')).status, 403);
  const before = parse(readFileSync(lab.file, 'utf8'));
  const { browser } = await browserLab(t, 'AG-319');
  const page = await browser.newPage();
  page.setDefaultTimeout(7000);
  await page.goto(lab.invoke(['view', '--allow-spec']).url);
  const click = name => page.getByRole('button', { name, exact: true }).click();
  await click('Set up analysis');
  await click('Check Codex models');
  await page.getByLabel('Model to enable').selectOption(model);
  assert.deepEqual(parse(readFileSync(lab.file, 'utf8')), before);
  await click('Enable model');
  await page.getByRole('button', { name: 'Review analysis', exact: true }).waitFor();
  assert.equal(await page.getByLabel('Codex model').inputValue(), model);
  before.runners.codex.models.push(model);
  assert.deepEqual(parse(readFileSync(lab.file, 'utf8')), before);
  assert.equal(existsSync(lab.seen), false);
  assert.deepEqual((await (await lab.owner('/v1/status')).json()).worker.declared_models, [{ runner: 'codex', model }]);
});
