import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import test from 'node:test';
import { browserLab, browserOptions } from './browser.mjs';
import { isolated, transitionLab } from './transition.mjs';

function insertProof(graph) {
  const stage = id => graph.stages.find(s => s.id === id);
  stage('design').transitions.completed = 'proof';
  graph.stages.push({ id: 'proof', mode: 'manual', role: 'implementation', session_policy: 'none',
    transitions: { completed: 'dev' } });
  graph.layout.proof = [605, 616];
  const dev = stage('dev');
  Object.assign(dev, { mode: 'manual', session_policy: 'none' });
  delete dev.agent_id;
  delete dev.session_group;
}

test('DV-FLOW-05 · each inserted manual visit needs a reason and a new human decision', async t => {
  const lab = await transitionLab(t, 'design', insertProof);
  const visits = new Set();
  for (const to of ['proof', 'dev', 'test']) {
    const before = await lab.request();
    visits.add(before.visit_id);
    assert.equal(lab.propose('completed', undefined, ['--reason', 'Skip the proof.'], 1).transition.code, 'humanRequired');
    assert.equal((await lab.request({ result: 'completed' }, before.revision)).transition.code, 'reasonRequired');
    const move = await lab.request({ result: 'completed', reason: 'Reviewed paper margins.' }, before.revision);
    assert.equal(move.transition.to, to);
    assert.equal(move.author, 'local:owner');
    assert.equal(lab.read().status, to === 'test' ? 'queued' : 'manual');
  }
  assert.equal(visits.size, 3);
  assert.equal((await lab.request()).check, null);
  assert.deepEqual(lab.invoke(['ticket', 'runs', lab.id]), []);
});

test('REQ-GRAPH-004 · manual insertion cannot skip development or enter integration', async t => {
  for (const to of ['test', 'merge']) {
    const lab = await transitionLab(t, 'design', graph => {
      graph.stages.find(s => s.id === 'design').transitions.completed = to;
    });
    const view = await lab.request();
    const move = await lab.request({ result: 'completed', reason: 'Jump ahead.' }, view.revision);
    assert.equal(move.transition.code, 'gatePending');
    assert.equal(lab.read().stage, 'design');
  }
});

test('DV-FLOW-05 · step through an inserted manual checkpoint by keyboard and stop at Test', browserOptions, async t => {
  const lab = await transitionLab(t, 'design', insertProof);
  const { browser } = await browserLab(t, 'AG-218');
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(7500);
  await page.goto(lab.invoke(['view']).url);
  await page.getByRole('button', { name: /Check the paper/ }).press('Enter');
  await page.getByRole('button', { name: 'Stage actions' }).press('Enter');
  const modal = page.getByRole('dialog', { name: 'Stage actions' });
  for (const name of [/^Continue to proof$/i, /^Continue to Development$/, /^Queue check$/]) {
    const button = modal.getByRole('button', { name });
    await button.waitFor();
    assert.ok(await button.isDisabled());
    await modal.getByLabel('Reason', { exact: true }).fill('Margins fit.');
    await button.press('Enter');
  }
  await modal.getByText('Queued', { exact: true }).waitFor();
  assert.equal(lab.read().stage, 'test');
  assert.equal((await lab.request()).check, null);
});

test('MT-GRAPH-001 · insert a manual visit on Failed and retain Fix as the destination', isolated, async t => {
  const lab = await transitionLab(t, 'test', graph => {
    graph.stages.find(s => s.id === 'test').transitions.failed = 'triage';
    graph.stages.push({ id: 'triage', mode: 'manual', transitions: { completed: 'fix' } });
    graph.layout.triage = [601, 600];
  });
  writeFileSync(lab.input, 'Letter');
  const failed = lab.check(1);
  assert.equal(lab.propose('failed', failed.run_id).transition.to, 'triage');
  const review = await lab.request();
  assert.equal(review.status, 'manual');
  const move = await lab.request({ result: 'completed', reason: 'Correct the template.' }, review.revision);
  assert.equal(move.transition.to, 'fix');
  assert.equal(lab.read().stage, 'fix');
  assert.equal((await lab.request()).attempts[0].transition.check.run_id, failed.run_id);
});
