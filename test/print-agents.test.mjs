import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { post } from './print-lab.mjs';
import { agentProject } from './workflow-runner.mjs';

const answered = v => v.run?.question === 'What should the new option do?';
const proposal = v => v.stage === 'spec' && v.changes.length;
const design = v => v.stage === 'design' && v.changes.length;
const merge = v => v.stage === 'merge';
const stopped = v => !!v.run.blocked;
const proof = { text: 'Add an optional Proof label to the SVG.' };

test('DV-288 · explicit grant, real Git, scoped calls and a fresh review after a finding (test transport)', async t => {
  const lab = await agentProject(t, 'finding');
  const base = lab.git(lab.repo, 'rev-parse', 'main');
  assert.equal((await lab.board()).print_agents, 'codex');
  const prepared = await lab.send('start');
  assert.equal(prepared.stage, 'spec');
  assert.equal(prepared.run.turns.total, 0);
  assert.deepEqual(prepared.profiles.map(p => p.model),
    ['gpt-6.3-astra', 'gpt-6.2-sol', 'gpt-6.2-sol', 'gpt-6.3-astra', 'gpt-6.2-sol']);
  await lab.send('note', { text: 'Internal only. Never send this.' });
  assert.equal(lab.calls().length, 0);
  const grant = post({ action: 'discuss', turns: 8 }, (await lab.view()).revision);
  for (let i = 0; i < 2; i++) assert.equal((await lab.request(lab.route, grant)).status, 200);
  const question = await lab.until(answered);
  assert.equal(question.run.turns.remaining, 7);
  assert.equal(question.changes.length, 0);
  assert.equal(lab.calls().length, 1);
  await lab.restart();
  await lab.send('message', proof);
  const first = await lab.until(proposal);
  assert.match(first.changes[0].patch, /optional third/);
  const second = lab.calls()[1];
  assert.ok(second.resume);
  assert.equal(second.input.request, proof.text);
  assert.equal(second.input.source, undefined, 'compatible chat resume carries only the new message');
  assert.equal(second.input.criteria, undefined);
  const spec = await lab.send('approveSpec');
  assert.equal(spec.stage, 'design');
  const draft = await lab.until(design);
  assert.match(draft.changes[0].patch, /opt-in title/);
  const specCommit = draft.run.spec;
  assert.equal(lab.git(lab.repo, 'show', specCommit + ':' + first.changes[0].path), first.changes[0].after.trimEnd());
  await lab.send('approveDesign');
  const reviewed = await lab.until(merge);
  const { run } = reviewed;
  assert.equal(lab.git(lab.repo, 'show', run.design + ':' + draft.changes[0].path), draft.changes[0].after.trimEnd());
  assert.equal(lab.git(lab.repo, 'rev-parse', 'main'), base);
  assert.equal(lab.git(lab.repo, 'rev-parse', run.design + '^'), specCommit);
  assert.equal(lab.git(lab.repo, 'rev-list', '--count', base + '..' + run.head), '5');
  const calls = lab.calls();
  assert.deepEqual(calls.map(c => c.stage), ['spec', 'spec', 'design', 'test_definition', 'dev', 'review', 'dev', 'review']);
  assert.deepEqual(calls.map(c => c.resume), [false, true, false, false, false, false, true, false]);
  assert.doesNotMatch(JSON.stringify(calls), /Internal only/);
  assert.match(JSON.stringify(calls[6].input), /Remove the empty string default/);
  for (const { input, ephemeral } of calls.filter(c => c.stage === 'review')) {
    assert.ok(ephemeral);
    assert.doesNotMatch(JSON.stringify(input), /the new option|Never send|Remove the empty string default|Limit the new title/);
    assert.equal(input.focused.commit, input.candidate);
    assert.match(input.diff, /Proof/);
  }
  assert.equal(run.turns.remaining, 0);
  assert.equal(run.live.attempts.length, 8);
  assert.deepEqual(run.checks.map(c => c.outcome), ['FAIL', 'PASS', 'PASS', 'PASS']);
  assert.equal(run.checks.at(-1).scope, 'global');
  assert.equal(run.checks.at(-1).commit, run.head);
  assert.ok(run.checks.at(-1).cases.length > run.checks[1].cases.length);
  assert.equal(run.history.filter(h => h.stage === 'review' && !h.resumed).length, 2);
  assert.match(reviewed.delivery.patch, /proof label|Proof/);
  const exported = readFileSync(join(lab.repo, '.vibe/tickets', lab.id, 'run.yaml'), 'utf8');
  assert.doesNotMatch(JSON.stringify(reviewed) + exported, /private-fixture-|turn-fixture-private|auth\.json/);
  assert.equal(lab.git(lab.root + '/delivery.git', 'for-each-ref', 'refs/heads/main'), '');
  await lab.send('merge');
  assert.equal(lab.git(lab.repo, 'rev-parse', 'main'), run.head);
  await lab.send('deploy');
  assert.equal(lab.git(lab.root + '/delivery.git', 'rev-parse', 'main'), run.head);
  assert.equal((await lab.view()).stage, 'done');
  assert.equal(lab.calls().length, 8);
});

test('DV-288 · queue one reply, reject a stale grant and stop at the exact shared ceiling', async t => {
  const lab = await agentProject(t, 'queue');
  const first = await lab.send('start');
  await lab.send('discuss', { turns: 2 });
  await lab.until(v => v.activity === 'turn_started');
  const key = randomUUID();
  const current = await lab.view();
  await lab.send('message', proof, current.revision, key);
  await lab.send('message', proof, current.revision, key);
  await lab.send('note', { text: 'Keep this off the wire.' });
  assert.notEqual((await lab.request(lab.route, post({ action: 'discuss', turns: 10 }, first.revision))).status, 200);
  const answered = await lab.until(proposal);
  assert.equal(answered.run.turns.remaining, 0);
  assert.equal(lab.calls().length, 2);
  assert.doesNotMatch(JSON.stringify(lab.calls()), /off the wire/);
  assert.equal(answered.messages.filter(m => m.text === proof.text).length, 1);
  await lab.send('approveSpec');
  await lab.restart();
  assert.equal(lab.calls().length, 2);
  const empty = await lab.view();
  assert.equal(empty.stage, 'design');
  assert.deepEqual(empty.changes, []);
  assert.notEqual((await lab.request(lab.route, post({ action: 'approveDesign' }, empty.revision))).status, 200);
  await lab.send('discuss', { turns: 1 });
  assert.equal((await lab.until(design)).run.turns.remaining, 0);
  assert.equal(lab.calls().length, 3);
});

for (const mode of ['missing', 'broken', 'wait']) {
  test('DV-288 · ' + mode + ' stops without fallback, hidden data, new work or a decision', async t => {
    const lab = await agentProject(t, mode);
    const started = await lab.send('start');
    await lab.send('discuss', { turns: 3 });
    if (mode === 'wait') {
      await lab.until(v => v.activity === 'turn_started');
      await lab.send('stop');
    }
    const blocked = await lab.until(stopped);
    assert.equal(blocked.run.head, started.run.head);
    assert.equal(blocked.stage, 'spec');
    assert.equal(blocked.changes.length, 0);
    assert.equal(blocked.run.turns.remaining, 2);
    assert.doesNotMatch(JSON.stringify(blocked), /private-fixture-|turn-fixture-private/);
    await lab.restart();
    assert.equal(lab.calls().length, mode === 'missing' ? 0 : 1);
    assert.equal((await lab.view()).run.turns.remaining, 2);
    if (mode === 'wait') {
      await lab.send('retry');
      await lab.until(answered);
      assert.equal(lab.calls().length, 2);
      assert.equal(lab.calls()[1].resume, false, 'a cancelled request cannot confirm a native handle');
    }
  });
}

test('DV-288 · a stopped worker never sends a reserved call twice', async t => {
  const lab = await agentProject(t, 'wait');
  await lab.send('start');
  await lab.send('discuss', { turns: 2 });
  await lab.until(v => v.activity === 'turn_started');
  await lab.interrupt();
  const blocked = await lab.until(stopped);
  assert.equal(blocked.run.live.attempts.at(-1).status, 'interrupted');
  assert.equal(blocked.run.turns.remaining, 1);
  assert.equal(lab.calls().length, 1);
  await lab.restart();
  assert.equal(lab.calls().length, 1);
  await lab.send('retry');
  await lab.until(answered);
  assert.equal(lab.calls().length, 2);
});

test('DV-288 · a changed runner requires fresh authorization before sending to a new context', async t => {
  const lab = await agentProject(t);
  await lab.send('start');
  await lab.send('discuss', { turns: 4 });
  await lab.until(answered);
  const { chmodSync } = await import('node:fs');
  chmodSync(join(lab.home, 'test-codex'), 0o500);
  await lab.send('message', proof);
  const blocked = await lab.until(stopped);
  assert.equal(lab.calls().length, 1);
  assert.equal(blocked.run.live.needsGrant, true);
  await lab.send('discuss', { turns: 1 });
  await lab.until(proposal);
  assert.equal(lab.calls().length, 2);
  assert.equal(lab.calls()[1].resume, false);
});

test('DV-288 · return a reviewed change to the developer from chat without merging stale work', async t => {
  const lab = await agentProject(t);
  await lab.send('start');
  await lab.send('discuss', { turns: 9 });
  await lab.until(answered);
  await lab.send('message', proof);
  await lab.until(proposal);
  await lab.send('approveSpec');
  await lab.until(design);
  await lab.send('approveDesign');
  const first = await lab.until(merge);
  const input = 'Remove the empty string default.';
  await lab.send('message', { text: input });
  assert.notEqual((await lab.request(lab.route, post({ action: 'merge' }, first.revision))).status, 200);
  const revised = await lab.until(merge);
  assert.notEqual(first.run.head, revised.run.head);
  assert.equal(lab.git(lab.repo, 'rev-parse', 'main'), first.run.base);
  const [developer, reviewer] = lab.calls().slice(-2);
  assert.equal(developer.input.finding, input);
  assert.ok(developer.resume);
  assert.equal(reviewer.stage, 'review');
  assert.ok(!reviewer.resume && reviewer.ephemeral);
  assert.equal(revised.run.checks.at(-1).commit, revised.run.head);
});

test('DV-288 · no provider configuration grants no turns and never starts the offline adapter', async t => {
  const { printLab } = await import('./print-lab.mjs');
  const lab = await printLab(t, { agents: 'codex' });
  const start = await lab.send('start');
  const response = await lab.request(lab.route, post({ action: 'discuss', turns: 2 }, start.revision));
  assert.equal((await response.json()).code, 'providerDisabled');
  const view = await lab.view();
  assert.equal(view.run.turns.total, 0);
  assert.deepEqual(view.run.live.attempts, []);
  assert.equal(view.run.question, null);
  assert.equal(view.changes.length, 0);
});

for (const mode of ['correction', 'retry']) {
  test('DV-288 · resume development after a ' + mode + ' with fresh evidence (test transport)', async t => {
    const lab = await agentProject(t, mode);
    await lab.send('start');
    await lab.send('discuss', { turns: 7 });
    await lab.until(answered);
    await lab.send('message', proof);
    await lab.until(proposal);
    await lab.send('approveSpec');
    await lab.until(design);
    await lab.send('approveDesign');
    const { run } = await lab.until(merge);
    assert.deepEqual(run.checks.map(c => c.outcome), ['FAIL', 'FAIL', 'PASS', 'PASS']);
    const [first, second] = run.history.filter(h => h.stage === 'dev');
    assert.equal(first.context, second.context);
    assert.equal(first.outcome, 'failed');
    assert.equal(second.resumed, true);
    assert.equal(second.input_check, first.check);
    assert.equal(lab.calls()[5].input.results.some(c => c.outcome === 'FAIL'), true);
    if (mode === 'correction') {
      assert.deepEqual(first.files, ['test/print.test.mjs']);
      assert.match(lab.git(lab.repo, 'show', '-s', '--format=%B', first.head), /default is 20 mm/);
      assert.equal(lab.git(lab.repo, 'rev-parse', run.head + '^'), first.head);
    } else {
      assert.equal(first.head, run.history.find(h => h.stage === 'test_definition').head);
      assert.equal(run.checks[1].commit, null);
    }
    assert.deepEqual(second.files, ['layout.mjs']);
    assert.equal(second.head, run.head);
    assert.equal(run.checks.at(-1).commit, run.head);
  });
}
