import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import test from 'node:test';
import { transitionLab } from './transition.mjs';

for (const stage of ['fix', 'validation']) {
  test('MT-GRAPH-003 · a human reason ends ' + stage + ' while preserving the conversation and checkout', async t => {
    const lab = await transitionLab(t, stage);
    const { id, input, workspace, invoke, git } = lab;
    const priority = join(lab.knowledge, 'planning/backlog.yaml');
    mkdirSync(join(lab.knowledge, 'planning'), { recursive: true });
    writeFileSync(priority, stringify({ schema_version: 1, revision: 1, version_order: [null], ranks: {}, immediate: [id] }));
    const comment = invoke(['ticket', 'comment', id, '--text', 'Keep the paper measurements.']);
    writeFileSync(input, 'Custom size');
    const original = lab.read();
    const refs = git('show-ref');
    const trees = git('worktree', 'list', '--porcelain');
    const snapshots = () => git('-C', workspace.path, 'status', '--porcelain');
    const dirty = snapshots();
    assert.match(dirty, /paper.txt/);
    const reason = 'The printer contract changed.';
    const view = await lab.request();
    assert.equal(view.transitions.abandon, 'abandoned');
    assert.equal(lab.propose('abandon', null, ['--reason', reason], 1).transition.code, 'humanRequired');
    assert.equal((await lab.request({ result: 'abandon' }, view.revision)).transition.code, 'reasonRequired');
    writeFileSync(input, 'New custom size');
    const body = { result: 'abandon', reason };
    assert.equal((await lab.request(body, view.revision)).transition.code, 'transitionChanged');
    const fresh = await lab.request();
    const result = await lab.request(body, fresh.revision, 'stop-once');
    assert.equal(result.author, 'local:owner');
    assert.equal(result.transition.outcome, 'applied');
    assert.equal(result.transition.reason, reason);
    assert.equal(result.transition.from, stage);
    assert.equal(result.transition.to, 'abandoned');
    assert.equal(result.transition.integration, undefined);
    assert.equal(result.transition.approval, undefined);
    await lab.restart();
    assert.deepEqual(await lab.request(body, fresh.revision, 'stop-once'), result);
    const after = lab.read();
    const plan = parse(readFileSync(priority, 'utf8'));
    assert.equal(plan.immediate.includes(id), false);
    assert.deepEqual(plan.immediate_history.map(entry => entry.action), ['closed']);
    assert.equal(after.status, 'abandoned');
    assert.equal(after.stage, 'abandoned');
    assert.notEqual(after.visit_id, original.visit_id);
    assert.deepEqual(after.source, original.source);
    assert.equal(lab.history().attempts.filter(m => m.transition.outcome === 'applied').length, 1);
    const terminal = await lab.request();
    assert.equal(terminal.mode, 'terminal');
    assert.equal((await lab.request(body, terminal.revision)).transition.code, 'exitUnavailable');
    assert.equal(invoke(['ticket', 'open', id], 1).code, 'abandoned');
    const thread = invoke(['ticket', 'thread', id]);
    assert.ok(thread.messages.some(m => m.id === comment.id));
    assert.ok(thread.messages.some(m => m.id === result.id && m.text.includes(reason)));
    assert.equal(git('show-ref'), refs);
    assert.equal(git('worktree', 'list', '--porcelain'), trees);
    assert.equal(snapshots(), dirty);
    assert.equal(readFileSync(join(workspace.path, 'paper.txt'), 'utf8'), 'New custom size');
    assert.deepEqual(invoke(['ticket', 'runs', id]), []);
  });
}

test('REQ-GRAPH-003 · a label cannot turn a delivery, unreviewed route or paused card into abandonment', async t => {
  const lab = await transitionLab(t, 'fix', flow => {
    const exits = flow.stages.find(s => s.id === 'fix').transitions;
    exits.abandon = 'done';
    exits.bypass = 'abandoned';
  });
  const attempt = async result => (await lab.request({ result, reason: 'Record the decision.' }, (await lab.request()).revision)).transition;
  for (const result of ['abandon', 'bypass']) assert.equal((await attempt(result)).outcome, 'blocked');
  await lab.request({ action: 'pause', reason: 'Check the visit.' }, (await lab.request()).revision);
  assert.equal((await attempt('abandon')).code, 'interventionPending');
  assert.equal(lab.read().stage, 'fix');
});
