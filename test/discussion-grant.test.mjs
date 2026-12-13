import test from 'node:test';
import assert from 'node:assert/strict';
import { connectViewer, message } from './conversation.mjs';
import { discussionLab, linux } from './discussion.mjs';
import { linkSpec } from './pins.mjs';
import { viewerGrants } from '../dist/packages/core/viewer.js';

const review = (lab, viewer, turns) => viewer(lab.route + '/preview', message({ turns }, '0'.repeat(64)));
const grant = (revision, turns) => message({ turns }, revision, revision);

test('DV-278 · bind Spec access to one exchanged link and expire it with the viewer session', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const grants = viewerGrants();
  const link = enabled => grants.link('http://localhost', enabled).split('#connect=')[1];
  const code = link(true);
  const ordinary = 'Bearer ' + grants.exchange(link(false));
  const owner = 'Bearer ' + grants.exchange(code);
  assert.equal(grants.exchange(code), undefined);
  assert.equal(grants.active(ordinary), true);
  assert.equal(grants.active(ordinary, true), false);
  assert.equal(grants.active(owner, true), true);
  const stale = link(true);
  t.mock.timers.tick(120000);
  assert.equal(grants.exchange(stale), undefined);
  t.mock.timers.tick(8 * 60 * 60 * 1000);
  assert.equal(grants.active(owner, true), false);
});

test('DV-278 · only an owner-issued Spec viewer can discuss and only with a reviewed numeric allowance', linux, async t => {
  const lab = await discussionLab(t);
  const daemon = lab.connection();
  assert.equal((await (await lab.viewer('/v1/board')).json()).allow_spec, false);
  assert.equal(lab.invoke(['status', '--allow-spec'], 1).code, 'usage');
  const viewer = await connectViewer(lab, daemon, ['--allow-spec']);
  assert.equal((await (await viewer('/v1/board')).json()).allow_spec, true);
  assert.equal((await review(lab, lab.viewer, 1)).status, 403);
  for (const body of [{ text: 'Run a command' }, { turns: 1, recover: true }, { turns: 1, revise: true },
    { turns: 1, model: 'another' }, { turns: 1, observations: [] }, { turns: '2' }]) {
    const key = 'a'.repeat(64);
    for (const path of [lab.route, lab.route + '/preview']) {
      assert.equal((await viewer(path, message(body, key, key))).status, 403);
    }
  }
  for (const route of ['/v1/view', '/v1/view/spec', '/v1/stop']) {
    assert.equal((await viewer(route, message({}, daemon.status.instance))).status, 403);
  }
  for (const count of [0, -1, 1.5, 1e30]) assert.equal((await review(lab, viewer, count)).status, 400);
  const plan = await (await review(lab, viewer, 1)).json();
  assert.equal(plan.reason, 'review_required');
  assert.deepEqual(plan.requirements, []);
  assert.equal(plan.sharing.request.title, 'Choose a paper size');
  assert.equal((await lab.viewer(lab.route, grant(plan.revision, 1))).status, 403);
  assert.equal((await viewer(lab.route, message({ turns: 1 }, plan.revision))).status, 400);
  assert.equal((await viewer(lab.route, grant(plan.revision, 2))).status, 409);
  assert.deepEqual(lab.runs(), []);
  await lab.disconnect();
  await lab.connect();
  assert.equal((await (await lab.viewer('/v1/board')).json()).allow_spec, false);
  await lab.disconnect();
});

test('DV-278 · preview only selected text, invalidate drift, deduplicate a grant and stop at the reviewed limit', linux, async t => {
  const lab = await discussionLab(t);
  const { save } = linkSpec(lab);
  const viewer = await connectViewer(lab, lab.connection(), ['--allow-spec']);
  const preview = async () => {
    const response = await review(lab, viewer, 1);
    assert.equal(response.status, 200);
    return response.json();
  };
  const initial = await preview();
  assert.equal(initial.profile, 'analyst');
  assert.equal(initial.model, 'fixture-a');
  assert.equal(initial.discussion.limit, 1);
  assert.deepEqual(initial.sharing.requirements.map(r => r.id), ['REQ-PAPER-001', 'DV-PRINT-01']);
  assert.match(initial.sharing.requirements[0].text, /20 mm/);
  assert.doesNotMatch(JSON.stringify(initial), /Do not share this paragraph|fixture-private|private-test/);
  save(2, 25);
  assert.equal((await viewer(lab.route, grant(initial.revision, 1))).status, 409);
  const changed = await preview();
  await lab.note('The print area matters.');
  assert.equal((await viewer(lab.route, grant(changed.revision, 1))).status, 409);
  const current = await preview();
  assert.match(current.sharing.requirements[0].text, /25 mm/);
  assert.equal(current.sharing.changes[0].text, 'The print area matters.');
  assert.equal(lab.discuss(1).sharing, undefined);
  assert.deepEqual(lab.inputs(), []);
  const launch = () => viewer(lab.route, grant(current.revision, 1));
  const pair = await Promise.all([launch(), launch()]);
  assert.deepEqual(pair.map(r => r.status), [202, 202]);
  const [a, b] = await Promise.all(pair.map(r => r.json()));
  assert.equal(a.run_id, b.run_id);
  assert.equal(a.sharing, undefined);
  const pending = await lab.question();
  assert.equal(pending.pending_question.visit_id, current.discussion.visit);
  assert.deepEqual(lab.inputs()[0].requirements, current.sharing.requirements);
  assert.deepEqual(lab.inputs()[0].changes, current.sharing.changes);
  assert.equal((await (await launch()).json()).run_id, a.run_id);
  assert.equal((await viewer(lab.route, grant(current.revision, 2))).status, 409);
  await lab.submit(pending, 'Use A4.');
  const next = await preview();
  assert.equal(next.discussion.mode, 'resume');
  assert.equal(next.sharing.request, undefined);
  assert.equal(next.sharing.requirements, undefined);
  assert.deepEqual(next.sharing.changes.map(m => m.text), ['Use A4.']);
  assert.equal(lab.runs().length, 1);
  assert.equal(lab.inputs().length, 1);
  assert.doesNotMatch(JSON.stringify(lab.runs()), /The print area matters|Leave at least/);
  await lab.disconnect();
});
