import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { workerFixture } from './daemon.mjs';
import { remoteFixture } from './targets.mjs';

const payload = { type: 'feature', title: 'One saved task', branch: 'release', remote: 'origin', priority: 'P1' };
const send = (body, revision, id = randomUUID()) => ({
  method: 'POST', headers: { 'Content-Type': 'application/json', 'If-Match': '"' + revision + '"', 'Idempotency-Key': id },
  body: JSON.stringify(body)
});

test('DV-209 · a one-use viewer grant can read the board but cannot stop the worker or mint more grants', async t => {
  const { start, invoke } = workerFixture(t);
  const { status, token, closed } = await start(['--offline']);
  const connect = new URL(invoke(['view']).url);
  assert.equal(connect.origin, status.url);
  assert.ok(!connect.href.includes(token));
  const code = new URLSearchParams(connect.hash.slice(1)).get('connect');
  assert.ok(code);
  const exchange = () => fetch(status.url + '/v1/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: status.url }, body: JSON.stringify({ code })
  });
  const result = await exchange();
  assert.equal(result.status, 200);
  const session = await result.json();
  assert.notEqual(session.token, token);
  assert.equal((await exchange()).status, 403);
  const headers = { authorization: 'Bearer ' + session.token };
  const page = await fetch(status.url);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.match(await page.text(), /<title>dotvibe/);
  const notices = await fetch(status.url + '/assets/notices.txt');
  assert.equal(notices.status, 200);
  const licenses = await notices.text();
  for (const name of ['Inter', 'react', 'Lucide']) assert.ok(licenses.includes(name));
  assert.equal((await fetch(status.url + '/v1/board', { headers })).status, 200);
  for (const route of ['/v1/stop', '/v1/view']) {
    assert.equal((await fetch(status.url + route, { headers, method: 'POST' })).status, 403);
  }
  assert.equal((await fetch(status.url + '/v1/board')).status, 403);
  invoke(['stop']);
  await closed;
});

test('DV-209 · reject stale board writes and replay a lost create acknowledgement across a restart', async t => {
  const lab = workerFixture(t);
  remoteFixture(lab);
  const { start, invoke } = lab;
  const first = await start(['--offline']);
  const response = await first.request('/v1/board');
  assert.equal(response.status, 200);
  const board = await response.json();
  assert.equal(board.project.repository, 'button-lab');
  assert.ok(board.targets.some(ref => ref.remote === 'origin' && ref.branch === 'release'));
  assert.ok(board.stages.includes('spec'));
  const id = randomUUID();
  const post = send(payload, board.revision, id);
  const saved = await first.request('/v1/tickets', post);
  assert.equal(saved.status, 201);
  const ticket = await saved.json();
  assert.equal(ticket.priority, 'P1');
  assert.equal((await first.request('/v1/tickets', send(payload, board.revision))).status, 409);
  assert.equal((await first.request('/v1/tickets', send({ ...payload, title: 'different' }, board.revision, id))).status, 409);
  invoke(['stop']);
  await first.closed;
  const next = await start(['--offline']);
  const repeated = await next.request('/v1/tickets', post);
  assert.deepEqual(await repeated.json(), ticket);
  const updated = await (await next.request('/v1/board')).json();
  assert.equal(updated.tickets.length, 1);
  assert.notEqual(board.revision, updated.revision);
  const changed = { ...payload, status: 'approved' };
  assert.equal((await next.request('/v1/tickets', send(changed, updated.revision))).status, 400);
  const denied = await next.request('/v1/tickets/' + ticket.id + '/open', send({}, updated.tickets[0].revision));
  assert.equal((await denied.json()).code, 'unverifiedTarget');
  assert.equal(invoke(['ticket', 'list']).length, 1);
  invoke(['stop']);
  await next.closed;
});
