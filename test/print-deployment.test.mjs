import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { parse, stringify } from 'yaml';
import { printLab, toDesign, acceptForMerge, post } from './print-lab.mjs';

const remote = lab => lab.git(join(lab.root, 'delivery.git'), 'for-each-ref', '--format=%(objectname)', 'refs/heads/main');
const command = (lab, revision, key) => lab.request(lab.route, post({ action: 'deploy' }, revision, key));
const path = (lab, name = 'plan.yaml') => join(lab.root, 'deployment', name);
const site = (lab, name) => readFileSync(path(lab, name), 'utf8');
const put = (lab, value, name) => writeFileSync(path(lab, name), typeof value === 'string' ? value : stringify(value));
const outcomes = receipt => receipt.steps.map(step => step.status);

async function setup(t) {
  const lab = await printLab(t);
  const first = await lab.view();
  assert.ok(first.plan?.steps, 'Missing the deployment plan on the board');
  assert.equal(first.plan.location, path(lab));
  assert.equal(first.run, undefined);
  await toDesign(lab, 'standard', 'A4, 10 mm');
  await lab.send('approveDesign');
  await acceptForMerge(lab);
  const view = await lab.send('merge');
  assert.equal(view.stage, 'deploy');
  assert.equal(remote(lab), '');
  assert.equal(view.run.deployments, undefined);
  return [lab, view];
}

test('DV-294 · the owner can inspect, edit and run the actual deployment scripts in order', async t => {
  const [lab, original] = await setup(t);
  const { plan, revision, run } = original;
  assert.equal(plan.destination, 'delivery.git');
  assert.equal(plan.branch, 'main');
  assert.deepEqual(plan.steps.map(item => item.action), ['check', 'deploy', 'git.push', 'git.verify']);
  for (const step of plan.steps.slice(0, 2)) {
    assert.equal(step.source, site(lab, step.script));
    assert.equal(step.sha256, hash('sha256', step.source));
  }
  assert.equal(plan.yaml, site(lab));
  assert.equal(plan.steps[1].script, 'deploy.mjs');
  const config = parse(site(lab));
  const check = { id: 'maximum', name: 'Check the largest margin', action: 'check', script: 'maximum.mjs' };
  config.steps.unshift(check);
  const code = [
    "import assert from 'node:assert/strict';",
    "import { readFileSync, writeFileSync } from 'node:fs';",
    "import { layout } from './layout.mjs';",
    "const info = JSON.parse(readFileSync('release.json','utf8'));",
    "assert.equal(layout('A4', 50).innerWidth, 110);",
    "assert.equal(info.head, '" + run.head + "');",
    "assert.deepEqual(info.example, []);",
    "assert.equal(process.env.HOME, undefined);",
    "assert.throws(() => readFileSync('../worker/worker.yaml'));",
    "assert.throws(() => writeFileSync('bad', 'x'));",
    "console.log('unshared synthetic output');"
  ].join('\n');
  put(lab, code, check.script);
  put(lab, config);
  const updated = await lab.view();
  assert.notEqual(updated.revision, revision);
  assert.notEqual(updated.plan.digest, plan.digest);
  assert.equal((await command(lab, revision, 'before-plan')).status, 409);
  const ordinary = await lab.connect(lab.ordinary());
  assert.equal((await ordinary(lab.route, post({ action: 'deploy' }, updated.revision))).status, 403);
  put(lab, code + '\nprocess.exitCode = 7;', check.script);
  assert.equal((await command(lab, updated.revision, 'before-edit')).status, 409);
  const blocked = await lab.send('deploy');
  const failed = blocked.run.deployments.at(-1);
  assert.equal(blocked.stage, 'deploy');
  assert.equal(failed.status, 'failed');
  assert.equal(failed.steps[0].exit_code, 7);
  assert.deepEqual(outcomes(failed), ['failed', 'skipped', 'skipped', 'skipped', 'skipped']);
  assert.equal(remote(lab), '');
  await lab.restart();
  assert.deepEqual((await lab.view()).run.deployments, [failed]);
  assert.equal(remote(lab), '');
  put(lab, code, check.script);
  const fresh = await lab.view();
  const delivered = await lab.send('deploy', {}, fresh.revision, 'reviewed');
  assert.equal(delivered.stage, 'done');
  const [previous, receipt] = delivered.run.deployments;
  assert.deepEqual(previous, failed);
  assert.equal(receipt.status, 'verified');
  assert.equal(receipt.plan, fresh.plan.digest);
  assert.equal(receipt.reviewed, fresh.revision);
  assert.equal(receipt.actor, 'local:owner');
  assert.equal(receipt.head, run.head);
  assert.ok(receipt.worker && receipt.id);
  assert.deepEqual(outcomes(receipt), Array(5).fill('passed'));
  assert.deepEqual(receipt.steps.map(s => s.id), config.steps.map(s => s.id));
  assert.equal(receipt.steps[0].sha256, hash('sha256', code));
  assert.equal(receipt.steps[0].exit_code, 0);
  assert.ok(receipt.steps.every(s => s.finished_at && s.started_at <= s.finished_at));
  assert.equal(remote(lab), run.head);
  const mirror = readFileSync(join(lab.repo, '.vibe/tickets', lab.id, 'run.yaml'), 'utf8');
  assert.doesNotMatch(mirror, /unshared synthetic output|worker\.yaml|import assert|\/workspace|process\.env/);
  assert.equal(parse(mirror).deployments.at(-1).plan, fresh.plan.digest);
  await lab.restart();
  put(lab, 'invalid after delivery');
  const complete = await lab.view();
  assert.ok(complete.plan?.blocked, 'Route inspection must still show the current plan if the last ticket is complete');
  assert.deepEqual(complete.run.deployments, delivered.run.deployments);
  assert.equal((await command(lab, fresh.revision, 'reviewed')).status, 200);
  assert.equal(lab.git(join(lab.root, 'delivery.git'), 'reflog', 'show', '--format=%H', 'main'), run.head);
});

test('DV-294 · reject an altered push request, unexpected commands and linked or missing files', async t => {
  const [lab, original] = await setup(t);
  const yaml = site(lab);
  const hidden = join(lab.root, 'private-source.mjs');
  writeFileSync(hidden, 'throw Error("do not display")');
  const config = parse(yaml);
  const added = extra => ({ ...config, ...extra });
  for (const invalid of [yaml + 'branch: other\n', added({ destination: 'https://example.invalid' }),
    added({ branch: 'other' }), added({ commands: ['other'] }), added({ steps: config.steps.slice(0, -1) }),
    added({ steps: [...config.steps].reverse() }), added({ steps: [config.steps[0], ...config.steps] }),
    ...['../private-source.mjs', '/unavailable.mjs', 'missing.mjs', 'x;exec', 'layout.mjs'].map(script =>
      added({ steps: [{ ...config.steps[0], script }, ...config.steps.slice(1)] }))]) {
    put(lab, invalid);
    const bad = await lab.view();
    assert.ok(bad.plan.blocked);
    assert.equal((await command(lab, bad.revision)).status, 409);
    assert.equal((await command(lab, original.revision)).status, 409);
  }
  put(lab, yaml);
  const script = path(lab, 'deploy.mjs');
  unlinkSync(script);
  symlinkSync(hidden, script);
  const linked = await lab.view();
  assert.ok(linked.plan.blocked);
  assert.doesNotMatch(JSON.stringify(linked), /do not display/);
  unlinkSync(script);
  put(lab, 'console.log(JSON.stringify({head: "another", destination: "other.git"}));', 'deploy.mjs');
  const invalid = await lab.send('deploy');
  assert.equal(invalid.stage, 'deploy');
  assert.deepEqual(outcomes(invalid.run.deployments.at(-1)), ['passed', 'failed', 'skipped', 'skipped']);
  assert.equal(remote(lab), '');
  const folder = join(lab.root, 'deployment');
  renameSync(folder, folder + '-elsewhere');
  symlinkSync(folder + '-elsewhere', folder, 'dir');
  assert.ok((await lab.view()).plan.blocked);
  unlinkSync(folder);
  mkdirSync(folder);
  assert.ok((await lab.view()).plan.blocked);
  assert.equal(remote(lab), '');
});

async function started(lab) {
  for (let i = 0; i < 80; i++) {
    const view = await lab.view();
    if (view.run.deployments?.at(-1)?.status === 'running') return view;
    await pause(40);
  }
  assert.fail('No visible deployment reservation');
}

test('DV-294 · a concurrent edit or interruption never authorizes a push or an automatic retry', async t => {
  const [lab, initial] = await setup(t);
  const script = initial.plan.steps[0].script;
  const slow = 'await new Promise(resolve => setTimeout(resolve, 1600));';
  put(lab, slow, script);
  const rev = (await lab.view()).revision;
  const run = command(lab, rev, 'concurrent');
  const active = await started(lab);
  assert.equal((await command(lab, active.revision, 'second')).status, 409);
  put(lab, slow + '\n', script);
  await run;
  const edited = await lab.view();
  assert.equal(edited.stage, 'deploy');
  assert.equal(edited.run.deployments.length, 1);
  assert.equal(edited.run.deployments[0].status, 'failed');
  assert.equal(remote(lab), '');
  const cut = command(lab, edited.revision, 'interrupted').catch(() => undefined);
  await started(lab);
  await lab.interrupt();
  await cut;
  const recovered = await lab.view();
  assert.equal(recovered.stage, 'deploy');
  assert.equal(recovered.run.deployments.length, 2);
  assert.equal(recovered.run.deployments[1].status, 'interrupted');
  assert.equal(remote(lab), '');
  await lab.restart();
  assert.deepEqual((await lab.view()).run.deployments, recovered.run.deployments);
  assert.equal(remote(lab), '');
});
