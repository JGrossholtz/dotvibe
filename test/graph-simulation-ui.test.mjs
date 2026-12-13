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

test('MT-GRAPH-004 · preview each incident exit before deletion, undo and redo with no rewiring', browserOptions, async t => {
  const { enter, field, dialog, inspect, read, save, done } = await graphLab(t, 1280, 'AG-218');
  const original = read().graph;
  await field('Inspect stage').selectOption('fix');
  await enter('Remove stage');
  const removal = dialog.getByRole('region', { name: 'Remove stage' });
  for (const edge of ['test · failed → fix', 'review · changes_requested → fix', 'validation · rejected → fix',
    'fix · completed → test', 'fix · abandon → abandoned']) {
    await removal.getByText(edge, { exact: true }).waitFor();
  }
  assert.equal(await removal.getByRole('listitem').count(), 5);
  await inspect('remove-stage');
  await enter('Cancel');
  assert.equal(await field('Inspect stage').inputValue(), 'fix');
  await enter('Remove stage');
  await enter('Confirm removal');
  const after = await save();
  assert.equal(after.layout.fix, undefined);
  assert.equal(after.stages.length, original.stages.length - 1);
  for (const s of after.stages) {
    const expected = structuredClone(original.stages.find(before => before.id === s.id));
    if (expected.transitions) for (const [k, to] of Object.entries(expected.transitions)) {
      if (to === 'fix') delete expected.transitions[k];
    }
    assert.deepEqual(s, expected);
  }
  await enter('Check draft');
  const policy = dialog.getByRole('region', { name: 'Exit checks for publication' });
  assert.equal(await policy.getByText('Missing outcome', { exact: true }).count(), 3);
  for (const id of ['failed', 'changes_requested', 'rejected']) await policy.getByText(id, { exact: true }).waitFor();
  await inspect('missing-exits');
  await enter('Back to editor');
  await enter('Undo');
  const restored = await save();
  assert.deepEqual(restored, { ...original, version: 5 });
  await enter('Redo');
  assert.deepEqual(await save(), after);
  await enter('Undo');
  await enter('Edit exit fix · completed → test');
  await field('Destination').selectOption('fix');
  await enter('Update exit');
  await enter('Edit exit fix · abandon → abandoned');
  await enter('Remove exit');
  await enter('Check draft');
  await dialog.getByText('No route to an end', { exact: true }).waitFor();
  assert.equal(await dialog.getByRole('button', { name: 'Simulate', disabled: true }).count(), 1);
  await inspect('closed-loop');
  await enter('Undo');
  await enter('Check draft');
  await dialog.getByText('All stages have a route to an end.', { exact: true }).waitFor();
  await enter('Back to editor');
  await enter('Stage Fix · fix');
  await dialog.locator('[data-node=fix]').press('ArrowDown');
  assert.equal(await dialog.getByRole('button', { name: 'Redo', disabled: true }).count(), 1);
  await enter('Undo');
  await enter('Undo');
  assert.deepEqual(await save(), restored);
  done();
});

test('REQ-GRAPH-004 · undo and redo keep stage fields, coordinates and unchecked inspector edits distinct', browserOptions, async t => {
  const { field, page, enter, dialog, save, done } = await graphLab(t, 1280, 'AG-218');
  await field('Inspect stage').selectOption('design');
  const name = field('Stage name');
  const x = field('X position');
  const before = await x.inputValue();
  await name.fill('Sketch');
  await x.fill('515');
  await enter('Apply changes');
  const card = dialog.locator('[data-node=design]');
  await card.press('Control+z');
  assert.equal(await name.inputValue(), 'Design');
  assert.equal(await x.inputValue(), before);
  await page.keyboard.press('Control+Shift+z');
  assert.equal(await name.inputValue(), 'Sketch');
  assert.equal(await x.inputValue(), '515');
  await name.fill('Local input');
  await name.press('Control+z');
  assert.equal(await x.inputValue(), '515');
  await name.fill('Sketch the print');
  await enter('Apply changes');
  await enter('Undo');
  assert.equal(await name.inputValue(), 'Sketch');
  const saved = await save();
  assert.equal(saved.stages.find(s => s.id === 'design').name, 'Sketch');
  assert.equal(saved.layout.design[0], 515);
  done();
});
