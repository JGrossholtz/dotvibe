import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { message } from './conversation.mjs';
import { draftLab, repository, target, transport } from './draft.mjs';

const effects = lab => lab.calls().filter(call => call === 'push' || call.startsWith('POST'));
const created = ['push', 'POST repos/sample/lab/pulls'];

test('AG-246 · a lost host acknowledgment and worker restart recover one draft without a second write', transport, async t => {
  const lab = await draftLab(t);
  const { workspace, work, remote, git, draft, read } = lab;
  const before = read();
  const targetHead = remote('rev-parse', target);
  const mainHead = remote('rev-parse', 'main');
  const candidate = lab.commit();
  assert.equal(work('rev-parse', candidate + '^'), targetHead);
  const refs = git('show-ref');
  const trees = git('worktree', 'list', '--porcelain');
  const { revision } = draft();
  lab.save({ ...lab.host(), lost: true });
  assert.equal(draft(revision, 1).code, 'draftUncertain');
  assert.equal(read().source.pull_request, null);
  assert.deepEqual(effects(lab), created);
  assert.equal(remote('rev-parse', workspace.branch), candidate);
  assert.deepEqual(lab.host().request, { title: before.title, body: 'Ticket: ' + lab.id, base: target,
    head: workspace.branch, draft: true });
  await lab.restart();
  assert.deepEqual(await lab.open(), workspace);
  const preview = draft();
  assert.equal(preview.status, 'found');
  assert.equal(preview.pull_request, 31);
  assert.equal(read().source.pull_request, null);
  const linked = draft(revision);
  assert.equal(linked.status, 'linked');
  assert.equal(linked.pull_request, 31);
  assert.equal(linked.url, 'https://github.com/' + repository + '/pull/31');
  assert.equal(linked.candidate, candidate);
  const record = join(lab.knowledge, 'tickets', lab.id, 'ticket.md');
  const bytes = readFileSync(record, 'utf8');
  assert.ok(!bytes.includes(lab.root) && !bytes.includes(revision));
  assert.deepEqual(read(), { ...before, source: { ...before.source, pull_request: 31, github_repository: repository,
    github_repository_id: 33 } });
  await lab.restart();
  assert.deepEqual(draft(revision), linked);
  assert.deepEqual(draft(), linked);
  assert.equal(readFileSync(record, 'utf8'), bytes);
  assert.equal(lab.host().pulls.length, 1);
  assert.deepEqual(effects(lab), created);
  assert.equal(remote('rev-parse', target), targetHead);
  assert.equal(remote('rev-parse', 'main'), mainHead);
  assert.equal(git('worktree', 'list', '--porcelain'), trees);
  assert.equal(git('show-ref'), refs);
});

test('DV-246 · simultaneous grants share a single draft and reject unreviewed parameters', transport, async t => {
  const lab = await draftLab(t);
  lab.commit();
  const { revision } = lab.draft();
  const send = (body, key = revision) => lab.daemon().request(lab.route, {
    ...message(body, revision, key), signal: AbortSignal.timeout(20000)
  });
  assert.equal((await send({ base: 'main' })).status, 400);
  assert.equal((await send({}, 'wrong-key')).status, 400);
  assert.deepEqual(effects(lab), []);
  const [first, second] = await Promise.all([send({}), send({})]);
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  const receipt = await first.json();
  assert.equal(receipt.status, 'linked');
  assert.deepEqual(await second.json(), receipt);
  assert.equal(lab.read().source.pull_request, 31);
  assert.deepEqual(effects(lab), created);
});

test('DV-TKT-06 · grant changes and foreign branches stop before a push or draft request', transport, async t => {
  const lab = await draftLab(t);
  const original = lab.commit();
  const { revision } = lab.draft();
  const data = lab.host();
  lab.save({ ...data, account: 777 });
  assert.equal(lab.draft(revision, 1).code, 'draftChanged');
  lab.save({ ...data, repository: { ...data.repository, id: 888 } });
  assert.equal(lab.draft(revision, 1).code, 'draftChanged');
  lab.save(data);
  lab.commit('Second version');
  assert.equal(lab.draft(revision, 1).code, 'draftChanged');
  const latest = lab.draft();
  lab.remote('branch', lab.workspace.branch, 'main');
  assert.equal(lab.draft(latest.revision, 1).code, 'draftConflict');
  assert.equal(lab.remote('rev-parse', lab.workspace.branch), lab.remote('rev-parse', 'main'));
  assert.notEqual(latest.candidate, original);
  assert.deepEqual(effects(lab), []);
  assert.equal(lab.read().source.pull_request, null);
});
