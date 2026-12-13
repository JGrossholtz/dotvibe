import assert from 'node:assert/strict';
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import test from 'node:test';
import { first, second, planClient, releaseLab } from './backlog.mjs';

const version = { action: 'create_version', id: first, name: '2.1', description: 'Export design',
  suggested_branch: 'release/2.1', owner: 'local:lee', milestone: '42', target_date: '2027-03-01' };

test('DV-231 · create, rename and order releases across restarts without changing a Git target', async t => {
  const lab = releaseLab(t);
  const old = lab.invoke(['ticket', 'show', lab.early]);
  const daemon = await lab.start(['--offline']);
  const { get, post } = await planClient(daemon);
  const start = await get();
  const saved = await post(start, version, 200, 'first');
  assert.equal(saved.id, first);
  const a = await get();
  assert.equal(a.groups[0].version.milestone, '42');
  const next = { ...version, id: second, name: '2.2' };
  const conflict = await post(start, next, 409);
  assert.equal(conflict.code, 'stalePlan');
  assert.deepEqual(conflict.current, a);
  assert.equal((await post(a, next, 409, 'first')).code, 'requestConflict');
  await post(a, next);
  await post(await get(), { action: 'edit_version', id: first, name: '2.1 stable' });
  await post(await get(), { action: 'order_version', id: second, before: first });
  const result = await get();
  assert.deepEqual(result.groups.map(v => v.id), [second, first, null]);
  const renamed = result.groups[1].version;
  assert.equal(renamed.name, '2.1 stable');
  for (const key of ['description', 'suggested_branch', 'owner', 'milestone', 'target_date']) {
    assert.equal(renamed[key], version[key]);
  }
  assert.deepEqual(lab.read('planning/backlog.yaml').version_order, [second, first, null]);
  assert.deepEqual(lab.invoke(['ticket', 'show', lab.early]), old);
  lab.invoke(['stop']);
  await daemon.closed;
  const again = await lab.start(['--offline']);
  const client = await planClient(again);
  assert.deepEqual(await client.post(start, version, 200, 'first'), saved);
  assert.deepEqual(await client.get(), result);
  lab.invoke(['stop']);
  await again.closed;
});

test('DV-231 · reject unsafe inputs, incomplete orders, frozen edits and cancellation with outstanding work', async t => {
  const lab = releaseLab(t);
  lab.seed();
  const daemon = await lab.start(['--offline']);
  const { get, post } = await planClient(daemon);
  const start = await get();
  for (const request of [{ ...version, id: '../secret' }, { ...version, id: 'VER-C', name: ' ' },
    { ...version, id: 'VER-C', state: 'published' }, { ...version, id: 'VER-C', target_date: '2027-02-29' },
    { action: 'edit_version', id: first, tickets: [] }, { action: 'order_version', id: second },
    { action: 'order_version', id: second, after: 'missing' }, { action: 'order_version', id: first, after: first }]) {
    await post(start, request, 400);
  }
  assert.equal((await post(start, version, 409)).code, 'versionExists');
  assert.deepEqual(await get(), start);
  await post(start, { action: 'edit_version', id: first, state: 'preparing' });
  assert.equal((await post(await get(), { action: 'edit_version', id: first, state: 'canceled' }, 409)).code, 'frozenVersion');
  const manifest = lab.path('releases', second, 'manifest.yaml');
  mkdirSync(lab.path('releases', second));
  writeFileSync(manifest, 'published: true\n');
  const frozen = await get();
  assert.equal(frozen.groups[1].version.frozen, true);
  await post(frozen, { action: 'order_version', id: second, before: first }, 409);
  await post(frozen, { action: 'edit_version', id: second, name: 'Overwrite' }, 409);
  assert.deepEqual(await get(), frozen);
  assert.equal(readFileSync(manifest, 'utf8'), 'published: true\n');
  assert.equal(existsSync(lab.path('secret.yaml')), false);
  lab.invoke(['stop']);
  await daemon.closed;
});

test('DV-231 · recover the same version receipt on restart when the final acknowledgment fails', async t => {
  const lab = releaseLab(t);
  const daemon = await lab.start(['--offline']);
  const { get, post } = await planClient(daemon);
  const start = await get();
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  db.exec("CREATE TRIGGER lose_receipt BEFORE INSERT ON commands WHEN NEW.id = 'interrupted' BEGIN SELECT RAISE(FAIL,'interrupted'); END");
  await post(start, version, 409, 'interrupted');
  assert.equal(lab.read('releases/' + first + '.yaml').name, version.name);
  daemon.child.kill('SIGKILL');
  await daemon.closed;
  db.exec('DROP TRIGGER lose_receipt');
  db.close();
  const again = await lab.start(['--offline']);
  const retry = await planClient(again);
  assert.equal((await retry.post(start, version, 200, 'interrupted')).id, first);
  assert.equal(lab.read('planning/backlog.yaml').revision, 1);
  assert.deepEqual((await retry.get()).groups.map(g => g.id), [first, null]);
  lab.invoke(['stop']);
  await again.closed;
});

test('DV-231 · withhold an interrupted move while a competing file edit needs reconciliation', async t => {
  const lab = releaseLab(t);
  lab.seed();
  const daemon = await lab.start(['--offline']);
  const { get, post } = await planClient(daemon);
  const a = await get();
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  const file = lab.path('planning/backlog.yaml');
  const before = readFileSync(file, 'utf8');
  db.exec("CREATE TRIGGER stop_ack BEFORE INSERT ON commands BEGIN SELECT RAISE(FAIL,'interrupted'); END");
  const move = { action: 'move_ticket', id: lab.early, target_version: second, reason: 'Verify availability' };
  await post(a, move, 409, 'lost-ack');
  db.exec('DROP TRIGGER stop_ack');
  db.close();
  // Recreate a partial export and an unrelated manual change on its remaining path.
  writeFileSync(file, before + '# Concurrent edit\n');
  for (const endpoint of ['backlog', 'board']) {
    const response = await daemon.request('/v1/' + endpoint);
    assert.equal(response.status, 409);
    assert.equal((await response.json()).code, 'uncertainCommand');
    assert.equal(readFileSync(file, 'utf8'), before + '# Concurrent edit\n');
  }
  writeFileSync(file, before);
  const restored = await get();
  assert.equal(restored.groups[1].tickets[0].target_history.length, 1);
  assert.equal(lab.read('planning/backlog.yaml').ranks[lab.early], 100);
  await post(a, move, 200, 'lost-ack');
  assert.deepEqual(await get(), restored);
  lab.invoke(['stop']);
  await daemon.closed;
});
