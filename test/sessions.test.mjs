import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { cli, command } from './helpers.mjs';

const workspace = { base: 'a', candidate: 'b', knowledge: 'k', tracked: 't', untracked: 'u' };
const binding = {
  project: 'demo', ticket: 'DV-043', context_id: 'context-a', worker: 'local', repository: 'source',
  worktree: 'instance-a', runner: 'test-local', role: 'implementation', agent_id: 'developer',
  profile_revision: '2', session_group: 'implementation', provider: 'offline', model: 'test',
  workflow_revision: 'standard@4', instruction_digest: 'instructions', allowed_context: 'code',
  allowed_tools: 'edit', workspace
};
const ready = { exclusive: true, process_reconciled: true, workspace_verified: true, checkpoint_ready: true,
  resume_available: true };
const dev = { policy: 'resume_if_compatible', visit: 'dev-1', binding, checks: { ...ready, first_visit: true } };
const fix = { ...dev, visit: 'fix-1', checks: ready };
const handle = 'private-test-handle';

function lab(t) {
  const root = mkdtempSync(join(tmpdir(), 'dotvibe session '));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  return root;
}

async function setup(file = ':memory:') {
  const { Sessions } = await import('../dist/packages/core/sessions.js');
  const db = new DatabaseSync(file);
  return { db, sessions: new Sessions(db) };
}

test('AG-212 · replay reports a redacted role table without worker or project writes', t => {
  const root = lab(t);
  const example = fileURLToPath(new URL('../.vibe/examples/session-replay.yaml', import.meta.url));
  const result = command(root, process.execPath, [cli, 'session', 'replay', example, '--home', root, '--json']);
  assert.deepEqual(readdirSync(root), []);
  const report = JSON.parse(result.stdout);
  assert.equal(report.simulation, true);
  assert.deepEqual(report.steps.map(s => [s.ticket, s.stage, s.role, s.mode]), [
    ['DV-043', 'dev', 'implementation', 'fresh'],
    ['DV-043', 'test', null, 'none'],
    ['DV-043', 'fix', 'implementation', 'resume'],
    ['DV-043', 'review', 'reviewer', 'fresh_independent'],
    ['DV-044', 'dev', 'implementation', 'fresh']
  ]);
  assert.deepEqual(report.steps[2].inputs, ['verified_updates']);
  assert.doesNotMatch(result.stdout, /handle|worktree|session_id|context_id|run_id/);
  const bad = join(root, 'bad.yaml');
  writeFileSync(bad, 'steps: []\nsecret: do-not-print\n');
  const failed = command(root, process.execPath, [cli, 'session', 'replay', bad, '--json'], 1);
  assert.equal(JSON.parse(failed.stderr.split('\n').find(line => line.startsWith('{'))).code, 'invalidReplay');
  assert.doesNotMatch(failed.stderr, /do-not-print/);
});

test('REQ-CTX-001 · persist completed bindings and select only the exact developer across visits', async t => {
  const file = join(lab(t), 'worker.sqlite');
  const first = await setup(file);
  const a = first.sessions.reserve(dev);
  assert.equal(a.decision.mode, 'fresh');
  assert.equal(a.launch.resumeHandle(), undefined);
  const after = { ...workspace, tracked: 'edited' };
  first.sessions.finish(a.launch.run_id, after, handle);
  assert.equal(first.sessions.reserve({ policy: 'none' }).decision.mode, 'none');
  const sibling = first.sessions.reserve({ ...dev, binding: { ...binding, ticket: 'DV-044',
    context_id: 'context-b', worktree: 'instance-b' } });
  assert.equal(sibling.decision.mode, 'fresh');
  first.sessions.finish(sibling.launch.run_id, workspace, 'unrelated');
  first.db.close();

  const { sessions, db } = await setup(file);
  t.after(() => db.close());
  const retry = sessions.reserve({ ...fix, binding: { ...binding, workspace: after } });
  assert.deepEqual(retry.decision, { mode: 'resume', reason: 'compatible', inputs: ['verified_updates'] });
  assert.notEqual(retry.launch.run_id, a.launch.run_id);
  assert.equal(retry.launch.resumeHandle(), handle);
  assert.doesNotMatch(JSON.stringify(retry), /private-test-handle/);
  sessions.finish(retry.launch.run_id, after, handle);
  const review = { ...dev, policy: 'fresh_independent', binding: { ...binding, role: 'reviewer', agent_id: 'reviewer',
    session_group: 'review', context_id: 'review-a', allowed_tools: 'read-only' } };
  assert.equal(sessions.reserve(review).decision.reason, 'review_scope_unavailable');
  for (const visit of ['r1', 'r2']) {
    const plan = sessions.reserve({ ...review, visit, checks: { ...ready, review_scope_enforced: true } });
    assert.equal(plan.decision.mode, 'fresh_independent');
    assert.deepEqual(plan.decision.inputs, ['approved_criteria', 'approved_decisions', 'related_contracts',
      'candidate_diff', 'permitted_source', 'test_evidence']);
    assert.equal(plan.launch.resumeHandle(), undefined);
    sessions.finish(plan.launch.run_id, after, 'review-' + visit);
  }
  assert.equal(sessions.reserve({ ...review, policy: 'resume_if_compatible' }).decision.mode, 'pause');
});

test('REQ-CTX-001 · fresh starts a new Spec visit but a verified reply resumes the same visit', async t => {
  const { sessions, db } = await setup();
  t.after(() => db.close());
  const spec = { ...dev, policy: 'fresh', visit: 'spec-1',
    binding: { ...binding, role: 'analysis', agent_id: 'analyst', session_group: 'spec' } };
  const initial = sessions.reserve(spec);
  assert.equal(initial.decision.mode, 'fresh');
  sessions.finish(initial.launch.run_id, workspace, handle);
  const next = sessions.reserve({ ...spec, checks: ready });
  assert.equal(next.decision.mode, 'resume');
  assert.equal(next.launch.resumeHandle(), handle);
  sessions.finish(next.launch.run_id, workspace, handle);
  const changed = sessions.reserve({ ...spec, visit: 'spec-2', checks: ready });
  assert.equal(changed.decision.mode, 'fresh');
  assert.equal(changed.launch.resumeHandle(), undefined);
});

test('REQ-CTX-002 · change one input at a time and require verified recovery before a fresh start', async t => {
  const { sessions, db } = await setup();
  t.after(() => db.close());
  const first = sessions.reserve(dev);
  sessions.finish(first.launch.run_id, workspace, handle);
  for (const key of Object.keys(binding)) {
    const value = key === 'workspace' ? { ...workspace, untracked: 'edited' } : 'changed';
    const rebound = { ...fix, binding: { ...binding, [key]: value } };
    const refusal = sessions.reserve(rebound);
    assert.equal(refusal.decision.mode, 'pause', key);
    assert.equal(refusal.launch, undefined);
    const recovered = sessions.reserve({ ...rebound, checks: { ...ready, handoff_verified: true } });
    assert.equal(recovered.decision.mode, 'fresh', key);
    assert.match(recovered.decision.reason, /^(changed_|no_bound_session)/);
    assert.equal(recovered.launch.resumeHandle(), undefined);
    sessions.cancelBeforeLaunch(recovered.launch.run_id);
  }
  for (const change of [{ resume_available: false }, { checkpoint_ready: false }, { exclusive: false },
    { process_reconciled: false }, { workspace_verified: false }, { exclusive: 'yes' }]) {
    assert.equal(sessions.reserve({ ...fix, checks: { ...ready, ...change } }).decision.mode, 'pause');
  }
  assert.equal(sessions.reserve({ ...fix, policy: 'invalid' }).decision.mode, 'pause');
  assert.equal(sessions.reserve({ ...dev, binding: { ...binding, model: '' } }).decision.mode, 'pause');
  assert.equal(sessions.reserve({ ...dev, binding: { ...binding, workspace: {} } }).decision.mode, 'pause');
});

test('REQ-CTX-002 · an unresolved launch survives restart and blocks another writer and role', async t => {
  const file = join(lab(t), 'worker.sqlite');
  const first = await setup(file);
  const a = first.sessions.reserve(dev);
  first.db.close();
  const { sessions, db } = await setup(file);
  t.after(() => db.close());
  for (const candidate of [dev, { ...dev, binding: { ...binding, session_group: 'different' } },
    { ...fix, binding: { ...binding, worktree: 'moved' } }]) {
    const refused = sessions.reserve(candidate);
    assert.equal(refused.decision.reason, 'process_uncertain');
    assert.equal(refused.launch, undefined);
  }
  assert.throws(() => sessions.finish(a.launch.run_id, {}, handle));
  assert.equal(sessions.reserve(dev).decision.mode, 'pause');
  sessions.finish(a.launch.run_id, workspace, handle);
  assert.throws(() => sessions.finish(a.launch.run_id, workspace, 'other'));
  assert.equal(sessions.reserve(fix).launch.resumeHandle(), handle);
});

test('REQ-CTX-002 · reject a runner returning a foreign, reused or unexpected handle', async t => {
  const { sessions, db } = await setup();
  t.after(() => db.close());
  const a = sessions.reserve(dev);
  sessions.finish(a.launch.run_id, workspace, handle);
  const b = sessions.reserve({ ...dev, binding: { ...binding, ticket: 'DV-044', context_id: 'context-b' } });
  assert.throws(() => sessions.finish(b.launch.run_id, workspace, handle));
  sessions.finish(b.launch.run_id, workspace, 'other');
  const next = sessions.reserve(fix);
  assert.throws(() => sessions.finish(next.launch.run_id, workspace, 'not-requested'));
  sessions.finish(next.launch.run_id, workspace, handle);
  const reset = sessions.reserve({ ...fix, checks: { ...ready, force_fresh: true, handoff_verified: true } });
  assert.equal(reset.decision.reason, 'explicit_fresh');
  assert.equal(reset.launch.resumeHandle(), undefined);
  assert.throws(() => sessions.finish(reset.launch.run_id, workspace, handle));
  sessions.finish(reset.launch.run_id, workspace, 'new');
  const another = sessions.reserve({ ...dev, binding: { ...binding, ticket: 'DV-045', context_id: 'context-c' } });
  assert.throws(() => sessions.finish(another.launch.run_id, workspace, handle));
});

test('DV-227 · concurrent claims cannot share a live thread or cancel its binding as unstarted', async () => {
  const { db, sessions } = await setup();
  const first = sessions.reserve(dev).launch;
  const second = sessions.reserve({ ...dev, binding: { ...binding, ticket: 'DV-099', worktree: 'instance-b' } }).launch;
  sessions.verify(first.run_id, handle);
  assert.throws(() => sessions.verify(second.run_id, handle), { code: 'sessionConflict' });
  assert.throws(() => sessions.cancelBeforeLaunch(first.run_id), { code: 'sessionConflict' });
  assert.throws(() => sessions.finish(first.run_id, workspace, 'another'), { code: 'sessionConflict' });
  sessions.interrupted(first.run_id);
  assert.throws(() => sessions.verify(second.run_id, handle), { code: 'sessionConflict' });
  sessions.cancelBeforeLaunch(second.run_id);
  assert.equal(db.prepare('SELECT count(*) n FROM thread_leases').get().n, 0);
  db.close();
});
