import assert from 'node:assert/strict';
import test from 'node:test';
import { browserOptions } from './browser.mjs';
import { graphLab } from './graph-ui.mjs';

const path = ['start', 'approved', 'completed', 'completed'];
const delivery = ['passed', 'ready', 'approved', 'merged'];

test('AG-218 · simulate visit and total limits, correct, revise, abandon and finish without sending a command', browserOptions, async t => {
  const { page, enter, field, dialog, read, save, inspect, writes, done } = await graphLab(t, 1440, 'AG-218');
  await enter('Check draft');
  await dialog.getByText('All stages have a route to an end.', { exact: true }).waitFor();
  await field('Max visits per stage').fill('2');
  await field('Max total transitions').fill('20');
  await enter('Apply limits');
  const graph = await save();
  assert.deepEqual(graph.retry_policy, { max_attempts_per_stage: 2, max_total_transitions: 20 });
  const commands = [...writes];
  const walk = async outcomes => {
    for (const outcome of outcomes) {
      await dialog.getByRole('button', { name: 'Choose ' + outcome, exact: true }).press('Enter');
    }
  };
  const state = expected => dialog.getByText(expected, { exact: true }).waitFor();
  const view = dialog.getByRole('region', { name: 'Route simulation' });
  const current = async (id, visit) => {
    assert.equal(await dialog.locator('[data-node][aria-pressed=true]').getAttribute('data-node'), id);
    await view.getByText('Visit ' + visit, { exact: true }).waitFor();
  };
  await enter('Simulate');
  await current('backlog', 1);
  assert.equal(await dialog.locator('[data-wire]').count(), 0);
  assert.doesNotMatch(await dialog.locator('#canvas-help').innerText(), /stage to move/i);
  await walk([...path, 'failed', 'completed']);
  await current('test', 2);
  await walk(['failed', 'completed']);
  await state('Visit limit reached');
  assert.equal(await view.getByRole('listitem').count(), 8);
  assert.equal(await view.getByRole('button', { name: /^Choose / }).count(), 0);
  await inspect('visit-limit');
  for (const route of [[...path, 'failed'], [...path, 'passed', 'ready']]) {
    await enter('Restart simulation');
    await walk([...route, 'abandon']);
    await current('abandoned', 1);
    await view.getByText('Abandoned', { exact: true }).first().waitFor();
  }
  await enter('Restart simulation');
  await walk([...path, 'passed', 'ready', 'revise_spec']);
  await current('spec', 2);
  await enter('Restart simulation');
  await walk([...path, 'passed', 'ready', 'rejected', 'completed', ...delivery]);
  await current('done', 1);
  await view.getByText('Completed', { exact: true }).first().waitFor();
  await inspect('simulated-delivery');
  await enter('Back to editor');
  assert.deepEqual(read().graph, graph);
  await enter('Check draft');
  await field('Max total transitions').fill('4');
  await enter('Apply limits');
  await enter('Simulate');
  await walk(path);
  await state('Transition limit reached');
  await current('test', 1);
  await enter('Back to editor');
  assert.deepEqual(writes, commands);
  assert.deepEqual(read().graph, graph);
  assert.ok(page.url().startsWith('http://127.0.0.1:'));
  done();
});
