import assert from 'node:assert/strict';
import { hash, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { stringify } from 'yaml';
import { message } from './conversation.mjs';
import { changeTicket } from './pins.mjs';
import { isolated, transitionLab } from './transition.mjs';

test('AG-224 · accept one verified completion, keep the duplicate and replay a lost response after restart', isolated, async t => {
  const { check, history, read, propose, restart, invoke, id, git, knowledge, workspace } = await transitionLab(t);
  const ticket = read();
  const refs = git('show-ref');
  const result = check();
  const key = randomUUID();
  const before = history();
  assert.equal(before.check.run, result.run_id);
  assert.deepEqual(before.attempts, []);
  const first = propose('passed', result.run_id, ['--request-id', key]);
  assert.equal(first.transition.outcome, 'applied');
  assert.equal(first.transition.from, 'test');
  assert.equal(first.transition.to, 'review');
  assert.equal(first.visit_id, ticket.visit_id);
  const next = read();
  assert.equal(next.stage, 'review');
  assert.notEqual(next.visit_id, ticket.visit_id);
  assert.equal(next.visit_id, first.transition.next_visit);
  assert.notEqual(next.context_id, ticket.context_id);
  assert.equal(next.workflow_snapshot, ticket.workflow_snapshot);
  await restart();
  assert.deepEqual(propose('passed', result.run_id, ['--request-id', key]), first);
  assert.equal(propose('failed', result.run_id, ['--request-id', key], 1).code, 'requestConflict');
  const duplicate = propose('passed', result.run_id);
  assert.equal(duplicate.transition.outcome, 'duplicate');
  assert.equal(duplicate.transition.original, first.id);
  assert.deepEqual(read(), next);
  const journal = history();
  assert.deepEqual(journal.attempts, [first, duplicate]);
  for (const m of journal.attempts) {
    assert.equal(m.kind, 'transition');
    assert.equal(m.author, 'agent:cli');
    assert.ok(Number.isFinite(Date.parse(m.at)));
    assert.equal(m.run_id, result.run_id);
    assert.equal(m.transition.worker, result.worker);
    assert.equal(m.transition.workflow_revision, ticket.workflow_revision);
    assert.equal(m.transition.workflow_digest, ticket.workflow_digest);
    assert.equal(m.transition.candidate_revision, result.candidate);
    assert.match(m.transition.knowledge_revision, /^[a-f0-9]{64}$/);
    assert.equal(m.transition.evidence[0].id, result.run_id);
    assert.equal(m.transition.evidence[0].exit_code, 0);
    assert.ok(readFileSync(join(knowledge, 'tickets', id, 'messages', m.id + '.md'), 'utf8').includes(result.run_id));
  }
  assert.ok(!JSON.stringify(journal).includes(workspace.path));
  assert.deepEqual(invoke(['ticket', 'thread', id]).messages, journal.attempts);
  assert.equal(git('show-ref'), refs);
});

test('DV-FLOW-03 · reject invented evidence, mismatched results and attempts to issue a human decision', isolated, async t => {
  const { input, check, read, propose, history } = await transitionLab(t);
  const before = read();
  const wrong = propose('passed', 'run-no-check', [], 1);
  assert.equal(wrong.transition.code, 'checkRequired');
  const run = check();
  assert.equal(propose('failed', run.run_id, [], 1).transition.code, 'checkMismatch');
  writeFileSync(input, 'Changed after test');
  assert.equal(propose('passed', run.run_id, [], 1).transition.code, 'checkStale');
  assert.deepEqual(read(), before);
  assert.deepEqual(history().attempts.map(m => m.transition.outcome), ['blocked', 'blocked', 'blocked']);
  for (const stage of ['spec', 'validation']) {
    const other = await transitionLab(t, stage);
    const prior = other.read();
    const denied = other.propose('approved', 'run-forged', [], 1);
    assert.equal(denied.author, 'agent:cli');
    assert.equal(denied.transition.outcome, 'blocked');
    assert.equal(denied.transition.code, 'humanRequired');
    assert.deepEqual(other.read(), prior);
    assert.deepEqual(other.history().attempts, [denied]);
    const fake = await other.connection().request(other.route,
      message({ result: 'approved', actor: 'local:owner' }, other.history().revision));
    assert.equal(fake.status, 400);
    assert.equal(other.history().attempts.length, 1);
    assert.equal((await other.connection().request(other.route, { headers: { authorization: '' } })).status, 403);
  }
});

test('DV-FLOW-05 · route a failed run to the pinned exit even after a project workflow edit', isolated, async t => {
  const lab = await transitionLab(t, 'test', flow => {
    flow.stages.find(s => s.id === 'test').transitions.failed = 'dev';
  });
  const { flow, workflow, input, check, read, propose } = lab;
  writeFileSync(input, 'Letter');
  const run = check(1);
  assert.equal(run.exit_code, 7);
  flow.version++;
  flow.stages.find(s => s.id === 'test').transitions.failed = 'fix';
  writeFileSync(workflow, stringify(flow));
  const message = propose('failed', run.run_id);
  assert.equal(message.transition.to, 'dev');
  assert.equal(message.transition.evidence[0].exit_code, 7);
  assert.equal(read().stage, 'dev');
  assert.equal(read().workflow_revision, 'standard-sdd@4');
});

test('DV-NFR-05 · a changed visit, stale review or unmapped exit keeps the current stage intact', isolated, async t => {
  const lab = await transitionLab(t);
  const { check, read, history, request, propose } = lab;
  const run = check();
  const before = history();
  changeTicket(lab, { visit_id: 'visit-replaced' });
  const current = read();
  const stale = await request({ result: 'passed', run_id: run.run_id }, before.revision);
  assert.equal(stale.transition.code, 'transitionChanged');
  assert.equal(propose('passed', run.run_id, [], 1).transition.code, 'checkStale');
  assert.equal(propose('unrecognized', run.run_id, [], 1).transition.code, 'exitUnavailable');
  assert.deepEqual(read(), current);
  assert.equal(history().attempts.length, 3);
});

test('DV-FLOW-05 · a pinned manual failure destination stays reachable on the same checkout', isolated, async t => {
  const lab = await transitionLab(t, 'test', flow => {
    flow.stages.find(s => s.id === 'test').transitions.failed = 'triage';
    flow.stages.push({ id: 'triage', mode: 'manual', transitions: { completed: 'dev' } });
  });
  writeFileSync(lab.input, 'Letter');
  const failed = lab.check(1);
  const review = await lab.request();
  const receipts = await Promise.all([0, 1].map(() => lab.request({ result: 'failed', run_id: failed.run_id }, review.revision)));
  assert.deepEqual(receipts.map(r => r.transition.outcome).sort(), ['applied', 'duplicate']);
  assert.equal(lab.read().stage, 'triage');
  assert.deepEqual(lab.invoke(['ticket', 'open', lab.id]), lab.workspace);
  const state = lab.history();
  assert.equal(state.status, 'manual');
  assert.equal(lab.propose('completed', undefined, ['--reason', 'Agent triage.'], 1).transition.code, 'humanRequired');
  const move = await lab.request({ result: 'completed', reason: 'Correct the template.' }, state.revision);
  assert.equal(move.transition.to, 'dev');
  assert.equal(lab.history().stage, 'dev');
});

test('DV-NFR-05 · returning to intake cannot detach an existing visit from its worktree', isolated, async t => {
  const lab = await transitionLab(t, 'test', flow => {
    flow.stages.find(s => s.id === 'test').transitions.passed = 'backlog';
  });
  const result = lab.check();
  const before = lab.read();
  assert.equal(lab.propose('passed', result.run_id, [], 1).transition.code, 'exitUnavailable');
  assert.deepEqual(lab.read(), before);
  assert.deepEqual(lab.invoke(['ticket', 'open', lab.id]), lab.workspace);
});

test('DV-NFR-05 · refusals and pauses reference the exact rule file after restart', async t => {
  const lab = await transitionLab(t, 'spec');
  const current = lab.read();
  const original = readFileSync(join(lab.knowledge, 'workflows', 'revisions', current.workflow_snapshot + '.yaml'));
  const refused = lab.propose('approved', undefined, [], 1);
  const pause = lab.invoke(['ticket', 'pause', lab.id, '--reason', 'Check the measurement.']);
  const denied = lab.invoke(['ticket', 'resume', lab.id, '--reason', 'Try again.'], 1);
  assert.deepEqual([refused.transition.code, pause.transition.outcome, denied.transition.code],
    ['humanRequired', 'applied', 'humanRequired']);
  await lab.restart();
  const audit = lab.history().attempts;
  assert.equal(audit.length, 3);
  assert.deepEqual(lab.invoke(['ticket', 'thread', lab.id]).messages, audit);
  for (const entry of audit) {
    const evidence = entry.transition.evidence.find(item => item.kind === 'workflow');
    assert.ok(evidence, 'Identify the verified workflow even without a check or human decision.');
    assert.equal(evidence.id, current.workflow_revision);
    assert.equal(evidence.sha256, hash('sha256', original));
    assert.equal(entry.visit_id, current.visit_id);
    const file = join(lab.knowledge, 'tickets', lab.id, 'messages', entry.id + '.md');
    assert.ok(readFileSync(file, 'utf8').includes(evidence.sha256));
  }
});
