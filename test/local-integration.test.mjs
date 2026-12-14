import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parse, stringify } from 'yaml';
import { changeTicket } from './pins.mjs';
import { isolated } from './transition.mjs';
import { approveFixture, integrationLab } from './integration.mjs';

const request = v => ({ result: 'merged', candidate: v.integration.digest,
  decision: v.integration.decision.digest, reason: 'Apply the reviewed change to the test branch.' });
const writes = lab => lab.git('reflog', 'show', '--format=%gs', 'refs/heads/' + lab.target)
  .split('\n').filter(line => line.startsWith('dotvibe integration '));
const journal = lab => new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));

// Exercise local Git in a fresh fixture. A synthetic viewer is never evidence of human approval.
test('DV-249 · fast-forward the reviewed local target once and preserve all other refs and files', isolated, async t => {
  const lab = await integrationLab(t);
  const primary = lab.git('rev-parse', 'main');
  const view = await approveFixture(lab);
  const approved = view.integration;
  const body = request(view);
  const plan = join(lab.knowledge, 'planning/backlog.yaml');
  mkdirSync(join(lab.knowledge, 'planning'), { recursive: true });
  const data = { schema_version: 1, revision: 1, version_order: [null], ranks: {}, immediate: [lab.id] };
  writeFileSync(plan, stringify(data));
  assert.equal(lab.propose('merged', undefined, [], 1).transition.code, 'humanRequired');
  for (const invalid of [{ decision: undefined }, { candidate: 'e'.repeat(64) }, { decision: 'f'.repeat(64) }]) {
    const blocked = await lab.request({ ...body, ...invalid }, view.revision);
    assert.equal(blocked.transition.outcome, 'blocked');
    assert.equal(lab.tip(), lab.base);
  }
  assert.equal((await lab.request({ ...body, reason: undefined }, view.revision)).transition.code, 'reasonRequired');
  const [a, b] = await Promise.all(['one', 'two'].map(key => lab.request(body, view.revision, key)));
  const applied = [a, b].find(m => m.transition.outcome === 'applied');
  assert.equal([a, b].filter(m => m.transition.outcome === 'blocked').length, 1);
  assert.equal(applied.transition.to, 'done');
  const receipt = applied.transition.integration;
  assert.equal(receipt.decision, approved.decision.id);
  assert.equal(receipt.decision_digest, approved.decision.digest);
  assert.equal(receipt.target, lab.target);
  assert.equal(receipt.base, lab.base);
  assert.equal(receipt.candidate, approved.candidate);
  assert.equal(receipt.patch_digest, approved.patch_digest);
  assert.equal(receipt.test_run, approved.check.run_id);
  assert.equal(applied.author, 'local:owner');
  assert.deepEqual(writes(lab), ['dotvibe integration ' + receipt.operation]);
  assert.equal(lab.tip(), approved.candidate);
  assert.equal(lab.git('rev-parse', 'main'), primary);
  assert.equal(lab.git('rev-parse', 'HEAD'), primary);
  assert.equal(lab.work('rev-parse', 'HEAD'), approved.candidate);
  assert.equal(lab.work('status', '--porcelain'), '');
  assert.equal(lab.read().status, 'done');
  const after = parse(readFileSync(plan, 'utf8'));
  assert.ok(!after.immediate.includes(lab.id));
  assert.equal(after.immediate_history.at(-1).action, 'closed');
  await lab.restart();
  assert.deepEqual(await lab.request(body, view.revision, a === applied ? 'one' : 'two'), applied);
  const done = await lab.request();
  assert.equal(done.stage, 'done');
  assert.equal(done.integration, null);
  assert.equal((await lab.request({ action: 'pause', reason: 'Pause.' }, done.revision)).transition.outcome, 'blocked');
  assert.equal(lab.read().stage, 'done');
  assert.equal(lab.read().status, 'done');
  assert.equal(lab.history().attempts.filter(m => m.transition.integration).length, 1);
  assert.equal(writes(lab).length, 1);
});

test('DV-GH-02 · recheck the selected branch, checked files and target at the last request', isolated, async t => {
  const lab = await integrationLab(t);
  const view = await approveFixture(lab);
  const body = request(view);
  lab.git('switch', '-q', lab.target);
  assert.equal((await lab.request(body, view.revision)).transition.outcome, 'blocked');
  assert.equal(lab.tip(), lab.base);
  lab.git('switch', '-q', 'main');
  assert.equal((await lab.request()).integration.state, 'merge');
  lab.edit('paper.txt', 'Letter');
  assert.equal((await lab.request(body, view.revision)).transition.outcome, 'blocked');
  lab.edit('paper.txt', 'A4');
  assert.equal((await lab.request(body, view.revision)).transition.outcome, 'blocked');
  assert.equal(lab.tip(), lab.base);
  assert.equal(writes(lab).length, 0);
});

test('DV-249 · a moved target or an identical out-of-band update cannot be reported as our integration', isolated, async t => {
  const lab = await integrationLab(t);
  const view = await approveFixture(lab);
  lab.git('update-ref', '-m', 'External tool', 'refs/heads/' + lab.target, view.integration.candidate, lab.base);
  const attempt = await lab.request(request(view), view.revision);
  assert.equal(attempt.transition.outcome, 'blocked');
  assert.equal(attempt.transition.integration, undefined);
  assert.equal(lab.read().stage, 'merge');
  assert.equal(lab.tip(), view.integration.candidate);
  assert.equal(writes(lab).length, 0);
});

test('DV-NFR-05 · restore the original receipt after SQLite fails immediately after the Git write', isolated, async t => {
  const lab = await integrationLab(t);
  const view = await approveFixture(lab);
  const db = journal(lab);
  db.exec(`CREATE TRIGGER stop_export BEFORE INSERT ON ticket_updates
    BEGIN SELECT RAISE(ABORT, 'out of space'); END`);
  const body = request(view);
  await lab.request(body, view.revision, 'lost', 409);
  assert.equal(lab.tip(), view.integration.candidate);
  assert.equal(lab.read().stage, 'merge');
  assert.equal(writes(lab).length, 1);
  assert.equal(db.prepare('SELECT count(*) AS n FROM commands WHERE id = ?').get('lost').n, 0);
  db.exec('DROP TRIGGER stop_export');
  db.close();
  await lab.restart();
  const response = await lab.connection().request('/v1/board');
  assert.equal((await response.json()).tickets.find(t => t.id === lab.id).stage, 'done');
  const restored = await lab.request(body, view.revision, 'lost');
  assert.equal(restored.transition.outcome, 'applied');
  assert.equal(restored.author, 'local:owner');
  assert.equal(restored.transition.integration.decision_digest, body.decision);
  assert.equal(writes(lab)[0], 'dotvibe integration ' + restored.transition.integration.operation);
  assert.deepEqual(lab.history().attempts.filter(a => a.transition.integration), [restored]);
  assert.equal(writes(lab).length, 1);
});

test('DV-NFR-05 · an intervening writer prevents an uncertain receipt from closing the ticket', isolated, async t => {
  const lab = await integrationLab(t);
  const view = await approveFixture(lab);
  const db = journal(lab);
  db.exec(`CREATE TRIGGER no_commit BEFORE INSERT ON ticket_updates
    BEGIN SELECT RAISE(ABORT, 'disk full'); END`);
  const body = request(view);
  await lab.request(body, view.revision, 'interrupted', 409);
  assert.equal(writes(lab).length, 1);
  db.exec('DROP TRIGGER no_commit');
  db.close();
  const ref = 'refs/heads/' + lab.target;
  lab.git('update-ref', '-m', 'Another writer', ref, lab.base, view.integration.candidate);
  lab.git('update-ref', '-m', 'External acceptance', ref, view.integration.candidate, lab.base);
  await lab.restart();
  const pending = await lab.request();
  assert.equal(pending.stage, 'merge');
  assert.ok(pending.integration.blockers.includes('uncertainCommand'));
  assert.equal((await lab.request(body, pending.revision, 'other')).transition.outcome, 'blocked');
  assert.equal(lab.tip(), view.integration.candidate);
  assert.equal(writes(lab).length, 1);
});

test('DV-249 · a transition ceiling or an unsupported terminal prevents any reference write', isolated, async t => {
  for (const setup of [flow => { flow.retry_policy.max_total_transitions = 4; },
    flow => { flow.stages.find(s => s.id === 'merge').transitions.merged = 'abandoned'; }]) {
    const lab = await integrationLab(t, 'trial', setup);
    const view = await approveFixture(lab);
    const saved = await lab.request(request(view), view.revision);
    assert.equal(saved.transition.outcome, 'blocked');
    assert.equal(lab.tip(), lab.base);
    assert.equal(writes(lab).length, 0);
  }
});

test('DV-317 · a local integration receipt releases a child on the same target', isolated, async t => {
  const lab = await integrationLab(t);
  const dependent = lab.invoke(['ticket', 'create', '--type', 'feature', '--title', 'Use the shared defaults', '--branch', lab.target]);
  changeTicket({ ticket: join(lab.knowledge, 'tickets', dependent.id, 'ticket.md') }, { depends_on: [lab.id] });
  const view = await approveFixture(lab);
  lab.invoke(['ticket', 'open', dependent.id], 1);
  assert.equal(lab.invoke(['ticket', 'show', dependent.id]).stage, 'backlog');
  const message = await lab.request(request(view), view.revision);
  assert.equal(message.transition.outcome, 'applied');
  assert.equal(lab.invoke(['ticket', 'open', dependent.id]).base, view.integration.candidate);
  assert.equal(lab.invoke(['ticket', 'show', dependent.id]).stage, 'spec');
});
