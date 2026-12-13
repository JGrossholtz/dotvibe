import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { first, second, planClient, releaseLab } from './backlog.mjs';
import { cli, command } from './helpers.mjs';

const place = (id, target_version, options) => ({ action: 'move_ticket', id, target_version, ...options });

test('AG-231 · retain a child, a PR, a prior decision and the same manual order through a clean Git clone', async t => {
  const lab = releaseLab(t);
  lab.seed();
  const old = { from: null, to: first, actor: 'local:lee', reason: 'Initial scope', at: '2026-04-04T14:00:00Z' };
  lab.edit(lab.early, { target_history: [old] });
  lab.invoke(['ticket', 'comment', lab.early, '--offline', '--text', 'Keep the paper setting']);
  const before = lab.invoke(['ticket', 'show', lab.early]);
  const release = 'releases/' + second + '.yaml';
  lab.save(release, { ...lab.read(release), suggested_branch: 'release/2.2' });
  lab.git('add', '.vibe');
  lab.git('commit', '-qm', 'Fixture');
  const refs = lab.git('show-ref');
  const daemon = await lab.start(['--offline']);
  const { get, post } = await planClient(daemon);
  const a = await get();
  await post(a, place(lab.late, first, { before: lab.early }));
  const b = await get();
  assert.deepEqual(b.groups[0].tickets.map(task => [task.id, task.priority, task.rank]),
    [[lab.parent, 'P2', 100], [lab.late, 'P2', 200], [lab.early, 'P1', 300]]);
  assert.equal((await post(a, place(lab.early, first, { after: lab.late }), 409)).code, 'stalePlan');
  const reason = 'Review the print dialog first';
  const move = place(lab.early, second, { reason });
  const result = await post(b, move, 200, 'defer-child');
  assert.deepEqual(await post(b, move, 200, 'defer-child'), result);
  const c = await get();
  const [epic, dependent] = c.groups[0].tickets;
  assert.deepEqual(epic.split, [{ id: lab.early, target_version: second }]);
  assert.deepEqual(dependent.later_dependencies, [lab.early]);
  const moved = c.groups[1].tickets[0];
  assert.ok(moved.branch_warning);
  const { target_history, ...updated } = lab.invoke(['ticket', 'show', lab.early]);
  const { target_history: previousHistory, ...original } = before;
  assert.deepEqual(previousHistory, [old]);
  assert.deepEqual(updated, { ...original, target_version: second });
  assert.equal(target_history.length, 2);
  assert.deepEqual(target_history[0], old);
  assert.deepEqual(target_history[1], { from: first, to: second, reason, actor: 'agent:cli', at: target_history[1].at });
  assert.equal(new Date(target_history[1].at).toISOString(), target_history[1].at);
  const plan = lab.read('planning/backlog.yaml');
  assert.equal(plan.ranks[lab.early], 100);
  assert.equal(lab.git('show-ref'), refs);
  assert.deepEqual(lab.git('diff', '--name-only').split('\n'), ['.vibe/planning/backlog.yaml', '.vibe/tickets/' + lab.early + '/ticket.md']);
  lab.invoke(['stop']);
  await daemon.closed;
  lab.git('commit', '-qam', 'Retarget one child');
  const clone = join(lab.root, 'checkout');
  lab.git('clone', '--quiet', '--no-local', '.', clone);
  const show = command(clone, process.execPath, [cli, 'backlog', 'show', '--json', '--home', join(lab.root, 'other')]);
  assert.deepEqual(JSON.parse(show.stdout), c);
  assert.equal(command(clone, 'git', ['status', '--porcelain']).stdout, '');
});

test('DV-231 · require a reason and a valid destination anchor, including when moving to Unscheduled', async t => {
  const lab = releaseLab(t);
  lab.seed();
  const daemon = await lab.start(['--offline']);
  const { get, post } = await planClient(daemon);
  const a = await get();
  for (const bad of [place(lab.early, second), place(lab.early, null, { reason: '   ' }),
    place(lab.early, 'unknown', { reason: 'Later' }), place(lab.early, first, { after: lab.early }),
    place(lab.early, second, { before: lab.late, reason: 'Later' }),
    place(lab.early, second, { target_branch: 'test', reason: 'Later' })]) {
    await post(a, bad, 400);
  }
  assert.deepEqual(await get(), a);
  await post(a, place(lab.early, null, { reason: 'Investigate paper size' }));
  const b = await get();
  await post(b, place(lab.late, null, { reason: 'Follow prerequisite', before: lab.early }));
  const result = (await get()).groups[2].tickets;
  assert.deepEqual(result.map(task => [task.id, task.rank]), [[lab.late, 100], [lab.early, 200]]);
  assert.equal(result[1].target_history[0].to, null);
  assert.equal(result[1].source.pull_request, 17);
  lab.invoke(['stop']);
  await daemon.closed;
});

test('DV-231 · freeze both sides of a candidate and block ticket creation into a published selection', async t => {
  const lab = releaseLab(t);
  lab.seed();
  const file = 'releases/' + second + '.yaml';
  lab.save(file, { ...lab.read(file), state: 'candidate' });
  lab.edit(lab.late, { target_version: second });
  const daemon = await lab.start(['--offline']);
  const { get, post } = await planClient(daemon);
  const a = await get();
  for (const move of [place(lab.early, second), place(lab.late, first), place(lab.late, null)]) {
    assert.equal((await post(a, { ...move, reason: 'Reschedule' }, 409)).code, 'frozenVersion');
  }
  assert.deepEqual(await get(), a);
  const create = ['ticket', 'create', '--title', 'Extra', '--branch', 'main', '--type', 'feature', '--target-version', second];
  assert.equal(lab.invoke(create, 1).code, 'frozenVersion');
  lab.save(file, { ...lab.read(file), state: 'planned' });
  mkdirSync(lab.path('releases', second));
  const manifest = lab.path('releases', second, 'manifest.yaml');
  writeFileSync(manifest, 'state: published\n');
  assert.equal(lab.invoke(create, 1).code, 'frozenVersion');
  assert.equal(readFileSync(manifest, 'utf8'), 'state: published\n');
  assert.equal(lab.invoke(['ticket', 'list']).length, 3);
  lab.invoke(['stop']);
  await daemon.closed;
});

test('DV-231 · invalid target history cannot break a viewer or become part of a new deferral', t => {
  const lab = releaseLab(t);
  lab.seed();
  const valid = { from: null, to: first, actor: 'local:lee', reason: 'Planning', at: '2027-01-03T08:30:00Z' };
  for (const bad of [false, [{ ...valid, at: 'yesterday' }], [{ ...valid, from: {} }], [{ ...valid, reason: 7 }]]) {
    lab.edit(lab.early, { target_history: bad });
    assert.equal(lab.invoke(['ticket', 'show', lab.early], 1).code, 'invalidTicket');
  }
});
