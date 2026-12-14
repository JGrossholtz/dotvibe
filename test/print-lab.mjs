import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
import { cli, command } from './helpers.mjs';

export const post = (body, revision, key = randomUUID()) => ({
  method: 'POST', headers: { 'Content-Type': 'application/json', 'If-Match': '"' + revision + '"', 'Idempotency-Key': key },
  body: JSON.stringify(body)
});

export async function printLab(t, { nested = false, agents } = {}) {
  const temp = mkdtempSync(join(tmpdir(), 'print lab '));
  const root = join(temp, 'fresh');
  const repo = join(root, 'project');
  const home = join(root, 'worker');
  const git = (dir, ...args) => command(dir, 'git', args).stdout.trimEnd();
  if (nested) git(temp, 'init', '-b', 'main');
  const args = ['--home', root, '--json'];
  const invoke = (...options) => JSON.parse(command(temp, process.execPath, [cli, 'lab', ...options, ...args]).stdout);
  const ordinary = () => JSON.parse(command(temp, process.execPath, [cli, 'view', '--home', home, '--json']).stdout).url;
  const link = () => invoke('view').url;
  async function connect(url) {
    const { origin, hash } = new URL(url);
    const code = new URLSearchParams(hash.slice(1)).get('connect');
    const login = await fetch(origin + '/v1/session', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }) });
    assert.equal(login.status, 200);
    const { token } = await login.json();
    return (path, init = {}) => fetch(origin + '/v1/' + path, { ...init,
      signal: AbortSignal.timeout(15000), headers: { ...init.headers, authorization: 'Bearer ' + token } });
  }
  let child, closed, client;
  async function start() {
    child = spawn(process.execPath, [cli, 'lab', ...(agents ? ['--agents', agents] : []), ...args], { cwd: temp, stdio: ['ignore', 'pipe', 'pipe'] });
    closed = once(child, 'close');
    let errors = '';
    child.stderr.on('data', data => { errors += data; });
    const output = createInterface({ input: child.stdout });
    const line = await Promise.race([
      once(output, 'line', { signal: AbortSignal.timeout(15000) }).then(([value]) => value),
      closed.then(() => { throw Error('Print project did not start. ' + errors); })
    ]);
    client = await connect(JSON.parse(line).url);
  }
  async function stop() {
    if (child?.exitCode === null && !child.signalCode) child.kill();
    await closed;
  }
  t.after(async () => { await stop(); rmSync(temp, { recursive: true, force: true }); });
  await start();
  const request = (...a) => client(...a);
  const get = async path => {
    const response = await request(path);
    const value = await response.json();
    assert.equal(response.status, 200, JSON.stringify(value));
    return value;
  };
  const board = () => get('board');
  const first = (await board()).tickets[0];
  const ticket = id => {
    const route = 'tickets/' + id + '/workflow-run';
    const view = () => get(route);
    const send = async (action, data = {}, revision, key) => {
      const current = revision ?? (await view()).revision;
      const response = await request(route, post({ action, ...data }, current, key));
      const result = await response.json();
      assert.equal(response.status, 200, JSON.stringify(result));
      return view();
    };
    return { id, route, view, send };
  };
  return { root, repo, home, git, link, connect, ordinary, board, get, request, ticket, ...ticket(first.id),
    restart: async () => { await stop(); await start(); },
    interrupt: async () => { child.kill('SIGKILL'); await closed; await start(); } };
}

export async function toDesign(lab, exercise = 'standard', text = 'A5, 10 mm') {
  await lab.send('start', { exercise });
  await lab.send('discuss');
  await lab.send('message', { text });
  return lab.send('approveSpec');
}

export async function waitForStage(lab, target, timeout = 20000, currentOnly = false) {
  const until = Date.now() + timeout;
  do {
    const view = await lab.view();
    if (view.stage === target || (!currentOnly && view.run?.history.some(entry => entry.stage === target))) return view;
    assert.ok(!view.run?.blocked, JSON.stringify(view.run?.blocked));
    await new Promise(resolve => setTimeout(resolve, 75));
  } while (Date.now() < until);
  assert.fail('Timed out waiting for stage ' + target);
}

export async function newTicket(lab, title, description) {
  const result = await lab.request('tickets', post({ title, description, type: 'feature', priority: 'P0', branch: 'main' }, (await lab.board()).revision));
  assert.equal(result.status, 201);
  return lab.ticket((await result.json()).id);
}

/** Simulate a separate owner decision only in disposable test projects. */
export async function acceptForMerge(lab) {
  const view = lab.until
    ? await lab.until(v => v.stage === 'human_validation' && !v.run.live.pending)
    : await waitForStage(lab, 'human_validation', 20000, true);
  assert.ok(view.run.showcase.steps.length && view.demonstration.after);
  const accepted = await lab.send('validate', {}, view.revision);
  assert.equal(accepted.stage, 'merge');
  return accepted;
}
