import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { releaseLab } from './backlog.mjs';
import { connectViewer, message } from './conversation.mjs';

const stub = { skip: process.platform === 'win32' && 'The executable fixture uses a POSIX shebang.' };
function linked(t) {
  const lab = releaseLab(t);
  const state = join(lab.root, 'state.json'), log = join(lab.root, 'log');
  const save = (user, assignees, extras = {}) => writeFileSync(state, JSON.stringify({ user, assignees, ...extras }));
  writeFileSync(join(lab.root, 'gh'), `#!/usr/bin/env node
const fs = require('node:fs');
const { user, assignees, error, wrong, kind } = JSON.parse(fs.readFileSync(process.env.TEST_STATE));
const args = process.argv.slice(2);
if (args[0] === '--version') { console.log('gh version 2.92.0'); process.exit(0); }
fs.appendFileSync(process.env.TEST_LOG, JSON.stringify(args) + '\\n');
if (error) { console.error('private diagnostic'); process.exit(1); }
const resource = args[5];
const number = Number(resource.split('/').pop());
console.log(JSON.stringify(resource === 'user' ? user : { number, is_pr: kind ?? number === 17, assignees,
  repository_url: 'https://api.github.com/repos/' + (wrong ?? 'sample/lab') }));
`, { mode: 0o700 });
  const calls = () => existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line)) : [];
  const env = { PATH: lab.root + delimiter + process.env.PATH, HOME: lab.root, TEST_LOG: log, TEST_STATE: state };
  const open = async (options = []) => {
    const daemon = await lab.start(options, env);
    const viewer = await connectViewer(lab, daemon);
    const board = async () => (await viewer('/v1/board')).json();
    const card = async id => (await board()).tickets.find(t => t.id === id);
    const refresh = (item, key, caller = viewer) => caller('/v1/tickets/' + item.id + '/assignments/refresh',
      message({}, item.assignment.revision, key));
    const close = async () => { lab.invoke(['stop']); await daemon.closed; };
    return { viewer, board, card, refresh, close, daemon };
  };
  lab.git('remote', 'add', 'origin', 'git@github.com:sample/lab.git');
  for (const [id, kind, number] of [[lab.early, 'github_pull_request', 17], [lab.late, 'github_issue', 5]]) {
    const ticket = lab.invoke(['ticket', 'show', id]);
    lab.edit(id, { assignees: ['local:lee'], source: { ...ticket.source, remote: 'origin' }, assignment_source: { kind, number } });
  }
  save(18, [7, 18]);
  return { ...lab, open, calls, save };
}

test('MT-BLG-006 · linked assignments use authenticated numeric IDs, survive offline and never contact a changed remote', stub, async t => {
  const lab = linked(t);
  const before = lab.invoke(['ticket', 'show', lab.early]);
  const { card, refresh, close, daemon, viewer, board } = await lab.open();
  const ticket = await card(lab.early);
  assert.deepEqual(lab.calls(), []);
  assert.equal(ticket.assignment.repository, 'sample/lab');
  assert.equal((await refresh(ticket, 'test', daemon.request)).status, 403);
  const result = await refresh(ticket, 'sync');
  assert.equal(result.status, 200);
  const current = await result.json();
  assert.deepEqual(current.assignees, ['github:7', 'github:18']);
  assert.equal(current.assignment.mine, true);
  assert.equal(current.assignment.stale, false);
  assert.ok(Number.isFinite(Date.parse(current.assignment.checked_at)));
  assert.deepEqual(await (await refresh(ticket, 'sync')).json(), current);
  assert.deepEqual(lab.calls().map(args => args[5]), ['user', 'repos/sample/lab/issues/17', 'user']);
  assert.ok(lab.calls().every(args => args.slice(0, 5).join(' ') === 'api --hostname github.com --method GET' && args[6] === '--jq'));
  assert.equal((await board()).identity.github, 'github:18');
  assert.equal((await refresh(ticket)).status, 409);
  const mine = async () => (await (await viewer('/v1/backlog?assignee=me')).json()).groups.flatMap(g => g.tickets.map(t => t.id));
  assert.deepEqual(await mine(), [lab.early]);
  lab.save(57, [57]);
  assert.equal((await refresh(await card(lab.late))).status, 200);
  assert.equal((await board()).identity.github, 'github:57');
  assert.deepEqual(await mine(), [lab.late]);
  assert.equal((await card(lab.early)).assignment.stale, true);
  assert.deepEqual(lab.invoke(['ticket', 'show', lab.early]), before);
  await close();
  const offline = await lab.open(['--offline']);
  const cached = await offline.card(lab.late);
  assert.equal(cached.assignment.stale, true);
  assert.deepEqual(cached.assignees, ['github:57']);
  assert.equal(cached.assignment.mine, true);
  assert.equal((await offline.refresh(cached)).status, 409);
  lab.git('remote', 'set-url', 'origin', 'https://github.com/sample/other.git');
  const changed = await offline.card(lab.late);
  assert.equal(changed.assignment.known, false);
  assert.deepEqual(changed.assignees, []);
  assert.equal(lab.calls().length, 6);
  await offline.close();
});

test('DV-232 · mismatched GitHub replies leave the previous snapshot stale and hide private diagnostics', stub, async t => {
  const lab = linked(t);
  const { card, refresh, close } = await lab.open();
  assert.equal((await refresh(await card(lab.early))).status, 200);
  const previous = await card(lab.early);
  for (const bad of [{ error: true }, { wrong: 'unexpected/project' }, { kind: false }, { assignees: ['local:lee'] }]) {
    lab.save(18, [12], bad);
    const result = await refresh(await card(lab.early));
    assert.equal(result.status, 409);
    assert.doesNotMatch(await result.text(), /private diagnostic/);
    const check = await card(lab.early);
    assert.equal(check.assignment.stale, true);
    assert.equal(check.assignment.checked_at, previous.assignment.checked_at);
    assert.deepEqual(check.assignees, previous.assignees);
  }
  const last = await card(lab.early);
  const before = lab.calls().length;
  lab.git('remote', 'set-url', 'origin', 'https://github.com/some/other.git');
  assert.equal((await refresh(last)).status, 409);
  lab.git('remote', 'set-url', 'origin', 'https://not-github.example/sample/lab.git');
  assert.equal((await refresh(await card(lab.early))).status, 409);
  assert.equal(lab.calls().length, before);
  await close();
});
