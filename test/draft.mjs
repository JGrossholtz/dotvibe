import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { workerFixture } from './daemon.mjs';
import { message } from './conversation.mjs';

export const transport = { skip: process.platform === 'win32' && 'The Git transport fixture uses POSIX executables.' };
export const target = 'release/2.1';
export const repository = 'sample/lab';

export async function draftLab(t, type = 'feature') {
  const lab = workerFixture(t);
  const { root, git, invoke } = lab;
  const bare = join(root, 'bare.git');
  git('clone', '--bare', '--local', '.', bare);
  const remote = (...args) => git('--git-dir=' + bare, ...args);
  remote('branch', target, 'trial');
  git('remote', 'add', 'origin', bare);
  git('fetch', '-q', 'origin');
  git('remote', 'set-url', 'origin', 'git@github.com:' + repository + '.git');
  const log = join(root, 'requests');
  const state = join(root, 'host.json');
  const host = () => JSON.parse(readFileSync(state, 'utf8'));
  const save = data => writeFileSync(state, JSON.stringify(data));
  save({ account: 64, repository: { id: 33, full_name: repository }, pulls: [] });
  const calls = () => existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : [];
  // Only serve the disposable bare repository. Never evaluate a client-supplied shell command.
  writeFileSync(join(root, 'ssh'), `#!/bin/sh
for last do :; done
case "$last" in
  "git-upload-pack 'sample/lab.git'") echo fetch >> "$TEST_LOG"; exec git-upload-pack "$TEST_BARE" ;;
  "git-receive-pack 'sample/lab.git'")
    echo push >> "$TEST_LOG"
    if test -f "$TEST_RACE"; then git --git-dir="$TEST_BARE" branch "$(cat "$TEST_RACE")" main || exit 98; fi
    exec git-receive-pack "$TEST_BARE" ;;
  *) exit 99 ;;
esac
`, { mode: 0o700 });
  writeFileSync(join(root, 'gh'), `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
if (args[0] === '--version') { console.log('gh version 2.92.0'); process.exit(0); }
if (args.slice(0, 4).join(' ') === 'api --hostname github.com graphql') {
  if (args.slice(6).join(' ') !== '-f owner=sample -f name=lab -F number=31' || args[4] !== '-f'
      || !args[5].startsWith('query=query ') || /mutation|email|body|login|detailsUrl/i.test(args[5])) process.exit(96);
  for (const field of ['latestOpinionatedReviews', 'requiredStatusChecks', 'isRequired', 'mergeStateStatus',
    'headRefOid', 'headRepository', 'checkSuite', 'statusCheckRollup', 'creator', 'hasNextPage']) {
    if (!args[5].includes(field)) process.exit(97);
  }
  const state = JSON.parse(fs.readFileSync(process.env.TEST_STATE));
  fs.appendFileSync(process.env.TEST_LOG, 'query review\\n');
  if (state.offline) process.exit(95);
  if (state.delay) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, state.delay);
  console.log(JSON.stringify(state.graph));
  process.exit(0);
}
if (args.slice(0, 4).join(' ') !== 'api --hostname github.com --method') process.exit(90);
const [, , , , method, resource] = args;
const data = JSON.parse(fs.readFileSync(process.env.TEST_STATE));
fs.appendFileSync(process.env.TEST_LOG, method + ' ' + resource + '\\n');
if (data.offline) { console.error('private host error'); process.exit(1); }
const out = value => console.log(JSON.stringify(value));
if (method === 'GET' && resource === 'user') out(data.account);
else if (method === 'GET' && resource === 'repos/sample/lab') out(data.repository);
else if (method === 'GET' && resource.startsWith('repos/sample/lab/pulls?')) {
  const query = new URLSearchParams(resource.split('?')[1]);
  if (query.get('state') !== 'all' || !query.get('head')?.startsWith('sample:dotvibe/')) process.exit(92);
  if (data.drop) {
    require('node:child_process').execFileSync('git', ['--git-dir=' + process.env.TEST_BARE,
      'update-ref', '-d', 'refs/heads/' + data.drop]);
    delete data.drop;
    fs.writeFileSync(process.env.TEST_STATE, JSON.stringify(data));
  }
  if (data.replace && fs.readFileSync(process.env.TEST_LOG, 'utf8').includes('push')) {
    data.repository.id = 89;
    fs.writeFileSync(process.env.TEST_STATE, JSON.stringify(data));
  }
  out(data.hide ? [] : data.pulls);
} else if (method === 'POST' && resource === 'repos/sample/lab/pulls') {
  if (args.slice(6).join(' ') !== '--input - --jq .number') process.exit(93);
  const body = JSON.parse(fs.readFileSync(0, 'utf8'));
  const git = ref => require('node:child_process').execFileSync('git', ['--git-dir=' + process.env.TEST_BARE,
    'rev-parse', 'refs/heads/' + ref], { encoding: 'utf8' }).trim();
  const link = ref => ({ ref, sha: git(ref), repository_id: data.repository.id });
  const pr = { number: 31 + data.pulls.length, state: 'open', draft: body.draft, body: body.body,
    head: link(body.head), base: link(body.base) };
  data.request = body;
  data.pulls.push(pr);
  fs.writeFileSync(process.env.TEST_STATE, JSON.stringify(data));
  if (data.lost) process.exit(95);
  if (data.hold) fs.writeFileSync(process.env.TEST_HELD, 'accepted');
  if (data.hold) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2300);
  out(pr.number);
} else process.exit(91);
`, { mode: 0o700 });
  const env = { ...process.env, PATH: root + delimiter + process.env.PATH, HOME: root,
    TEST_LOG: log, TEST_BARE: bare, TEST_STATE: state, TEST_RACE: join(root, 'race'), TEST_HELD: join(root, 'held') };
  const task = invoke(['ticket', 'create', '--type', type, '--priority', 'P1', '--remote', 'origin',
    '--branch', target, '--title', 'Prepare release notes', '--description', 'Private text remains local.']);
  const id = task.id;
  const url = '/v1/tickets/' + id;
  let daemon = await lab.start([], env);
  const open = async () => {
    // Synchronous Git and CLI calls can outlive an idle HTTP connection in the test process.
    const board = await (await daemon.request('/v1/board', { headers: { connection: 'close' } })).json();
    const command = message({}, board.tickets.find(t => t.id === id).revision);
    const response = await daemon.request(url + '/open', {
      ...command, headers: { ...command.headers, connection: 'close' }
    });
    const data = await response.json();
    assert.equal(response.status, 200, JSON.stringify(data));
    return data;
  };
  const workspace = await open();
  const work = (...args) => git('-C', workspace.path, ...args);
  const commit = (text = 'First version') => {
    writeFileSync(join(workspace.path, 'notes.txt'), text);
    work('add', 'notes.txt');
    work('commit', '-qm', 'Write notes', '-m', 'Ticket: ' + id);
    return work('rev-parse', 'HEAD');
  };
  const restart = async (options = []) => {
    daemon.child.kill('SIGKILL');
    await daemon.closed;
    daemon = await lab.start(options, env);
  };
  const read = () => invoke(['ticket', 'show', id]);
  const draft = (grant, status = 0) => invoke(['ticket', 'draft-pr', id, ...(grant ? ['--authorize', grant] : [])], status);
  return { ...lab, workspace, work, remote, id, open, commit, draft, read, calls, host, save, restart,
    daemon: () => daemon, route: url + '/draft-pr' };
}
