import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runnerLab, until } from './runner.mjs';
import { connectViewer, message } from './conversation.mjs';

const linux = { skip: process.platform !== 'linux' || !existsSync('/usr/bin/bwrap') };

test('DV-222 · only a reviewed turn for an approved model can start', linux, async t => {
  const lab = runnerLab(t);
  const ticket = readFileSync(lab.ticket);
  const first = await lab.start(['--offline']);
  let review = lab.ask();
  assert.equal(review.ticket, lab.id);
  assert.equal(review.reason, 'review_required');
  assert.equal(review.runner, 'codex');
  assert.equal(review.version, '0.145.0-fixture');
  assert.equal(review.provider, 'openai');
  assert.equal(review.model, 'fixture-a');
  assert.equal(review.network, false);
  assert.deepEqual(lab.runs(), []);
  assert.match(review.revision, /^[a-f0-9]{64}$/);
  assert.equal(lab.ask(review.revision, 1, 'Changed request').code, 'reviewChanged');
  assert.equal(lab.ask(null, 1, 'Do not send sk-synthetic-private-key-example').code, 'privateInput');
  const viewer = await connectViewer(lab, first);
  const request = message({ text: 'Choose a paper size' }, review.revision, review.revision);
  assert.equal((await viewer(lab.route, request)).status, 403);
  lab.install('different');
  assert.equal(lab.ask(review.revision, 1).code, 'reviewChanged');
  lab.install('good');
  assert.equal(lab.ask(review.revision, 1).code, 'reviewChanged');
  review = lab.ask();
  const accepted = lab.ask(review.revision);
  assert.equal(accepted.ticket, lab.id);
  assert.match(accepted.run_id, /^run-/);
  const result = await until(lab, accepted.run_id);
  assert.equal(result.status, 'completed');
  assert.equal(result.exit_code, 0);
  assert.equal(result.output.text, 'Use US Letter.');
  assert.equal(result.model, 'fixture-a');
  assert.deepEqual(result.events.map(e => e.type), ['accepted', 'connected', 'model_verified', 'turn_started', 'responding', 'completed']);
  result.events.forEach((event, index) => {
    assert.equal(event.sequence, index + 1);
    assert.equal(event.ticket, lab.id);
    assert.equal(event.run_id, result.run_id);
  });
  assert.doesNotMatch(JSON.stringify(result), /fixture-private|private-test|native-error|Choose a paper size|Spec instructions/);
  assert.deepEqual(readFileSync(lab.ticket), ticket);
  lab.invoke(['stop']);
  await first.closed;
  const second = await lab.start(['--offline']);
  assert.equal(lab.ask(review.revision).run_id, result.run_id);
  assert.deepEqual(lab.runs(), [result]);
  const journal = readFileSync(join(lab.home, 'runtime/runtime.sqlite')).toString();
  assert.doesNotMatch(journal, /fixture-private|private-test|native-error|Choose a paper size|Spec instructions/);
  lab.invoke(['stop']);
  await second.closed;
});

test('DV-222 · cancel the exact turn, observe interruption and release the worker slot', linux, async t => {
  const lab = runnerLab(t, 'wait');
  const daemon = await lab.start(['--offline']);
  const accepted = lab.ask(lab.ask().revision);
  await until(lab, accepted.run_id, r => r.events.some(e => e.type === 'responding'));
  assert.equal(lab.ask(null, 1).code, 'runReserved');
  assert.equal(lab.invoke(['ticket', 'cancel', lab.id, '--run', 'run-other'], 1).code, 'unknownTurn');
  lab.stop(accepted.run_id);
  const result = await until(lab, accepted.run_id);
  assert.equal(result.status, 'cancelled');
  assert.equal(result.exit_code, 0);
  assert.deepEqual(result.events.slice(-2).map(e => e.type), ['cancelling', 'cancelled']);
  assert.equal(lab.stop(accepted.run_id).status, 'cancelled');
  assert.equal(lab.ask().reason, 'review_required');
  assert.equal(lab.invoke(['ticket', 'show', lab.id]).stage, 'spec');
  lab.invoke(['stop']);
  await daemon.closed;
});

test('DV-222 · malformed, unbound, tool or rerouted results never move the card', linux, async t => {
  const lab = runnerLab(t);
  const daemon = await lab.start(['--offline']);
  const before = readFileSync(lab.ticket);
  for (const [mode, reason] of [
    ['unsigned', 'providerAuth'], ['unknown', 'modelUnavailable'], ['different', 'modelUnavailable'],
    ['injected', 'providerScope'], ['scope', 'providerScope'], ['reroute', 'modelUnavailable'],
    ['tool', 'providerScope'], ['malformed', 'invalidCompletion'], ['unauthorized', 'invalidCompletion'],
    ['wrong', 'invalidCompletion'], ['leak', 'invalidCompletion'], ['encoded', 'invalidCompletion'], ['question', 'invalidCompletion']
  ]) {
    lab.install(mode);
    const started = lab.ask(lab.ask().revision);
    const record = await until(lab, started.run_id);
    assert.equal(record.status, 'failed', mode);
    assert.equal(record.reason, reason, mode);
    assert.equal(record.output, undefined);
    assert.doesNotMatch(JSON.stringify(record), /fixture-private|native-error|private-test/);
    if (['unsigned', 'unknown', 'different', 'injected', 'scope'].includes(mode)) {
      assert.ok(!record.events.some(e => e.type === 'turn_started'));
    }
    assert.deepEqual(readFileSync(lab.ticket), before);
  }
  lab.invoke(['stop']);
  await daemon.closed;
});

test('DV-222 · locally disabled, offline and unlisted providers never start', async t => {
  const lab = runnerLab(t);
  for (const [patch, code] of [[{ enabled: false }, 'providerDisabled'],
    [{ enabled: true, models: ['another'] }, 'modelUnavailable'],
    [{ models: ['fixture-a'], allow_network: true }, 'providerOffline']]) {
    Object.assign(lab.data.runners.codex, patch);
    lab.save();
    const daemon = await lab.start(['--offline']);
    assert.equal(lab.ask(null, 1).code, code);
    assert.deepEqual(lab.runs(), []);
    lab.invoke(['stop']);
    await daemon.closed;
  }
  const original = readFileSync(lab.ticket, 'utf8');
  writeFileSync(lab.ticket, original.replace('stage: spec', 'stage: validation'));
  const d = await lab.start(['--offline']);
  assert.equal(lab.ask(null, 1).code, 'turnStage');
  lab.invoke(['stop']);
  await d.closed;
});

test('DV-222 · optional local login mounts only a read-only provider file and requires a new review', linux, async t => {
  const lab = runnerLab(t, 'reuse');
  const login = join(lab.root, 'person', '.codex');
  mkdirSync(login, { recursive: true, mode: 0o700 });
  const auth = join(login, 'auth.json');
  writeFileSync(auth, 'synthetic-login', { mode: 0o600 });
  writeFileSync(join(login, 'config.toml'), 'private config');
  writeFileSync(join(login, 'other'), 'private data');
  const previous = process.env.HOME;
  const start = async () => {
    process.env.HOME = join(lab.root, 'person');
    try { return await lab.start(['--offline']); }
    finally {
      if (previous === undefined) delete process.env.HOME;
      else process.env.HOME = previous;
    }
  };
  const initial = await start();
  const review = lab.ask();
  assert.equal(review.login, 'worker');
  lab.data.runners.codex.use_cli_login = true;
  lab.save();
  assert.equal(lab.ask(review.revision, 1).code, 'workerChanged');
  lab.invoke(['stop']);
  await initial.closed;
  const next = await start();
  assert.equal(lab.ask(review.revision, 1).code, 'reviewChanged');
  const plan = lab.ask();
  assert.equal(plan.login, 'local_read_only');
  const run = lab.ask(plan.revision);
  const completed = await until(lab, run.run_id);
  assert.equal(completed.status, 'completed');
  assert.equal(readFileSync(auth, 'utf8'), 'synthetic-login');
  const stale = lab.ask();
  writeFileSync(auth, 'different-synthetic-login');
  assert.equal(lab.ask(stale.revision, 1).code, 'reviewChanged');
  assert.notEqual(lab.ask().revision, stale.revision);
  assert.equal(lab.runs().length, 1);
  assert.doesNotMatch(JSON.stringify(lab.runs()), /synthetic-login|private config|private data/);
  lab.invoke(['stop']);
  await next.closed;
});
