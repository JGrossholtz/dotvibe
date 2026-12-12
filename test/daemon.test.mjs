import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { workerFixture } from './daemon.mjs';

test('AG-208 · loopback worker keeps its identity, local data and declared bench after an offline restart', async t => {
  const { start, home, descriptor, knowledge, invoke, git } = workerFixture(t);
  const ticket = invoke(['ticket', 'create', '--type', 'prototype', '--branch', 'trial', '--title', 'Offline trial']);
  const refs = git('show-ref');
  const first = await start(['--capability', 'test-bench']);
  assert.match(first.status.url, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.match(first.status.worker.id, /^worker-[\w-]+$/);
  assert.deepEqual(first.status.worker.declared, ['test-bench']);
  assert.ok(first.status.worker.detected.includes('git'));
  assert.ok(first.status.worker.detected.includes('node'));
  assert.equal(first.status.worker.max_concurrent_runs, 1);
  assert.equal(first.status.worker.paths.knowledge, knowledge);
  assert.deepEqual(first.status.worker.available_models, []);
  assert.equal(first.status.sync.state, 'stale');
  assert.equal(first.status.sync.last_success_at, null);
  assert.deepEqual(invoke(['status']), first.status);
  const snapshot = await first.request('/v1/tickets/' + ticket.id);
  assert.deepEqual(await snapshot.json(), ticket);
  assert.equal(invoke(['start'], 1).code, 'workerBusy');
  assert.equal(invoke(['stop']).stopped, true);
  assert.equal((await first.closed)[0], 0);
  assert.equal(existsSync(descriptor), false);
  assert.equal(invoke(['status'], 1).code, 'notRunning');

  const file = join(home, 'worker.yaml');
  const config = parse(readFileSync(file, 'utf8'));
  config.max_concurrent_runs = 2;
  config.private_note = 'only-in-settings';
  writeFileSync(file, stringify(config));
  const next = await start(['--offline']);
  assert.equal(next.status.worker.id, first.status.worker.id);
  assert.equal(next.status.worker.max_concurrent_runs, 2);
  assert.deepEqual(next.status.worker.declared, ['test-bench']);
  assert.equal(next.status.sync.state, 'stale');
  assert.equal(next.status.sync.offline, true);
  assert.ok(!JSON.stringify(next.status).includes('only-in-settings'));
  assert.notEqual(first.token, next.token);
  assert.deepEqual(await (await next.request('/v1/tickets/' + ticket.id)).json(), ticket);
  assert.equal(invoke(['stop']).stopped, true);
  await next.closed;
  assert.equal(git('show-ref'), refs);
});

test('DV-208 · require a private grant, reject cross-origin requests and protect shutdown with an instance revision', async t => {
  const { start, descriptor, home, invoke } = workerFixture(t);
  const { token, status, request, closed } = await start();
  assert.ok(token.length >= 40);
  if (process.platform !== 'win32') {
    assert.equal(statSync(descriptor).mode & 0o077, 0);
    assert.equal(statSync(join(home, 'runtime')).mode & 0o077, 0);
  }
  assert.ok(!JSON.stringify(status).includes(token));
  assert.equal((await fetch(status.url + '/v1/status')).status, 403);
  assert.equal((await request('/v1/status', { headers: { authorization: 'Bearer unknown' } })).status, 403);
  assert.equal((await request('/v1/status', { headers: { origin: 'https://unrelated.invalid' } })).status, 403);
  assert.equal((await request('/v1/stop', { method: 'POST', headers: { 'if-match': '"other"', 'idempotency-key': 'attempt' } })).status, 409);
  assert.equal((await request('/v1/tickets/unknown')).status, 404);
  assert.deepEqual(await (await request('/v1/status')).json(), status);
  invoke(['stop']);
  await closed;
});

test('DV-208 · an abrupt exit does not leave a permanent lock or a reusable grant', async t => {
  const { start, invoke } = workerFixture(t);
  const initial = await start();
  initial.child.kill('SIGKILL');
  await initial.closed;
  const again = await start(['--offline']);
  assert.equal(initial.status.worker.id, again.status.worker.id);
  assert.notEqual(initial.token, again.token);
  const previous = await again.request('/v1/status', { headers: { authorization: 'Bearer ' + initial.token } });
  assert.equal(previous.status, 403);
  invoke(['stop']);
  await again.closed;
});

test('DV-208 · declarations stay separate from detected tools and verified provider models', async t => {
  const { start, home, invoke } = workerFixture(t);
  const initial = await start();
  invoke(['stop']);
  await initial.closed;
  const file = join(home, 'worker.yaml');
  const config = parse(readFileSync(file, 'utf8'));
  config.capabilities = { auto_detect: false, custom: ['oscilloscope'] };
  config.runners = { codex: { enabled: true, models: ['configured-model'] }, claude: { enabled: false, models: ['off'] } };
  writeFileSync(file, stringify(config));
  const next = await start(['--offline', '--capability', 'scope-1']);
  const worker = next.status.worker;
  assert.deepEqual(worker.detected, []);
  assert.deepEqual(worker.declared, ['oscilloscope', 'scope-1']);
  assert.deepEqual(worker.declared_models, [{ runner: 'codex', model: 'configured-model' }]);
  assert.deepEqual(worker.available_models, []);
  assert.equal(invoke(['start', '--capability', 'another'], 1).code, 'workerBusy');
  assert.ok(!readFileSync(file, 'utf8').includes('another'));
  invoke(['stop']);
  await next.closed;
  assert.equal(invoke(['start', '--capability', 'bad input'], 1).code, 'capability');
});

test('DV-208 · the explicit offline option never launches an optional executable', {skip: process.platform === 'win32'}, async t => {
  const { start, root, invoke } = workerFixture(t);
  const previous = process.env.PATH;
  const marker = join(root, 'called');
  for (const name of ['codex', 'claude', 'gh']) {
    writeFileSync(join(root, name), '#!/bin/sh\necho called >> "' + marker + '"\n', {mode: 0o755});
  }
  process.env.PATH = root + ':' + previous;
  t.after(() => { process.env.PATH = previous; });
  const daemon = await start(['--offline']);
  invoke(['stop']);
  await daemon.closed;
  assert.equal(existsSync(marker), false);
});
