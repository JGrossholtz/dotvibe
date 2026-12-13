import assert from 'node:assert/strict';
import test from 'node:test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { browserOptions } from './browser.mjs';
import { graphLab } from './graph-ui.mjs';

const clipped = dialog => dialog.evaluate(el => {
  const { left, top, right, bottom } = el.querySelector('.graph-window').getBoundingClientRect();
  const boxes = [...el.querySelectorAll('.graph-node, .edge-label')].map(e => ({
    name: e.textContent.trim(), box: e.getBoundingClientRect()
  }));
  return boxes.flatMap(({ name, box }, i) => {
    if (box.left < left || box.top < top || box.right > right || box.bottom > bottom) return [name + ' clipped'];
    const j = boxes.slice(0, i).find(({ box: b }) => box.left < b.right && box.right > b.left
      && box.top < b.bottom && box.bottom > b.top);
    return j ? [name + ' overlaps ' + j.name] : [];
  });
});

const stage = (graph, id) => graph.stages.find(s => s.id === id);
const route = (graph, id) => stage(graph, id).transitions;

test('AG-217 · add Test and connect two exits by keyboard, reject a duplicate and reopen', browserOptions, async t => {
  const { page, enter, button, field, inspect, dialog, read, save, editor, done } = await graphLab(t);
  const seed = read().graph;
  await inspect('graph');
  await enter('Add stage');
  await field('Stage name').pressSequentially('Test');
  assert.equal(await field('Stage ID').inputValue(), 'test_2');
  await enter('Create stage');
  const card = button('Stage Test · test_2');
  assert.ok(await card.evaluate(node => node === document.activeElement));
  await card.press('ArrowRight');
  await card.press('ArrowDown');
  await enter('Connect from test_2');
  await field('Outcome').pressSequentially('Passed');
  await field('Destination').selectOption('review');
  await enter('Create exit');
  await enter('Add exit');
  await field('Outcome').fill('Passed');
  await field('Destination').selectOption('fix');
  await enter('Create exit');
  await dialog.getByRole('alert').filter({ hasText: 'already has that outcome' }).waitFor();
  assert.equal(await field('Destination').inputValue(), 'fix');
  await field('Outcome').fill('Failed');
  await enter('Create exit');
  const first = await save();
  assert.deepEqual(first.stages.slice(0, -1), seed.stages);
  assert.deepEqual(route(first, 'test_2'), { passed: 'review', failed: 'fix' });
  assert.equal(first.start, seed.start);
  await inspect('connected');
  assert.deepEqual(await clipped(dialog), []);
  await page.reload();
  await editor();
  const drawn = button('Stage Test · test_2');
  await drawn.press('Enter');
  assert.equal(Number(await field('X position').inputValue()), first.layout.test_2[0]);
  assert.equal(Number(await field('Y position').inputValue()), first.layout.test_2[1]);
  await drawn.press('ArrowLeft');
  await field('Stage name').fill('Proof');
  await enter('Apply changes');
  const moved = await save();
  assert.deepEqual(moved.layout.test_2, [first.layout.test_2[0] - 16, first.layout.test_2[1]]);
  assert.equal(stage(moved, 'test_2').name, 'Proof');
  assert.deepEqual(route(moved, 'test_2'), route(first, 'test_2'));
  await enter('Edit exit test_2 · passed → review');
  await field('Outcome').fill('Printed');
  await field('Destination').selectOption('fix');
  await enter('Update exit');
  const renamed = await save();
  assert.deepEqual(route(renamed, 'test_2'), { printed: 'fix', failed: 'fix' });
  await inspect('parallel');
  assert.deepEqual(await clipped(dialog), []);
  await enter('Edit exit test_2 · printed → fix');
  await enter('Remove exit');
  assert.deepEqual(route(await save(), 'test_2'), { failed: 'fix' });
  done();
});

test('MT-GRAPH-001 · insert on Failed, drag the new stage, pan and zoom without changing routes', browserOptions, async t => {
  const { enter, field, page, read, save, inspect, button, done } = await graphLab(t);
  const seed = read().graph;
  await button('Edit exit test · failed → fix').click();
  await enter('Insert stage');
  await field('Stage name').fill('Read proof');
  await enter('Create stage');
  const added = await save();
  assert.deepEqual(route(added, 'test'), { ...route(seed, 'test'), failed: 'read_proof' });
  assert.deepEqual(route(added, 'read_proof'), { completed: 'fix' });
  const before = added.layout.read_proof;
  const card = button('Stage Read proof · read_proof');
  const box = await card.boundingBox();
  const x = box.x + 30, y = box.y + 30;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 100, y + 34, { steps: 6 });
  await page.mouse.up();
  const after = await save();
  assert.deepEqual(after.stages, added.stages);
  assert.ok(after.layout.read_proof[0] < before[0] && after.layout.read_proof[1] > before[1]);
  const actual = await card.boundingBox();
  await enter('Zoom in');
  const canvas = field('Workflow canvas');
  assert.ok((await card.boundingBox()).width > actual.width);
  const zoomed = await card.boundingBox();
  await canvas.press('ArrowRight');
  assert.ok((await card.boundingBox()).x < zoomed.x);
  await enter('Zoom out');
  await enter('Fit graph');
  await inspect('inserted');
  assert.deepEqual(read().graph, after);
  done();
});

test('MT-GRAPH-002 · narrow inspector redirects a return, retains input after a competing edit and cancels', browserOptions, async t => {
  const { enter, field, page, dialog, save, inspect, button, read, invoke, root, done } = await graphLab(t, 360);
  await field('Inspect stage').selectOption('review');
  await enter('Add exit');
  await field('Outcome').fill('Revise design');
  await field('Destination').selectOption('design');
  await enter('Create exit');
  const saved = await save();
  assert.equal(route(saved, 'review').revise_design, 'design');
  await field('Inspect stage').selectOption('review');
  await enter('revise_design → Design');
  await field('Destination').selectOption('spec');
  await enter('Update exit');
  await inspect('graph-phone');
  const { revision, graph } = read();
  delete stage(graph, 'review').transitions.revise_design;
  const file = join(root, 'proposal.yaml');
  writeFileSync(file, JSON.stringify(graph));
  invoke(['workflow', 'draft', file, '--revision', revision]);
  await dialog.getByRole('button', { name: 'Save draft', exact: true }).press('Enter');
  await dialog.getByRole('alert').waitFor();
  assert.ok(await button('revise_design → Spec').isVisible());
  assert.equal(route(read().graph, 'review').revise_design, undefined);
  await page.keyboard.press('Escape');
  await enter('Keep editing');
  assert.ok(await button('revise_design → Spec').isVisible());
  await page.keyboard.press('Escape');
  await enter('Discard edits');
  await dialog.waitFor({ state: 'hidden' });
  done();
});

test('REQ-GRAPH-001 · each stage kind, role, agent and session remains explicit on the draft', browserOptions, async t => {
  const { field, enter, save, done } = await graphLab(t);
  for (const kind of ['manual', 'assisted', 'autonomous', 'gate', 'action', 'event', 'terminal']) {
    await enter('Add stage');
    await field('Stage name').fill('Extra ' + kind);
    await field('Mode').selectOption(kind);
    if (['assisted', 'autonomous'].includes(kind)) {
      await field('Role').selectOption('implementation');
      await field('Agent').selectOption('developer');
      await field('Session policy').selectOption('fresh');
    }
    if (kind === 'terminal') await field('Resolution').selectOption('abandoned');
    if (kind === 'manual') await field('Start here').check();
    await enter('Create stage');
  }
  const graph = await save();
  const added = graph.stages.slice(-7);
  assert.equal(graph.start, 'extra_manual');
  assert.equal(added[0].agent_id, undefined);
  for (const stage of added.slice(1, 3)) {
    assert.equal(stage.role, 'implementation');
    assert.equal(stage.agent_id, 'developer');
    assert.equal(stage.session_policy, 'fresh');
  }
  assert.equal(added[3].gates[0].type, 'human_approval');
  assert.equal(added[4].action, 'project.checks');
  assert.deepEqual(added[5].trigger, { type: 'manual' });
  assert.equal(added[6].terminal, true);
  assert.equal(added[6].resolution, 'abandoned');
  done();
});

test('DV-217 · the initial graph and the two return labels fit on desktop with no hidden controls', browserOptions, async t => {
  const { dialog, button, enter, field, save, page, done } = await graphLab(t, 1366);
  await page.evaluate(() => document.fonts.ready);
  assert.deepEqual(await clipped(dialog), []);
  await button('Connect from design').click();
  await field('Outcome').fill('Return');
  await button('Stage Spec · spec').click();
  assert.equal(await field('Destination').inputValue(), 'spec');
  await enter('Create exit');
  assert.equal(route(await save(), 'design').return, 'spec');
  assert.deepEqual(await clipped(dialog), []);
  done();
});
test('DV-217 · returns to the same stage have separate arrowheads', browserOptions, async t => {
  const { dialog, done } = await graphLab(t);
  const tips = await dialog.locator('.wires g path:first-child').evaluateAll(elements => elements.map(path => {
    const { x, y } = path.getPointAtLength(path.getTotalLength());
    return [Math.round(x), Math.round(y)].join(',');
  }));
  assert.ok(tips.length > 10);
  assert.equal(new Set(tips).size, tips.length);
  done();
});

test('REQ-GRAPH-002 · drag from the plus to draw a return, then name it before saving', browserOptions, async t => {
  const { page, enter, field, button, save, read, inspect, done } = await graphLab(t);
  const move = async (label, down) => {
    const box = await button(label).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
    if (down) await page.mouse.down();
  };
  await move('Connect from design', true);
  await move('Stage Spec · spec');
  assert.equal(await page.locator('.graph-wire-preview').count(), 1);
  await inspect('drawing');
  await page.mouse.up();
  assert.equal(await page.locator('.graph-wire-preview').count(), 0);
  assert.equal(await field('Destination').inputValue(), 'spec');
  assert.equal(read().has_draft, false);
  await field('Outcome').fill('Revisit');
  await enter('Create exit');
  assert.deepEqual(route(await save(), 'design'), { completed: 'dev', revisit: 'spec' });
  done();
});

test('DV-217 · keep the inserted stage visible when tabbing back through the canvas to save', browserOptions, async t => {
  const { page, enter, field, dialog, button, read, done } = await graphLab(t, 1500);
  await enter('Add stage');
  await field('Stage name').fill('Test');
  await enter('Create stage');
  await enter('Edit exit test · failed → fix');
  await enter('Insert stage');
  await field('Stage name').fill('Proof pass');
  await enter('Create stage');
  const card = button('Stage Proof pass · proof_pass');
  const save = dialog.getByRole('button', { name: 'Save draft', exact: true });
  const start = await card.boundingBox();
  assert.ok(await card.evaluate(node => node === document.activeElement));
  await page.keyboard.press('ArrowDown');
  for (let i = 0; i < 40 && !await save.evaluate(node => node === document.activeElement); i++) {
    await page.keyboard.press('Shift+Tab');
  }
  assert.ok(await save.evaluate(node => node === document.activeElement));
  await page.keyboard.press('Enter');
  await dialog.getByRole('status').filter({ hasText: 'Draft saved' }).waitFor();
  const box = await card.boundingBox();
  const canvas = await field('Workflow canvas').boundingBox();
  assert.equal(box.width, start.width);
  assert.ok(box.y >= canvas.y && box.y + box.height <= canvas.y + canvas.height, JSON.stringify({ box, canvas }));
  const saved = read().graph;
  assert.equal(route(saved, 'test').failed, 'proof_pass');
  assert.equal(route(saved, 'proof_pass').completed, 'fix');
  assert.ok(saved.layout.proof_pass[1] > saved.layout.done[1]);
  done();
});
