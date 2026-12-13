import assert from 'node:assert/strict';
import { hash, randomUUID } from 'node:crypto';
import { existsSync, linkSync, mkdirSync, readFileSync, readdirSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { parse, stringify } from 'yaml';
import { workerFixture } from './daemon.mjs';
import { browserLab, browserOptions } from './browser.mjs';
import { planClient } from './backlog.mjs';
import { changeTicket } from './pins.mjs';
import { connectViewer, message } from './conversation.mjs';

const linux = { skip: process.platform !== 'linux' || !existsSync('/usr/bin/bwrap') };
const read = file => readFileSync(file, 'utf8');
const digest = file => hash('sha256', readFileSync(file));

function actionLab(t) {
  const lab = workerFixture(t);
  const { invoke, knowledge, home, git } = lab;
  const file = join(knowledge, 'project.yaml');
  const manifest = parse(read(file));
  manifest.actions = { 'project.checks': { script: 'checks/smoke.mjs', inputs: ['button.txt'] } };
  const save = () => writeFileSync(file, stringify(manifest));
  save();
  const workflow = join(knowledge, 'workflow.yaml');
  const flow = parse(read(workflow));
  flow.stages.find(s => s.id === 'test').requires = ['test-bench'];
  writeFileSync(workflow, stringify(flow));
  const { id } = invoke(['ticket', 'create', '--type', 'feature', '--title', 'Check the button',
    '--branch', 'trial', '--assignee', 'local:owner']);
  const workspace = invoke(['ticket', 'open', id]);
  const ticket = join(knowledge, 'tickets', id, 'ticket.md');
  // Simulate only the prior workflow transition. The check cannot mutate a ticket or decide a human gate.
  const spec = read(ticket);
  const queued = spec.replace('stage: spec', 'stage: test').replace('status: awaiting_review', 'status: queued');
  writeFileSync(ticket, queued);
  const marker = 'synthetic-' + randomUUID();
  const settings = join(home, 'worker.yaml');
  writeFileSync(settings, read(settings) + '\nprivate_marker: ' + marker + '\n');
  mkdirSync(join(workspace.path, 'checks'));
  const script = join(workspace.path, 'checks/smoke.mjs');
  const fileInput = join(workspace.path, 'button.txt');
  writeFileSync(fileInput, 'selected worktree');
  writeFileSync(join(workspace.path, '.env'), 'private');
  writeFileSync(script, [
    "import assert from 'node:assert/strict';",
    "import fs from 'node:fs';",
    "import os from 'node:os';",
    "assert.equal(process.cwd(), '/workspace');",
    "assert.equal(fs.readFileSync('button.txt', 'utf8'), 'selected worktree');",
    "assert.deepEqual(fs.readdirSync('.').sort(), ['button.txt', 'checks']);",
    "assert.throws(() => fs.writeFileSync('button.txt', 'changed'));",
    "assert.throws(() => fs.writeFileSync('other', 'changed'));",
    "assert.ok(Object.keys(os.networkInterfaces()).every(name => name === 'lo'));",
    "assert.equal(process.env.HOME, undefined);",
    "assert.equal(process.env.DOTVIBE_HOME, undefined);",
    "assert.equal(process.env.PATH, undefined);",
    "for (const path of ['.git', '.env']) assert.equal(fs.existsSync(path), false);",
    "for (const path of ['/home', '/proc', '/etc', " + JSON.stringify(settings) + "]) {",
    "  assert.throws(() => fs.readFileSync(path), e => ['ERR_ACCESS_DENIED', 'ENOENT'].includes(e.code));",
    "}",
    "console.log('drop-this-project-output');",
    "console.error('drop-this-project-error');"
  ].join('\n'));
  const snapshot = () => [
    git('show-ref'), git('worktree', 'list', '--porcelain'), git('status', '--porcelain'),
    git('-C', workspace.path, 'status', '--porcelain', '--ignored'), digest(fileInput), digest(ticket), digest(script)
  ];
  const run = (revision, exit = 0) => invoke(['ticket', 'run', id, ...(revision ? ['--authorize', revision] : [])], exit);
  const route = '/v1/tickets/' + id + '/runs';
  return { ...lab, workspace, id, ticket, spec, queued, run, marker, settings, script, fileInput,
    snapshot, route, manifest, save, workflow };
}

test('DV-221 · explain missing resources, require a selected worker and keep review separate from grants', async t => {
  const lab = actionLab(t);
  const first = await lab.start(['--offline']);
  const before = lab.snapshot();
  const pending = lab.run();
  assert.equal(pending.status, 'waiting');
  assert.equal(pending.reason, 'missing_capability');
  assert.deepEqual(pending.missing, ['test-bench']);
  assert.equal(pending.worker, first.status.worker.id);
  assert.equal(pending.revision, undefined);
  assert.equal(lab.run('a'.repeat(64), 1).code, 'missingCapability');
  assert.deepEqual(lab.snapshot(), before);
  writeFileSync(lab.ticket, lab.queued.replace(pending.worker, 'worker-other'));
  assert.equal(lab.run(undefined, 1).code, 'workerSelection');
  writeFileSync(lab.ticket, lab.spec);
  assert.equal(lab.run(undefined, 1).code, 'actionStage');
  writeFileSync(lab.ticket, lab.queued.replace('status: queued', 'status: waiting_input'));
  assert.equal(lab.run(undefined, 1).code, 'actionStage');
  writeFileSync(lab.ticket, lab.queued);
  assert.deepEqual(lab.snapshot(), before);
  lab.invoke(['stop']);
  await first.closed;
});

test('AG-221 · authorize exact reviewed worktree bytes once without exporting process data', linux, async t => {
  const lab = actionLab(t);
  const d = await lab.start(['--offline', '--capability', 'test-bench']);
  const before = lab.snapshot();
  const review = lab.run();
  assert.equal(review.status, 'waiting');
  assert.equal(review.reason, 'review_required');
  assert.equal(review.ticket, lab.id);
  assert.equal(review.worker, d.status.worker.id);
  assert.equal(review.stage, 'test');
  assert.equal(review.action, 'project.checks');
  assert.equal(review.candidate, lab.workspace.base);
  assert.equal(review.branch, lab.workspace.branch);
  assert.equal(review.workflow_revision, 'standard-sdd@4');
  assert.equal(review.isolation, 'linux-bwrap-read-only');
  assert.match(review.revision, /^[a-f0-9]{64}$/);
  assert.deepEqual(review.files, [
    { path: 'checks/smoke.mjs', sha256: digest(lab.script) },
    { path: 'button.txt', sha256: digest(lab.fileInput) }
  ]);
  assert.deepEqual(lab.run(), review);
  const viewer = await connectViewer(lab, d);
  assert.equal((await viewer(lab.route)).status, 403);
  const grant = message({}, review.revision, review.revision);
  assert.equal((await viewer(lab.route, grant)).status, 403);
  assert.equal((await d.request(lab.route, message({ command: 'other' }, review.revision, review.revision))).status, 400);
  assert.deepEqual(lab.snapshot(), before);
  const result = lab.run(review.revision);
  assert.equal(result.exit_code, 0);
  assert.equal(result.status, 'completed');
  assert.equal(result.revision, review.revision);
  assert.match(result.run_id, /^run-/);
  assert.notEqual(lab.run().revision, review.revision);
  assert.deepEqual(lab.snapshot(), before);
  lab.invoke(['stop']);
  await d.closed;
  const again = await lab.start(['--offline']);
  assert.deepEqual(lab.run(review.revision), result);
  const noLeak = value => {
    const data = String(value);
    assert.ok(!data.includes(lab.marker) && !data.includes('drop-this-project-'));
  };
  noLeak(JSON.stringify([review, result]));
  for (const dir of [lab.knowledge, join(lab.home, 'runtime')]) {
    for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
      if (entry.isFile()) noLeak(readFileSync(join(entry.parentPath, entry.name)));
    }
  }
  assert.deepEqual(lab.snapshot(), before);
  lab.invoke(['stop']);
  await again.closed;
});

test('DV-221 · refuse replaced scripts, altered contexts, unsafe inputs and stale capabilities', linux, async t => {
  const lab = actionLab(t);
  const d = await lab.start(['--offline', '--capability', 'test-bench']);
  const review = lab.run();
  const original = read(lab.script);
  writeFileSync(lab.script, 'process.exit(7)');
  assert.equal(lab.run(review.revision, 1).code, 'reviewChanged');
  const altered = lab.run();
  assert.notEqual(altered.revision, review.revision);
  const fail = lab.run(altered.revision, 1);
  assert.equal(fail.status, 'failed');
  assert.equal(fail.exit_code, 7);
  assert.equal(read(lab.ticket), lab.queued);
  writeFileSync(lab.script, original);
  const next = lab.run();
  writeFileSync(lab.fileInput, 'new');
  assert.equal(lab.run(next.revision, 1).code, 'reviewChanged');
  writeFileSync(lab.fileInput, 'selected worktree');
  const flow = read(lab.workflow);
  writeFileSync(lab.workflow, flow + '\n# changed\n');
  assert.equal(lab.run(next.revision, 1).code, 'workflowSnapshot');
  writeFileSync(lab.workflow, flow);
  const action = lab.manifest.actions['project.checks'];
  for (const path of ['../worker.yaml', '.env', 'checks/../../secret', '/absolute', 'other;command', 'missing']) {
    action.inputs = [path];
    lab.save();
    assert.equal(lab.run(undefined, 1).code, 'actionInputs');
  }
  action.inputs = ['button.txt'];
  lab.save();
  unlinkSync(lab.fileInput);
  for (const link of [symlinkSync, linkSync]) {
    link(lab.settings, lab.fileInput);
    assert.equal(lab.run(undefined, 1).code, 'actionInputs');
    unlinkSync(lab.fileInput);
  }
  writeFileSync(lab.fileInput, 'selected worktree');
  writeFileSync(lab.settings, read(lab.settings).replace('test-bench', 'other'));
  assert.equal(lab.run(next.revision, 1).code, 'workerChanged');
  lab.invoke(['stop']);
  await d.closed;
});

test('DV-221 · concurrent launches cannot share a slot or block daemon reads', linux, async t => {
  const lab = actionLab(t);
  writeFileSync(lab.script, 'await new Promise(resolve => setTimeout(resolve, 750));');
  const d = await lab.start(['--offline', '--capability', 'test-bench']);
  const { revision } = lab.run();
  const start = () => d.request(lab.route, message({}, revision, revision));
  const first = start();
  const second = start();
  const loser = await Promise.race([first, second]);
  assert.equal(loser.status, 409);
  assert.equal((await loser.json()).code, 'runReserved');
  const read = await d.request('/v1/status');
  assert.equal(read.status, 200);
  const selection = await (await d.request('/v1/backlog/selection')).json();
  assert.equal(selection.next, null);
  assert.deepEqual(selection.skipped, [{ ticket: lab.id, reason: 'runReserved' }]);
  const results = await Promise.all([first, second]);
  assert.equal(results.find(r => r !== loser).status, 200);
  assert.equal(lab.run(revision).status, 'completed');
  lab.invoke(['stop']);
  await d.closed;
});

test('DV-221 · a crash leaves an unresolved authorization reserved across a worker restart', linux, async t => {
  const lab = actionLab(t);
  writeFileSync(lab.script, 'await new Promise(resolve => setTimeout(resolve, 6000));');
  const first = await lab.start(['--offline', '--capability', 'test-bench']);
  const { revision } = lab.run();
  const submit = () => first.request(lab.route, message({}, revision, revision));
  const pending = [submit(), submit()];
  const done = Promise.allSettled(pending);
  assert.equal((await Promise.race(pending)).status, 409);
  first.child.kill('SIGKILL');
  await first.closed;
  await done;
  const second = await lab.start(['--offline']);
  assert.equal(lab.run(revision, 1).code, 'runReserved');
  assert.equal(lab.run(undefined, 1).code, 'runReserved');
  assert.equal(read(lab.ticket), lab.queued);
  lab.invoke(['stop']);
  await second.closed;
});

test('DV-221 · execution grants cannot authorize a different command or silently ignore options', async t => {
  const lab = actionLab(t);
  const grant = 'a'.repeat(64);
  const d = await lab.start(['--offline']);
  assert.equal(lab.invoke(['ticket', 'show', lab.id, '--authorize', grant], 1).code, 'usage');
  assert.equal(lab.invoke(['ticket', 'run', lab.id, '--authorize', grant, '--capability', 'test-bench'], 1).code, 'usage');
  assert.equal(lab.invoke(['ticket', 'run', lab.id, '--request-id', 'another'], 1).code, 'usage');
  assert.equal(lab.invoke(['ticket', 'run', lab.id, '--authorize', ''], 1).code, 'invalidRequest');
  lab.invoke(['stop']);
  await d.closed;
});

async function urgentChecks(lab, daemon) {
  const create = (title, type = 'feature') => lab.invoke(['ticket', 'create', '--type', type, '--title', title,
    '--branch', 'main', '--assignee', 'local:lee']).id;
  const blocked = create('Prepare the shipment'), manual = create('Try colors', 'prototype'), epic = create('Shipping');
  changeTicket({ ticket: join(lab.knowledge, 'tickets', blocked, 'ticket.md') }, { depends_on: [lab.id] });
  changeTicket({ ticket: join(lab.knowledge, 'tickets', epic, 'ticket.md') }, { kind: 'epic', execution: 'track' });
  const { get, post } = await planClient(daemon);
  for (const id of [blocked, manual, epic, lab.id]) await post(await get(), { action: 'make_immediate', id });
  return { blocked, manual, epic, get };
}

test('MT-BLG-003 · explain the next eligible check across personal filters without starting it', linux, async t => {
  const lab = actionLab(t);
  const daemon = await lab.start(['--offline', '--capability', 'test-bench']);
  const { blocked, manual, epic, get } = await urgentChecks(lab, daemon);
  const before = await get();
  const viewer = await connectViewer(lab, daemon);
  const board = await (await viewer('/v1/board')).json();
  assert.equal((await viewer('/v1/identity', message({ local: 'local:lee' }, board.identity.revision))).status, 200);
  assert.deepEqual((await (await viewer('/v1/backlog?assignee=me')).json()).immediate, [blocked, manual, epic]);
  const check = lab.run();
  const files = lab.snapshot();
  const response = await viewer('/v1/backlog/selection');
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.revision, before.revision);
  assert.deepEqual(result.next, { ticket: lab.id, action: 'project.checks', reason: 'review_required' });
  assert.deepEqual(result.skipped, [
    { ticket: blocked, reason: 'dependency', depends_on: [lab.id] },
    { ticket: manual, reason: 'manual' },
    { ticket: epic, reason: 'tracking' }
  ]);
  assert.doesNotMatch(JSON.stringify(result), /worktree|knowledge_digest|smoke\.mjs/);
  assert.deepEqual(lab.snapshot(), files);
  assert.deepEqual(await get(), before);
  assert.equal(lab.run().revision, check.revision, 'selection cannot consume a grant or run a check');
  writeFileSync(lab.ticket, lab.queued.replace('status: queued', 'status: waiting_input'));
  const idle = await (await viewer('/v1/backlog/selection')).json();
  assert.equal(idle.next, null);
  assert.equal(idle.skipped.at(-1).reason, 'stage');
  lab.invoke(['stop']);
  await daemon.closed;
});

test('DV-232 · missing capability and wrong worker both exclude a ranked check', async t => {
  const lab = actionLab(t);
  const daemon = await lab.start(['--offline']);
  const readPlan = async () => {
    const response = await daemon.request('/v1/backlog/selection');
    assert.equal(response.status, 200);
    return response.json();
  };
  const missing = await readPlan();
  assert.equal(missing.next, null);
  assert.deepEqual(missing.skipped, [{ ticket: lab.id, reason: 'missing_capability', missing: ['test-bench'] }]);
  writeFileSync(lab.ticket, lab.queued.replace(daemon.status.worker.id, 'worker-other'));
  assert.deepEqual((await readPlan()).skipped, [{ ticket: lab.id, reason: 'worker' }]);
  lab.invoke(['stop']);
  await daemon.closed;
});

test('MT-ROAD-002 · show the next check and skipped blockers in My tickets without granting execution',
  { skip: linux.skip || browserOptions.skip }, async t => {
  const lab = actionLab(t);
  const daemon = await lab.start(['--offline', '--capability', 'test-bench']);
  const { blocked } = await urgentChecks(lab, daemon);
  const { browser, snapshot } = await browserLab(t, 'AG-232');
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  page.setDefaultTimeout(5000);
  const button = name => page.getByRole('button', { name, exact: true });
  const grant = lab.run().revision;
  await page.goto(lab.invoke(['view']).url);
  await button('Backlog').click();
  await page.getByLabel('Filter by assignee').selectOption('me');
  await page.getByLabel('Local identity').fill('local:lee');
  await button('Save identity').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('[data-plan-ticket="' + lab.id + '"]').count(), 0);
  await button('Next check').click();
  const info = page.getByRole('region', { name: 'Next check' });
  await info.getByText('Check the button').waitFor();
  assert.match(await info.innerText(), /Review required/);
  assert.match(await info.innerText(), /Outside your filters/);
  await info.locator('summary').click();
  const description = await info.innerText();
  assert.ok(description.includes(blocked.slice(0, 11)));
  assert.match(description, /Waiting for/);
  assert.match(description, /Manual work/);
  assert.match(description, /Tracking epic/);
  await snapshot(page, 'next-check');
  await page.setViewportSize({ width: 360, height: 780 });
  await snapshot(page, 'next-check-phone');
  assert.ok(await page.locator('.release-plan').evaluate(node => node.scrollWidth <= node.clientWidth));
  await button('Clear filters').click();
  assert.doesNotMatch(await info.innerText(), /Outside your filters/);
  assert.equal(lab.run().revision, grant);
  lab.invoke(['stop']);
  await daemon.closed;
});
