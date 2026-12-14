import test from 'node:test';
import assert from 'node:assert/strict';
import { connectViewer, message } from './conversation.mjs';
import { discussionLab, linux } from './discussion.mjs';
import { linkSpec } from './pins.mjs';
import { viewerGrants } from '../dist/packages/core/viewer.js';

const review = (lab, viewer) => viewer(lab.route + '/preview', message({ discussion: 'start' }, '0'.repeat(64)));
const grant = revision => message({ discussion: 'start' }, revision, revision);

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

test('DV-292 · only the owner-issued Spec viewer can start the reviewed visit', linux, async t => {
  const lab = await discussionLab(t);
  const daemon = lab.connection();
  assert.equal((await (await lab.viewer('/v1/board')).json()).allow_spec, false);
  assert.equal(lab.invoke(['status', '--allow-spec'], 1).code, 'usage');
  const viewer = await connectViewer(lab, daemon, ['--allow-spec']);
  assert.equal((await (await viewer('/v1/board')).json()).allow_spec, true);
  assert.equal((await review(lab, lab.viewer)).status, 403);
  for (const body of [{ text: 'Run a command' }, { discussion: 'recover' }, { discussion: 'revise' },
    { discussion: 'start', model: 'another' }, { discussion: 'start', observations: [] }, { turns: '2' },
    { turns: 1 }, { discussion: 'start', turns: 1 }, {}, { discussion: true }]) {
    const key = 'a'.repeat(64);
    for (const path of [lab.route, lab.route + '/preview']) {
      assert.equal((await viewer(path, message(body, key, key))).status, 403);
    }
  }
  for (const route of ['/v1/view', '/v1/view/spec', '/v1/stop']) {
    assert.equal((await viewer(route, message({}, daemon.status.instance))).status, 403);
  }
  const plan = await (await review(lab, viewer)).json();
  assert.equal(plan.reason, 'review_required');
  assert.deepEqual(plan.requirements, []);
  assert.equal(plan.sharing.request.title, 'Choose a paper size');
  assert.equal((await lab.viewer(lab.route, grant(plan.revision))).status, 403);
  assert.equal((await viewer(lab.route, message({ discussion: 'start' }, plan.revision))).status, 400);
  assert.equal((await viewer(lab.route, grant('b'.repeat(64)))).status, 409);
  assert.deepEqual(lab.runs(), []);
  await lab.disconnect();
  await lab.connect();
  assert.equal((await (await lab.viewer('/v1/board')).json()).allow_spec, false);
  await lab.disconnect();
});

test('DV-292 · preview selected text, invalidate drift, deduplicate a start and resume on the matching answer', linux, async t => {
  const lab = await discussionLab(t);
  const { save } = linkSpec(lab);
  const viewer = await connectViewer(lab, lab.connection(), ['--allow-spec']);
  const preview = async () => {
    const response = await review(lab, viewer);
    assert.equal(response.status, 200);
    return response.json();
  };
  const initial = await preview();
  assert.equal(initial.profile, 'analyst');
  assert.equal(initial.model, 'fixture-a');
  assert.equal(initial.discussion.authorization, 'visit');
  assert.equal('limit' in initial.discussion, false);
  assert.deepEqual(initial.sharing.requirements.map(r => r.id), ['REQ-PAPER-001', 'DV-PRINT-01']);
  assert.match(initial.sharing.requirements[0].text, /20 mm/);
  assert.doesNotMatch(JSON.stringify(initial), /Do not share this paragraph|fixture-private|private-test/);
  save(2, 25);
  assert.equal((await viewer(lab.route, grant(initial.revision))).status, 409);
  const changed = await preview();
  await lab.note('The print area matters.');
  assert.equal((await viewer(lab.route, grant(changed.revision))).status, 409);
  const current = await preview();
  assert.match(current.sharing.requirements[0].text, /25 mm/);
  assert.equal(current.sharing.changes[0].text, 'The print area matters.');
  assert.equal(lab.discuss().sharing, undefined);
  assert.deepEqual(lab.inputs(), []);
  const launch = () => viewer(lab.route, grant(current.revision));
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
  assert.equal((await viewer(lab.route, message({ turns: 1 }, current.revision, current.revision))).status, 403);
  const saved = await lab.submit(pending, 'Use A4.');
  const next = await lab.question(pending.pending_question.id);
  assert.equal(next.pending_question.text, 'Orientation?');
  assert.equal(lab.runs()[0].discussion.mode, 'resume');
  assert.equal(lab.runs()[0].discussion.answer, saved.id);
  assert.equal(lab.inputs()[1].request, undefined);
  assert.equal(lab.inputs()[1].requirements, undefined);
  assert.deepEqual(lab.inputs()[1].changes.map(m => m.text), ['Use A4.']);
  assert.equal(lab.runs().length, 2);
  assert.equal(lab.inputs().length, 2);
  assert.doesNotMatch(JSON.stringify(lab.runs()), /The print area matters|Leave at least/);
  await lab.disconnect();
});
