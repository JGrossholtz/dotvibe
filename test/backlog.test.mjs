import assert from 'node:assert/strict';
import test from 'node:test';
import { first, second, planClient, releaseLab } from './backlog.mjs';

test('DV-231 · open an existing release plan from CLI and HTTP without mutating it', async t => {
  const lab = releaseLab(t);
  lab.seed();
  lab.edit(lab.early, { target_version: second });
  const before = lab.git('status', '--porcelain', '-uall');
  const plan = lab.invoke(['backlog', 'show']);
  assert.deepEqual(plan.groups.map(group => group.id), [first, second, null]);
  const [a, b, empty] = plan.groups;
  assert.equal(a.version.name, '2.1');
  assert.equal(b.version.description, 'Print');
  assert.deepEqual(a.tickets.map(task => [task.id, task.rank]), [[lab.parent, 100], [lab.late, 300]]);
  assert.deepEqual(a.tickets[0].split, [{ id: lab.early, target_version: second }]);
  assert.deepEqual(a.tickets[1].later_dependencies, [lab.early]);
  assert.equal(b.tickets[0].source.pull_request, 17);
  assert.deepEqual(empty.tickets, []);
  const daemon = await lab.start(['--offline']);
  assert.deepEqual(await (await planClient(daemon)).get(), plan);
  lab.invoke(['stop']);
  await daemon.closed;
  assert.equal(lab.git('status', '--porcelain', '-uall'), before);
});

test('DV-231 · preserve unlinked groups, resolve ties by ID and reject corrupt planning records', t => {
  const lab = releaseLab(t);
  const [orphan, empty] = lab.invoke(['backlog', 'show']).groups;
  assert.equal(orphan.id, first);
  assert.equal(orphan.version, null);
  assert.equal(empty.id, null);
  lab.seed();
  const file = 'planning/backlog.yaml';
  const plan = lab.read(file);
  plan.ranks[lab.early] = 300;
  lab.save(file, plan);
  const group = lab.invoke(['backlog', 'show']).groups[0];
  assert.deepEqual(group.tickets.slice(1).map(task => task.id), [lab.late, lab.early].sort());
  for (const changes of [{ version_order: [first, first, null] }, { ranks: { [lab.parent]: 'top' } },
    { version_order: [second, '../elsewhere'] }, { immediate: [lab.early, lab.early] }]) {
    lab.save(file, { ...plan, ...changes });
    assert.equal(lab.invoke(['backlog', 'show'], 1).code, 'invalidBacklog');
  }
});
