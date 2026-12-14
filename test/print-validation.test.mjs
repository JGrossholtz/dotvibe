import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { post, printLab, toDesign, waitForStage } from './print-lab.mjs';
import { checkImage, example } from '../dist/packages/core/print/example.js';
import { agentProject } from './workflow-runner.mjs';

const stage = 'human_validation';
const ready = v => v.stage === stage && !!v.run.showcase?.steps.length && !v.run.live?.pending;
const attempt = (lab, revision, action, fields = {}, id) => lab.request(lab.route, post({ action, ...fields }, revision, id));

async function offline(t) {
  const lab = await printLab(t);
  await toDesign(lab, 'standard', 'A4, 10 mm');
  await lab.send('approveDesign');
  assert.ok((await lab.board()).stages.includes(stage), 'Missing the functional validation stage');
  return [lab, await waitForStage(lab, stage)];
}
async function scripted(t, mode) {
  const lab = await agentProject(t, mode);
  await lab.send('start');
  await lab.send('discuss');
  await lab.until(v => !!v.run.question);
  await lab.send('message', { text: 'Add an optional Proof label.' });
  await lab.until(v => v.changes.length);
  await lab.send('approveSpec');
  await lab.until(v => v.stage === 'design' && v.changes.length);
  await lab.send('approveDesign');
  assert.ok((await lab.board()).stages.includes(stage), 'Missing the assisted developer stage');
  return lab;
}
function privateChange(home, fn) {
  const db = new DatabaseSync(join(home, 'runtime/runtime.sqlite'));
  try { return fn(db); } finally { db.close(); }
}

test('DV-293 · supply the real outputs in Development and wait for product validation before Merge', async t => {
  const [lab, view] = await offline(t);
  const { run, demonstration, revision } = view;
  const { showcase } = run;
  const route = view.stages.find(s => s.id === stage);
  assert.equal(route.mode, 'assisted');
  assert.equal(route.session_group, 'implementation');
  assert.equal(route.agent_id, 'developer');
  assert.deepEqual(route.transitions, { accepted: 'merge', revise: 'dev' });
  assert.equal((await lab.board()).tickets[0].status, 'awaiting_review');
  assert.equal(view.delivery, undefined);
  const dev = run.history.at(-3);
  assert.equal(dev.stage, 'dev');
  assert.equal(showcase.context, dev.context);
  assert.equal(showcase.focused, dev.check);
  assert.equal(showcase.head, run.head);
  assert.equal(run.history.at(-1).next, stage);
  assert.equal(view.messages.at(-1).author, 'agent:developer');
  assert.equal(view.messages.at(-1).stage, stage);
  assert.match(showcase.summary, /A4.*10 mm/);
  assert.ok(showcase.steps.length >= 2);
  assert.match(demonstration.before, /216mm.*x="20"/);
  assert.match(demonstration.after, /210mm.*x="10"/);
  for (const role of ['before', 'after']) {
    const item = showcase[role];
    assert.equal(item.source_revision, role === 'before' ? run.base : run.head);
    assert.equal(item.ticket_id, lab.id);
    assert.equal(item.run_id, dev.run_id);
    assert.equal(item.test_id, dev.check);
    assert.equal(item.sha256, hash('sha256', demonstration[role]));
    assert.equal(item.size_bytes, Buffer.byteLength(demonstration[role]));
    assert.equal(Date.parse(item.expires_at) - Date.parse(item.created_at), 30 * 86400000);
    assert.ok(Date.parse(item.created_at) <= Date.parse(run.history.at(-2).at));
  }
  assert.doesNotMatch(readFileSync(join(lab.repo, '.vibe/tickets', lab.id, 'run.yaml'), 'utf8'), /<svg|data:image/);
  assert.doesNotMatch(lab.git(lab.repo, 'ls-tree', '-r', '--name-only', run.head), /artifacts|\.(png|svg)$/);
  const ordinary = await lab.connect(lab.ordinary());
  assert.equal((await ordinary(lab.route)).status, 403);
  assert.equal((await ordinary(lab.route, post({ action: 'validate' }, revision))).status, 403);
  for (const action of ['merge', 'deploy', 'approveDesign', 'revise']) {
    assert.equal((await attempt(lab, revision, action)).status, 409);
  }
  await lab.restart();
  assert.deepEqual((await lab.view()).demonstration, demonstration);
  assert.equal((await lab.view()).revision, revision);
  await lab.send('note', { text: 'Check the title again.' });
  assert.equal((await attempt(lab, revision, 'validate')).status, 409);
  const current = await lab.view();
  const accepted = await lab.send('validate', {}, current.revision, 'accept-once');
  assert.equal(accepted.stage, 'merge');
  const decision = accepted.run.history.at(-1);
  assert.equal(decision.actor, 'local:owner');
  assert.equal(decision.head, run.head);
  assert.equal(decision.context, dev.context);
  assert.equal(decision.resumed, true);
  assert.equal(decision.reviewed, current.revision);
  assert.equal(decision.check, run.checks.at(-1).id);
  assert.deepEqual(decision.artifacts, [showcase.before, showcase.after].map(({ id, sha256 }) => ({ id, sha256 })));
  assert.equal((await lab.send('validate', {}, current.revision, 'accept-once')).revision, accepted.revision);
  assert.equal(lab.git(lab.repo, 'rev-parse', 'main'), run.base);
  assert.equal(lab.git(join(lab.root, 'delivery.git'), 'for-each-ref'), '');
});

test('DV-293 · try the exact candidate, return a reason and require fresh evidence before accepting', async t => {
  const [lab, first] = await offline(t);
  const trial = async args => {
    const r = await attempt(lab, first.revision, 'tryPrint', { args });
    assert.equal(r.status, 200);
    return r.json();
  };
  const page = await trial([]);
  assert.equal(page.head, first.run.head);
  assert.equal(page.svg, first.demonstration.after);
  assert.deepEqual(page.page, { size: 'A4', margin: 10, width: 210, height: 297, innerWidth: 190, innerHeight: 277 });
  assert.equal((await trial(['A4', 9])).rejected, true);
  assert.match((await trial(['Letter', 15])).svg, /216mm.*x="15"/);
  for (const args of ['shell', [null, 1, { file: '/root' }], ['A4', 10, 'a'.repeat(9999)]]) {
    assert.notEqual((await attempt(lab, first.revision, 'tryPrint', { args })).status, 200);
  }
  assert.equal((await lab.view()).revision, first.revision);
  const prompt = await lab.send('message', { text: 'What should I see?' });
  assert.equal(prompt.stage, stage);
  assert.equal(prompt.messages.at(-1).author, 'agent:developer');
  assert.match(prompt.messages.at(-1).text, /10 mm/);
  assert.notEqual((await attempt(lab, prompt.revision, 'returnToDev', { text: ' ' })).status, 200);
  const reason = 'Please check the calculation once more.';
  await lab.send('returnToDev', { text: reason });
  const next = await waitForStage(lab, stage, 20000, true);
  assert.deepEqual(next.run.history.slice(-4).map(h => h.stage), [stage, 'dev', 'review', 'global_test']);
  assert.equal(next.run.history.at(-4).feedback, reason);
  assert.equal(next.run.history.at(-3).context, first.run.showcase.context);
  assert.equal(next.run.history.at(-3).resumed, true);
  assert.notEqual(next.run.history.at(-2).context, first.run.history.at(-2).context);
  assert.notEqual(next.run.showcase.after.id, first.run.showcase.after.id);
  assert.notEqual(next.run.checks.at(-1).id, first.run.checks.at(-1).id);
  assert.equal((await attempt(lab, first.revision, 'validate')).status, 409);
  assert.equal((await attempt(lab, first.revision, 'tryPrint', { args: [] })).status, 409);
  assert.equal((await attempt(lab, next.revision, 'merge')).status, 409);
});

test('DV-293 · missing, corrupt and expired proof requires an explicit recapture', async t => {
  const [lab, original] = await offline(t);
  let current = original;
  for (const [sql, message] of [
    ['DELETE FROM print_artifacts WHERE id=?', /missing|unavailable/i],
    ["UPDATE print_artifacts SET image='replaced' WHERE id=?", /corrupt|changed|integrity/i],
    ['UPDATE print_artifacts SET expires=0 WHERE id=?', /expired|unavailable|missing/i]
  ]) {
    const { id } = current.run.showcase.after;
    privateChange(lab.home, db => db.prepare(sql).run(id));
    const broken = await lab.view();
    assert.match(broken.demonstration.blocked, message);
    assert.equal(broken.demonstration.after, undefined);
    assert.equal((await attempt(lab, current.revision, 'validate')).status, 409);
    current = await lab.send('recapture');
    assert.equal(current.stage, stage);
    assert.notEqual(current.run.showcase.after.id, id);
    assert.equal(current.demonstration.after, original.demonstration.after);
  }
  assert.equal(lab.git(lab.repo, 'rev-parse', 'main'), original.run.base);
});

test('DV-293 · only the verified developer guides and answers in the original context (test peer)', async t => {
  const lab = await scripted(t);
  const v = await lab.until(ready);
  const dev = v.run.live.attempts.find(a => a.stage === 'dev');
  const guide = v.run.live.attempts.at(-1);
  assert.equal(guide.stage, stage);
  assert.equal(guide.role, 'developer');
  assert.equal(guide.resumed, true);
  assert.equal(guide.context, dev.context);
  assert.equal(guide.model, dev.model);
  assert.equal(guide.verified, true);
  assert.match(v.demonstration.after, /<title>Proof/);
  assert.doesNotMatch(v.demonstration.before, /<title>Proof/);
  assert.ok(v.run.showcase.steps.some(x => x.includes('Proof')));
  const input = lab.calls().at(-1).input;
  assert.equal(input.candidate, v.run.head);
  assert.equal(input.global.outcome, 'PASS');
  assert.doesNotMatch(JSON.stringify(input), /reviewer|<svg|private-fixture/);
  await lab.send('note', { text: 'Internal decision for the product manager.' });
  await lab.restart();
  const count = lab.calls().length;
  const asking = await lab.send('message', { text: 'Which option should I toggle?' });
  assert.equal(asking.run.live.pending, true);
  const response = await lab.until(ready);
  assert.equal(response.run.live.attempts.at(-1).context, dev.context);
  assert.equal(lab.calls().length, count + 1);
  assert.equal(lab.calls().at(-1).input.request, 'Which option should I toggle?');
  assert.doesNotMatch(JSON.stringify(lab.calls().at(-1)), /Internal decision|source|reviewer/);
  assert.equal(response.run.head, v.run.head);
  const reason = 'Preserve the proof label and simplify its default.';
  await lab.send('returnToDev', { text: reason });
  const revised = await lab.until(ready);
  const later = lab.calls().slice(count + 1);
  assert.deepEqual(later.map(c => c.stage), ['dev', 'review', stage]);
  assert.equal(later[0].input.finding, reason);
  assert.equal(later[1].ephemeral, true);
  assert.doesNotMatch(JSON.stringify(later[1].input), /simplify its default|Which option/);
  assert.equal(revised.run.live.attempts.at(-1).context, dev.context);
  assert.notEqual(revised.run.head, v.run.head);
  assert.equal(lab.git(lab.repo, 'rev-parse', 'main'), v.run.base);
});

test('DV-293 · a missing implementation session blocks the next question without a fallback', async t => {
  const lab = await scripted(t);
  const v = await lab.until(ready);
  const count = lab.calls().length;
  privateChange(lab.home, db => db.prepare('DELETE FROM print_sessions WHERE context=?').run(v.run.showcase.context));
  await lab.send('message', { text: 'Please walk me through this.' });
  const blocked = await lab.until(v => !!v.run.blocked);
  assert.equal(blocked.stage, stage);
  assert.equal(lab.calls().length, count);
  assert.equal((await attempt(lab, blocked.revision, 'validate')).status, 409);
  assert.equal(lab.git(lab.repo, 'rev-parse', 'main'), v.run.base);
});

for (const mode of ['guide-stop', 'guide-invalid', 'guide-wrong-action']) {
  test('DV-293 · pause on ' + mode + ' and allow an explicit retry only in the same context', async t => {
    const lab = await scripted(t, mode);
    if (mode === 'guide-stop') {
      await lab.until(v => v.stage === stage && v.activity === 'turn_started');
      await lab.send('message', { text: 'Does this preserve the original?' });
      await lab.send('stop');
    }
    const blocked = await lab.until(v => !!v.run.blocked);
    assert.equal(blocked.stage, stage);
    assert.equal(blocked.run.live.attempts.at(-1).stage, stage);
    assert.equal(blocked.run.live.attempts.at(-1).status, mode === 'guide-stop' ? 'cancelled' : 'failed');
    assert.equal((await attempt(lab, blocked.revision, 'validate')).status, 409);
    assert.equal((await attempt(lab, blocked.revision, 'merge')).status, 409);
    const calls = lab.calls().length;
    await lab.restart();
    assert.equal(lab.calls().length, calls);
    assert.equal((await lab.view()).run.head, blocked.run.head);
    await lab.send('retry');
    const retried = await lab.until(ready);
    assert.equal(retried.run.live.attempts.at(-1).context, blocked.run.showcase.context);
    assert.equal(retried.run.live.attempts.at(-1).resumed, true);
    assert.equal(retried.run.head, blocked.run.head);
    assert.equal(lab.calls().length, calls + (mode === 'guide-stop' ? 2 : 1));
    if (mode === 'guide-stop') assert.equal(lab.calls().at(-1).input.request, 'Does this preserve the original?');
  });
}

test('DV-293 · only bounded print inputs and self-contained passive pictures are accepted', () => {
  for (const bad of [false, 0, {}, null, ['constructor'], ['A5', '20'], ['A4', 10001], [null, null, {}],
    [null, null, 'x'.repeat(161)], [null, null, 'x\n'], [null, null, false, 1]]) assert.throws(() => example(bad));
  for (const bad of ['<script/>', '<foreignObject/>', '<rect style="color:red"/>', '<rect onclick="go()"/>',
    '<image href="https://example.invalid/x"/>', '<text fill="url(x)"/>', '<!DOCTYPE svg>', 'x'.repeat(33000)]) {
    assert.equal(checkImage('<svg xmlns="http://www.w3.org/2000/svg">' + bad + '</svg>'), false);
  }
  assert.ok(checkImage('<svg xmlns="http://www.w3.org/2000/svg"><title>Letter</title><rect x="1"/></svg>'));
});
