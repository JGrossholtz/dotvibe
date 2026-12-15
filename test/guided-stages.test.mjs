import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { choosePaper } from './prepare.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { parse, stringify } from 'yaml';
import { workerFixture } from './daemon.mjs';
import { browserLab, browserOptions } from './browser.mjs';
import { publisher } from './publication.mjs';
import { isolated, transitionLab } from './transition.mjs';
import { integrationLab, recommend } from './integration.mjs';

const printIds = parse(readFileSync('templates/print/workflow.yaml', 'utf8')).stages.map(s => s.id);
async function preset(t, configure) {
  const lab = workerFixture(t);
  const old = lab.invoke(['ticket', 'create', '--type', 'feature', '--title', 'Before', '--branch', 'main']);
  const worker = await lab.start(['--offline']);
  const p = await publisher(lab, worker);
  const draft = await p.edit({kind:'guided_stages'});
  assert.equal(draft.has_draft, true);
  assert.equal(p.read('workflow.yaml').includes('global_test'),false);
  await p.edit({kind:'guided_stages'},409);
  if (configure) {
    configure(draft.graph);
    await p.edit({ kind: 'graph', graph: draft.graph });
  }
  await p.publish(await p.preview());
  const raw = p.read('workflow.yaml');
  assert.doesNotMatch(raw,/print\./);
  assert.equal(lab.invoke(['ticket','show',old.id]).workflow_revision,'standard-sdd@4');
  return parse(raw);
}
test('DV-319 · publish the eleven stages for new tickets and keep old snapshots', browserOptions, async t => {
  const lab = workerFixture(t);
  const old = lab.invoke(['ticket', 'create', '--type', 'feature', '--title', 'Before', '--branch', 'main']);
  const worker = await lab.start(['--offline']);
  const { browser } = await browserLab(t, 'AG-319-route');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(7000);
  await page.goto(lab.invoke(['view','--allow-spec']).url);
  const click = name => page.getByRole('button', { name, exact: true }).click();
  await click('Configuration');
  await click('Review 11 stages');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button',{ name:'Publish for new tickets', exact:true }).click();
  await dialog.waitFor({state:'hidden'});
  await click('Kanban');
  await page.locator('.lane.stage-global_test').waitFor();
  assert.deepEqual(await page.locator('.lane:not(.stage-abandoned)').evaluateAll(rows => rows.map(e => e.classList[1].slice(6))),printIds);
  assert.equal(lab.invoke(['ticket','show',old.id]).workflow_revision,'standard-sdd@4');
  const latest = lab.invoke(['ticket','create','--type','feature','--title','After','--branch','main']);
  assert.equal(latest.workflow_revision,'standard-sdd@5');
});
test('DV-319 · test definition is a real manual checkpoint before development', isolated, async t => {
  const flow = await preset(t);
  const lab = await transitionLab(t,'design', f => Object.assign(f,flow));
  const move = async () => lab.request({result:'completed',reason:'Reviewed in the fixture.'},(await lab.request()).revision);
  assert.equal((await move()).transition.to,'test_definition');
  assert.equal((await move()).transition.to,'dev');
});
test('DV-319 · require global evidence, approval, then a separate deployment confirmation', isolated, async t => {
  const flow = await preset(t);
  const lab = await integrationLab(t,'trial', f => Object.assign(f,flow));
  const candidate = lab.commit();
  lab.pass();
  assert.equal((await recommend(lab)).transition.to,'global_test');
  const move = async body => lab.request(body,(await lab.request()).revision);
  assert.equal((await move({result:'completed'})).transition.outcome,'blocked');
  assert.equal((await move({result:'completed',reason:'System suite passed in this fixture.'})).transition.to,'validation');
  const view = await lab.request();
  assert.equal(view.integration.state,'validation');
  await move({result:'approved',candidate:view.integration.digest, reason:'Synthetic validation.'});
  const ready = await lab.request();
  assert.equal(ready.integration.state,'merge');
  const merged = await move({result:'merged',candidate:ready.integration.digest, decision:ready.integration.decision.digest,reason:'Apply fixture change.'});
  assert.equal(merged.transition.to,'deploy');
  assert.equal(lab.tip(),candidate);
  assert.equal(lab.read().status,'manual');
  assert.equal((await move({result:'completed',reason:'Confirmed in disposable fixture.'})).transition.to,'done');
  assert.equal(lab.read().status,'done');
});
test('DV-319 · a failed system suite sends the change back to development', isolated, async t => {
  const flow = await preset(t);
  const lab = await integrationLab(t,'trial', f => Object.assign(f,flow));
  lab.commit();
  lab.pass();
  await recommend(lab);
  const result = await lab.request({result:'failed', reason:'Fixture regression.'}, (await lab.request()).revision);
  assert.equal(result.transition.to,'dev');
  assert.equal(lab.tip(),lab.base);
});

test('DV-319 · keep the standard prototype handoff available on the longer route', isolated, async t => {
  const flow = await preset(t);
  const lab = await choosePaper(t);
  writeFileSync(join(lab.knowledge, 'workflow.yaml'), stringify(flow));
  lab.prepare();
  lab.cli('run', ['--authorize', lab.cli('run').revision]);
  assert.deepEqual(lab.view().handoff?.stages, ['spec', 'design', 'test_definition', 'dev', 'test', 'review',
    'global_test', 'validation', 'merge', 'deploy']);
});

test('DV-319 · a new commit cannot inherit a global test pass', isolated, async t => {
  const flow = await preset(t);
  const lab = await integrationLab(t, 'trial', f => Object.assign(f, flow));
  lab.commit();
  lab.pass();
  await recommend(lab);
  lab.commit('A5');
  const result = await lab.request({result:'completed', reason:'Old system suite result.'}, (await lab.request()).revision);
  assert.equal(result.transition.outcome,'blocked');
  assert.equal(lab.read().stage,'global_test');
  assert.equal(lab.tip(),lab.base);
});

test('DV-323 · post-merge global tests need manual evidence before deployment', isolated, async t => {
  const flow = await preset(t, graph => {
    const stage = id => graph.stages.find(s => s.id === id);
    stage('review').transitions.ready = 'validation';
    stage('merge').transitions.merged = 'global_test';
    stage('global_test').transitions = { completed: 'deploy' };
    const [tests] = graph.stages.splice(graph.stages.indexOf(stage('global_test')), 1);
    graph.stages.splice(graph.stages.indexOf(stage('merge')) + 1, 0, tests);
  });
  const lab = await integrationLab(t, 'trial', f => Object.assign(f, flow));
  const candidate = lab.commit();
  lab.pass();
  assert.equal((await recommend(lab)).transition.to, 'validation');
  const move = async body => lab.request(body, (await lab.request()).revision);
  const validation = await lab.request();
  assert.equal((await move({ result: 'approved', candidate: validation.integration.digest, reason: 'Fixture acceptance.' })).transition.to, 'merge');
  const merge = (await lab.request()).integration;
  assert.equal((await move({ result: 'merged', candidate: merge.digest, decision: merge.decision.digest, reason: 'Fixture merge.' })).transition.to, 'global_test');
  assert.equal(lab.tip(), candidate);
  assert.equal(lab.read().status, 'manual');
  assert.equal((await move({ result: 'completed' })).transition.outcome, 'blocked');
  assert.equal((await move({ result: 'failed', reason: 'Fixture suite failed.' })).transition.outcome, 'blocked');
  assert.equal(lab.read().stage, 'global_test');
  lab.git('update-ref', 'refs/heads/trial', lab.base, candidate);
  assert.equal((await move({ result: 'completed', reason: 'Evidence for the old target.' })).transition.outcome, 'blocked');
  lab.git('update-ref', 'refs/heads/trial', candidate, lab.base);
  assert.equal((await move({ result: 'completed', reason: 'Global suite passed on the integrated revision.' })).transition.to, 'deploy');
  assert.equal((await move({ result: 'completed', reason: 'Synthetic deployment confirmed.' })).transition.to, 'done');
});
