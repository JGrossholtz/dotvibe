import assert from 'node:assert/strict';
import test from 'node:test';
import { first, planClient, releaseLab } from './backlog.mjs';
import { connectViewer, message } from './conversation.mjs';

const all = view => [...view.urgent, ...view.groups.flatMap(group => group.tickets)];
const ids = plan => all(plan).map(item => item.id);
const mine = '/v1/backlog?assignee=me';
const empty = '/v1/backlog?assignee=unassigned';
const read = async (viewer, path, status = 200) => {
  const response = await viewer(path);
  const data = await response.json();
  assert.equal(response.status, status, JSON.stringify(data));
  return data;
};

test('MT-BLG-005 · project identity selects a shared task and a prototype without a PR in shared order', async t => {
  const lab = releaseLab(t);
  lab.seed();
  lab.edit(lab.early, { assignees: ['local:camille'] });
  lab.edit(lab.late, { assignees: ['local:camille', 'local:julien'] });
  const trial = lab.invoke(['ticket', 'create', '--type', 'prototype', '--title', 'Preview', '--branch', 'main',
    '--assignee', 'local:julien']);
  const daemon = await lab.start(['--offline']);
  const viewer = await connectViewer(lab, daemon);
  const { get, post } = await planClient(daemon);
  await post(await get(), { action: 'make_immediate', id: lab.late });
  const before = await get();
  const board = await read(viewer, '/v1/board');
  assert.equal(board.identity?.local, null);
  assert.equal((await read(viewer, mine, 409)).code, 'missingIdentity');
  const save = message({ local: 'local:julien' }, board.identity.revision);
  assert.equal((await daemon.request('/v1/identity', save)).status, 403);
  const updated = await viewer('/v1/identity', save);
  assert.equal(updated.status, 200);
  const current = await updated.json();
  assert.equal(current.local, 'local:julien');
  assert.deepEqual(await (await viewer('/v1/identity', save)).json(), current);
  const visible = await read(viewer, mine);
  assert.equal(visible.revision, before.revision);
  assert.deepEqual(ids(visible), [lab.late, trial.id]);
  assert.deepEqual(visible.immediate, [lab.late]);
  assert.deepEqual(visible.urgent[0].assignees, ['local:camille', 'local:julien']);
  assert.equal(visible.urgent[0].assignment.source, 'local');
  assert.deepEqual(ids(await read(viewer, empty)), [lab.parent]);
  const stale = message({ local: 'local:camille' }, board.identity.revision);
  assert.equal((await viewer('/v1/identity', stale)).status, 409);
  assert.deepEqual(await get(), before);
  lab.invoke(['stop']);
  await daemon.closed;
  const again = await lab.start(['--offline']);
  const view = await connectViewer(lab, again);
  assert.deepEqual((await read(view, '/v1/board')).identity, current);
  assert.deepEqual(ids(await read(view, mine)), [lab.late, trial.id]);
  const changed = await view('/v1/identity', message({ local: 'local:camille' }, current.revision));
  assert.equal(changed.status, 200);
  const shared = await read(view, mine);
  assert.deepEqual(ids(shared), [lab.late, lab.early]);
  assert.deepEqual(shared.groups.find(g => g.id === first).tickets.map(task => task.id), [lab.early]);
  assert.deepEqual(await (await planClient(again)).get(), before);
  lab.invoke(['stop']);
  await again.closed;
});

test('MT-BLG-006 · neither removing an identity nor an unknown assignment implies a match', async t => {
  const lab = releaseLab(t);
  lab.edit(lab.early, { assignees: ['local:lee'], assignment_source: { kind: 'github_pull_request', number: 17 } });
  lab.edit(lab.late, { assignees: ['local:lee'], selected_worker: 'local:other' });
  const daemon = await lab.start(['--offline']);
  const viewer = await connectViewer(lab, daemon);
  const board = await read(viewer, '/v1/board');
  assert.ok(board.identity?.revision);
  for (const local of ['github:136', 'worker:lee', '', 'local:', 'local:lee\n', 42]) {
    assert.equal((await viewer('/v1/identity', message({ local }, board.identity.revision))).status, 400);
  }
  const saved = await viewer('/v1/identity', message({ local: 'local:lee' }, board.identity.revision));
  assert.equal(saved.status, 200);
  const current = await saved.json();
  assert.deepEqual(ids(await read(viewer, mine)), [lab.late]);
  assert.deepEqual(ids(await read(viewer, empty)), [lab.parent]);
  const item = (await read(viewer, '/v1/board')).tickets.find(t => t.id === lab.early);
  assert.equal(item.assignment.known, false);
  assert.equal(item.assignment.stale, true);
  assert.equal(item.assignment.source, 'github_pull_request');
  assert.deepEqual(item.assignees, []);
  assert.equal((await viewer('/v1/identity', message({ local: null }, current.revision))).status, 200);
  assert.equal((await read(viewer, mine, 409)).code, 'missingIdentity');
  assert.deepEqual((await read(viewer, '/v1/board')).tickets.filter(t => t.assignment.mine), []);
  lab.invoke(['stop']);
  await daemon.closed;
});
