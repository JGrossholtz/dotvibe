import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { runnerLab, until } from './runner.mjs';

const linux = { skip: process.platform !== 'linux' || !existsSync('/usr/bin/bwrap') };
const doctor = ['doctor', '--models', 'codex'];

test('DV-222 · Doctor lists visible models across pages without starting inference or choosing a fallback', linux, t => {
  const lab = runnerLab(t, 'catalog');
  lab.data.runners.codex.models = ['gpt-6.3-astra', 'gpt-6.2-sol', 'unavailable'];
  lab.save();
  const before = readFileSync(lab.settings);
  const report = lab.invoke([...doctor, '--offline']);
  assert.equal(report.runner, 'codex');
  assert.equal(report.version, '0.145.0-fixture');
  assert.equal(report.executable, lab.data.runners.codex.executable);
  assert.deepEqual(report.catalog, ['gpt-5.6-luna', 'gpt-6.2-sol', 'gpt-6.3-astra']);
  assert.deepEqual(report.allowed, ['gpt-6.2-sol', 'gpt-6.3-astra']);
  assert.deepEqual(report.missing, ['unavailable']);
  assert.equal(report.network, false);
  assert.doesNotMatch(JSON.stringify(report), /private-test|private-cursor|private-thread|example.test/);
  assert.deepEqual(readFileSync(lab.settings), before);
  lab.install('cycle');
  assert.equal(lab.invoke(doctor, 1).code, 'invalidCatalog');
  lab.install('unsigned');
  assert.equal(lab.invoke(doctor, 1).code, 'providerAuth');
  lab.data.runners.codex.allow_network = true;
  lab.save();
  assert.equal(lab.invoke([...doctor, '--offline'], 1).code, 'providerOffline');
  assert.equal(lab.invoke(['init', '--models', 'codex'], 1).code, 'usage');
});

for (const [mode, model] of [['pages', 'gpt-6.3-astra'], ['sol', 'gpt-6.2-sol']]) {
  test('DV-222 · launch the exact ' + model + ' profile from the second page', linux, async t => {
    const lab = runnerLab(t, mode, model);
    const daemon = await lab.start(['--offline']);
    const preview = lab.ask();
    assert.equal(preview.model, model);
    const run = await until(lab, lab.ask(preview.revision).run_id);
    assert.equal(run.status, 'completed');
    assert.equal(run.model, model);
    lab.invoke(['stop']);
    await daemon.closed;
  });
}

test('DV-222 · hidden models cannot authorize a turn even when locally listed', linux, async t => {
  const lab = runnerLab(t, 'hidden');
  const daemon = await lab.start(['--offline']);
  const run = await until(lab, lab.ask(lab.ask().revision).run_id);
  assert.equal(run.reason, 'modelUnavailable');
  assert.ok(!run.events.some(e => e.type === 'turn_started'));
  lab.invoke(['stop']);
  await daemon.closed;
});

test('DV-222 · reject a contradictory thread model before sending the reviewed text', linux, async t => {
  const lab = runnerLab(t, 'mismatch');
  const daemon = await lab.start(['--offline']);
  const run = await until(lab, lab.ask(lab.ask().revision).run_id);
  assert.equal(run.reason, 'modelUnavailable');
  assert.ok(!run.events.some(e => e.type === 'model_verified'));
  lab.invoke(['stop']);
  await daemon.closed;
});
