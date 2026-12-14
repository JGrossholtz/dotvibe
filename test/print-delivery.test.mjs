import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { printLab, toDesign, acceptForMerge, post, newTicket } from './print-lab.mjs';

const bare = lab => join(lab.root, 'delivery.git');
const head = (lab, repo = lab.repo) => lab.git(repo, 'rev-parse', 'refs/heads/main');
const remote = lab => lab.git(bare(lab), 'for-each-ref', '--format=%(objectname)', 'refs/heads/main');
const command = (lab, data, revision, key) => lab.request(lab.route, post(data, revision, key));

async function ready(lab, text = 'A4, 10 mm') {
  await toDesign(lab, 'standard', text);
  await lab.send('approveDesign');
  return acceptForMerge(lab);
}

test('DV-283 · two explicit decisions, a single local push and a new ticket on the delivered settings', async t => {
  const lab = await printLab(t, { nested: true });
  assert.equal(lab.git(bare(lab), 'rev-parse', '--is-bare-repository'), 'true');
  assert.equal(remote(lab), '');
  const merge = await ready(lab);
  const { run } = merge;
  assert.equal(head(lab), run.base);
  assert.equal(merge.delivery.target, run.base);
  assert.equal(merge.delivery.delivered, null);
  assert.equal(merge.delivery.destination, bare(lab));
  const output = execFileSync(process.execPath, ['--input-type=module', '-e',
    "import { print } from './layout.mjs'; process.stdout.write(print());"], { cwd: merge.workspace, encoding: 'utf8' });
  assert.match(output, /xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.match(output, /width="210mm" height="297mm"/);
  assert.equal(merge.delivery.svg, output);
  assert.match(merge.delivery.patch, /REQ-MARGIN-001/);
  assert.match(merge.delivery.patch, /test\/print.test.mjs/);
  assert.match(merge.delivery.patch, /layout.mjs/);
  assert.equal(merge.delivery.blocked, undefined);
  assert.equal((await command(lab, { action: 'deploy' }, merge.revision)).status, 409);
  assert.equal((await command(lab, { action: 'merge', head: run.spec }, merge.revision)).status, 409);
  const local = await lab.send('merge', {}, merge.revision, 'merge-once');
  assert.equal(local.stage, 'deploy');
  assert.equal(head(lab), run.head);
  assert.equal(remote(lab), '');
  assert.equal(local.run.history.at(-1).reviewed, merge.revision);
  assert.equal(local.run.history.at(-1).actor, 'local:owner');
  assert.equal(local.run.integration.base, run.base);
  assert.equal(local.run.integration.head, run.head);
  assert.equal(local.run.delivery, undefined);
  assert.equal((await lab.send('merge', {}, merge.revision, 'merge-once')).revision, local.revision);
  await lab.restart();
  assert.equal((await lab.view()).revision, local.revision);
  assert.equal(remote(lab), '');
  assert.equal((await command(lab, { action: 'deploy' }, merge.revision)).status, 409);
  assert.equal((await command(lab, { action: 'deploy', remote: 'elsewhere' }, local.revision)).status, 409);
  const delivered = await lab.send('deploy', {}, local.revision, 'push-once');
  assert.equal(delivered.stage, 'done');
  assert.equal(delivered.run.delivery.head, run.head);
  assert.equal(delivered.run.delivery.previous, null);
  assert.equal(delivered.run.delivery.destination, 'delivery.git');
  assert.equal(delivered.run.history.at(-1).reviewed, local.revision);
  assert.equal(delivered.run.history.at(-1).actor, 'local:owner');
  assert.equal(head(lab, bare(lab)), run.head);
  assert.equal((await lab.send('deploy', {}, local.revision, 'push-once')).revision, delivered.revision);
  assert.equal(lab.git(bare(lab), 'reflog', 'show', '--format=%H', 'main'), run.head);
  assert.equal(lab.git(lab.repo, 'remote'), '');
  assert.equal(lab.git(bare(lab), 'remote'), '');
  assert.equal(lab.git(bare(lab), 'ls-tree', '-r', '--name-only', 'main', '.vibe/tickets'), '');
  assert.equal(lab.git(lab.repo, 'diff', '--name-only'), '');
  assert.equal(lab.git(join(lab.root, '..'), 'status', '--porcelain'), '');
  const second = await newTicket(lab, 'Try A5 after A4');
  assert.equal((await second.view()).stage, 'backlog');
  const next = await ready(second, 'A5 15 mm');
  assert.deepEqual(next.run.original, { size: 'A4', margin: 10 });
  assert.equal(next.run.base, run.head);
  assert.equal(next.delivery.delivered, run.head);
  assert.notEqual(next.run.history.find(e => e.stage === 'dev').context, run.history.find(e => e.stage === 'dev').context);
  await second.send('merge');
  assert.equal(head(lab, bare(lab)), run.head);
  const last = await second.send('deploy');
  assert.equal(last.run.delivery.previous, run.head);
  assert.equal(head(lab, bare(lab)), next.run.head);
  assert.equal(lab.git(bare(lab), 'rev-list', '--count', run.head + '..main'), '4');
  assert.equal((await lab.board()).tickets.every(ticket => ticket.stage === 'done'), true);
  await lab.restart();
  assert.equal((await lab.view()).run.delivery.head, run.head);
  assert.equal((await second.view()).run.delivery.head, next.run.head);
  assert.equal(lab.git(bare(lab), 'show', 'main:layout.mjs').includes("size: 'A5', margin: 15"), true);
});

test('DV-283 · stale evidence, main movement and user edits block local delivery without losing changes', async t => {
  const lab = await printLab(t);
  const { run, workspace, revision } = await ready(lab);
  const merge = () => command(lab, { action: 'merge' }, revision);
  const edits = [
    join(lab.repo, 'layout.mjs'), join(lab.repo, 'untouched'),
    join(lab.repo, '.vibe/tickets', lab.id, 'run.yaml'), join(workspace, 'layout.mjs')
  ];
  for (const path of edits) {
    const saved = existsSync(path) ? readFileSync(path, 'utf8') : null;
    writeFileSync(path, (saved ?? '') + 'my changes\n');
    assert.equal((await merge()).status, 409);
    assert.equal(readFileSync(path, 'utf8'), (saved ?? '') + 'my changes\n');
    assert.equal(head(lab), run.base);
    if (saved === null) unlinkSync(path);
    else writeFileSync(path, saved);
  }
  lab.git(lab.repo, 'commit', '--allow-empty', '-m', 'Concurrent target change');
  const moved = head(lab);
  assert.equal((await merge()).status, 409);
  assert.ok((await lab.view()).delivery.blocked);
  assert.equal(head(lab), moved);
  assert.equal(remote(lab), '');
  const { eligible } = await import('../dist/packages/core/print/delivery.js');
  assert.throws(() => eligible(workspace, { ...run, checks: run.checks.slice(0, -1) }));
  const stale = structuredClone(run);
  stale.checks.at(-1).commit = run.spec;
  assert.throws(() => eligible(workspace, stale));
  assert.throws(() => eligible(workspace, { ...run, history: run.history.filter(e => e.stage !== 'review') }));
});

test('DV-283 · a moved or substituted destination, transport configuration or hook cannot receive the push', async t => {
  const lab = await printLab(t);
  const { run } = await ready(lab);
  const { revision } = await lab.send('merge');
  const deploy = () => command(lab, { action: 'deploy' }, revision);
  const other = join(lab.root, 'other.git');
  renameSync(bare(lab), other);
  symlinkSync(other, bare(lab), 'junction');
  assert.equal((await deploy()).status, 409);
  assert.equal(remote(lab), '');
  unlinkSync(bare(lab));
  renameSync(other, bare(lab));
  const hooks = join(bare(lab), 'hooks');
  mkdirSync(hooks);
  const sentinel = join(bare(lab), 'unexpected-run');
  const hook = join(hooks, 'pre-receive');
  writeFileSync(hook, '#!/bin/sh\ntouch unexpected-run\n');
  chmodSync(hook, 0o700);
  assert.equal((await deploy()).status, 409);
  assert.equal(existsSync(sentinel), false);
  assert.equal(remote(lab), '');
  rmSync(hooks, { recursive: true });
  const config = join(lab.repo, '.git', 'config');
  const original = readFileSync(config, 'utf8');
  writeFileSync(config, original + '\n[url "file:///nonexistent"]\n\tpushInsteadOf = ' + bare(lab) + '\n');
  assert.equal((await deploy()).status, 409);
  assert.equal(remote(lab), '');
  writeFileSync(config, original);
  lab.git(bare(lab), 'fetch', '--quiet', lab.repo, run.spec + ':refs/heads/main');
  assert.equal((await deploy()).status, 409);
  assert.equal(head(lab, bare(lab)), run.spec);
  assert.equal((await lab.view()).stage, 'deploy');
  assert.ok((await lab.view()).delivery.blocked);
});

test('DV-283 · lost receipts after both Git effects reconcile on restart without reapplying them', async t => {
  const lab = await printLab(t);
  const { run } = await ready(lab);
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  t.after(() => db.close());
  for (const [action, next] of [['merge', 'deploy'], ['deploy', 'done']]) {
    const old = await lab.view();
    const data = post({ action }, old.revision, action + '-lost');
    // Crash only after the actual Git effect, not at an earlier script reservation.
    db.exec("CREATE TRIGGER crash BEFORE UPDATE OF state ON print_runs WHEN json_extract(NEW.state, '$.stage') != " +
      "json_extract(OLD.state, '$.stage') BEGIN SELECT RAISE(ABORT, 'crash'); END");
    assert.equal((await lab.request(lab.route, data)).status, 409);
    assert.equal(head(lab), run.head);
    assert.equal(remote(lab), action === 'deploy' ? run.head : '');
    db.exec('DROP TRIGGER crash');
    await lab.restart();
    const state = await lab.view();
    assert.equal(state.stage, next);
    assert.equal((await lab.request(lab.route, data)).status, 200);
    assert.deepEqual((await lab.view()).run, state.run);
    assert.equal(state.run.history.filter(e => e.stage === action).length, 1);
    assert.equal(state.messages.filter(m => m.stage === action && m.author === 'local:owner').length, 1);
  }
  assert.equal(lab.git(bare(lab), 'reflog', 'show', '--format=%H', 'main'), run.head);
  assert.equal(lab.git(lab.repo, 'reflog', 'show', '--format=%H', 'main').split('\n').length, 2);
});

test('DV-283 · a pending push needs an explicit retry after a failed write and never runs merely on restart', async t => {
  const lab = await printLab(t);
  const { run } = await ready(lab);
  const { revision } = await lab.send('merge');
  const lock = join(bare(lab), 'refs/heads/main.lock');
  writeFileSync(lock, 'busy');
  const denied = await command(lab, { action: 'deploy' }, revision, 'pending-delivery');
  assert.equal(denied.status, 409);
  assert.equal(remote(lab), '');
  unlinkSync(lock);
  await lab.restart();
  assert.equal(remote(lab), '');
  const view = await lab.view();
  assert.equal(view.pending, 'deploy');
  assert.equal(view.stage, 'deploy');
  const file = join(lab.root, 'deployment/deploy.mjs');
  const source = readFileSync(file, 'utf8');
  writeFileSync(file, source + '\n');
  assert.equal((await command(lab, { action: 'reconcile' }, view.revision)).status, 409);
  assert.equal(remote(lab), '');
  writeFileSync(file, source);
  assert.equal((await command(lab, { action: 'merge' }, view.revision)).status, 409);
  const next = await lab.send('reconcile', {}, view.revision, 'reconcile-delivery');
  assert.equal(next.stage, 'done');
  assert.equal(remote(lab), run.head);
  assert.equal(lab.git(bare(lab), 'reflog', 'show', '--format=%H', 'main'), run.head);
});
