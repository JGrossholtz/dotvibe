import assert from 'node:assert/strict';
import { hash, randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { parse, stringify } from 'yaml';
import { workerFixture } from './daemon.mjs';
import { feature } from './conversation.mjs';
import { developer, draftFiles, policy, publisher } from './publication.mjs';

test('AG-216 · compare policy and profile changes before publishing only for new tickets', async t => {
  const lab = workerFixture(t);
  const { id } = feature(lab);
  lab.invoke(['ticket', 'open', id]);
  const opened = lab.git('show-ref');
  const daemon = await lab.start(['--offline']);
  const p = await publisher(lab, daemon);
  const old = p.read('tickets/' + id + '/ticket.md');
  const before = lab.invoke(['workflow', 'show', '--ticket', id]);
  assert.equal(before.revision, 'standard-sdd@4');
  p.instructions();
  const draft = await p.edit(policy);
  assert.equal(draft.workflow.registry_revision, before.registry_revision);
  const initial = await p.preview();
  assert.equal(initial.from.registry, 2);
  assert.equal(initial.to.registry, 2);
  assert.deepEqual(initial.stages, ['fix']);
  assert.deepEqual(initial.profiles, []);
  assert.match(initial.workflow_patch, /-\s+session_policy: resume_if_compatible/);
  assert.match(initial.workflow_patch, /\+\s+session_policy: fresh/);
  await p.edit(developer);
  const preview = await p.preview();
  assert.equal(preview.from.revision, 'standard-sdd@4');
  assert.equal(preview.to.revision, 'standard-sdd@5');
  assert.equal(preview.to.registry, 3);
  assert.deepEqual(preview.stages, ['dev', 'fix']);
  assert.deepEqual(preview.profiles.map(change => change.id), ['developer']);
  assert.equal(preview.profiles[0].before.instructions, 'agents/dev.agent.md');
  assert.equal(preview.profiles[0].after.instruction_digest, hash('sha256', p.read(developer.instructions)));
  assert.match(preview.registry_patch, /print\.agent\.md/);
  assert.deepEqual(lab.invoke(['workflow', 'show']), before);
  assert.equal((await p.publish(initial, randomUUID(), 409)).code, 'concurrentEdit');
  await p.publish(preview, randomUUID(), 403, daemon.request);
  await p.publish(preview, randomUUID(), 400, p.viewer, { action: 'publish', actor: 'local:owner' });
  assert.deepEqual(await p.preview(), preview);
  const key = randomUUID();
  const receipt = await p.publish(preview, key);
  assert.equal(receipt.actor, 'local:owner');
  assert.equal(receipt.revision, preview.revision);
  assert.deepEqual(receipt.to, preview.to);
  assert.deepEqual(await p.publish(preview, key), receipt);
  assert.equal((await p.current()).has_draft, false);
  assert.equal(p.read('tickets/' + id + '/ticket.md'), old);
  assert.deepEqual(lab.invoke(['workflow', 'show', '--ticket', id]), before);
  const next = feature(lab, 'Reprint on cardstock').id;
  const after = lab.invoke(['workflow', 'show', '--ticket', next]);
  assert.equal(after.digest, receipt.to.digest);
  assert.equal(after.registry_revision, 3);
  assert.equal(after.profiles.find(row => row.id === 'developer').model, developer.model);
  assert.deepEqual(after.stages.filter(s => s.agent_id === 'developer').map(s => s.session_policy), ['resume_if_compatible', 'fresh']);
  for (const ref of [preview.from, preview.to]) {
    const raw = p.read('workflows/revisions/' + ref.snapshot + '.yaml');
    assert.equal(hash('sha256', raw), ref.snapshot);
    assert.equal(parse(raw).digest, ref.digest);
  }
  assert.equal(lab.git('show-ref'), opened);
  lab.invoke(['stop']);
  await daemon.closed;
  const reopened = await publisher(lab, await lab.start(['--offline']));
  assert.deepEqual(await reopened.publish(preview, key), receipt);
  assert.deepEqual((await reopened.current()).workflow, after);
  assert.deepEqual(lab.invoke(['workflow', 'show', '--ticket', id]), before);
});

test('MT-AGP-004 · retain a draft after a referenced profile removal or changed instructions', async t => {
  const lab = workerFixture(t);
  const p = await publisher(lab, await lab.start(['--offline']));
  p.instructions();
  const active = (await p.current()).workflow;
  await p.edit(developer);
  const view = await p.preview();
  const blocked = await p.edit({ kind: 'remove_profile', id: 'developer' }, 409);
  assert.equal(blocked.code, 'unknownProfile');
  assert.deepEqual(await p.preview(), view);
  p.instructions('Different instructions after preview.\n');
  assert.equal((await p.publish(view, randomUUID(), 409)).code, 'concurrentEdit');
  assert.equal((await p.current()).conflict, true);
  assert.deepEqual(lab.invoke(['workflow', 'show']), active);
  await p.edit({ kind: 'discard' });
  assert.equal((await p.current()).has_draft, false);
  assert.equal((await p.preview(409)).code, 'noWorkflowDraft');
});

test('DV-216 · reject invalid activation even when a draft can be inspected', async t => {
  const lab = workerFixture(t);
  const { file, read } = draftFiles(lab);
  const source = read('workflow.yaml');
  const p = await publisher(lab, await lab.start(['--offline']));
  for (const corrupt of [
    flow => { flow.stages.find(s => s.id === 'validation').gates = []; },
    flow => { flow.stages.find(s => s.id === 'spec').transitions.bypass = 'merge'; },
    flow => { flow.stages.find(s => s.id === 'fix').transitions.completed = 'review'; },
    flow => { flow.stages.push({ id: 'lost', mode: 'manual', transitions: { cancel: 'abandoned' } }); },
    flow => { flow.stages.find(s => s.id === 'done').resolution = 'abandoned'; },
    flow => { flow.stages.find(s => s.id === 'design').transitions.spin = 'loop';
      flow.stages.push({ id: 'loop', mode: 'manual', transitions: { spin: 'loop' } }); },
    flow => { delete flow.retry_policy; }
  ]) {
    const flow = parse(source);
    corrupt(flow);
    const bytes = stringify(flow);
    writeFileSync(file('workflow.yaml'), bytes);
    await p.edit(policy);
    assert.equal((await p.preview(409)).code, 'activationBlocked');
    assert.equal(read('workflow.yaml'), bytes);
    await p.edit({ kind: 'discard' });
  }
});

test('DV-216 · a publication interrupted before its receipt replays only the reviewed bytes', async t => {
  const lab = workerFixture(t);
  const daemon = await lab.start(['--offline']);
  const p = await publisher(lab, daemon);
  const original = p.read('workflow.yaml');
  p.instructions();
  await p.edit(developer);
  const preview = await p.preview();
  const key = randomUUID();
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  t.after(() => db.close());
  db.exec(`CREATE TRIGGER cut_power BEFORE INSERT ON commands WHEN NEW.id = '${key}'
    BEGIN SELECT RAISE(FAIL, 'interrupted'); END`);
  assert.equal((await p.publish(preview, key, 409)).code, 'storage');
  daemon.child.kill('SIGKILL');
  await daemon.closed;
  db.exec('DROP TRIGGER cut_power');
  assert.equal(parse(p.read('agents/index.yaml')).revision, 3);
  assert.equal(parse(p.read('workflow.yaml')).version, 5);
  const edited = original + '\n# Another writer\n';
  writeFileSync(p.file('workflow.yaml'), edited);
  await assert.rejects(lab.start(['--offline']), /uncertainCommand/);
  assert.equal(p.read('workflow.yaml'), edited);
  writeFileSync(p.file('workflow.yaml'), original);
  const retry = await publisher(lab, await lab.start(['--offline']));
  const receipt = await retry.publish(preview, key);
  assert.deepEqual(receipt.to, preview.to);
  assert.deepEqual(await retry.publish(preview, key), receipt);
  const active = await retry.current();
  assert.equal(active.has_draft, false);
  assert.equal(active.workflow.digest, preview.to.digest);
  assert.equal(db.prepare('SELECT count(*) n FROM commands WHERE id = ?').get(key).n, 1);
});

test('DV-216 · an external rollback cannot republish over the existing revision', async t => {
  const lab = workerFixture(t);
  const p = await publisher(lab, await lab.start(['--offline']));
  const old = p.read('workflow.yaml');
  await p.edit(policy);
  await p.publish(await p.preview());
  writeFileSync(p.file('workflow.yaml'), old);
  await p.edit(policy);
  const result = await p.preview(409);
  assert.equal(result.code, 'concurrentEdit');
  assert.equal(p.read('workflow.yaml'), old);
  assert.equal((await p.current()).has_draft, true);
});
