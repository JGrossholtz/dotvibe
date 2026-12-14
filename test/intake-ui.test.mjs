import assert from 'node:assert/strict';
import test from 'node:test';
import { browserLab, browserOptions } from './browser.mjs';
import { post, printLab } from './print-lab.mjs';

const button = (parent, name) => parent.getByRole('button', { name, exact: true });
const select = (parent, name) => parent.getByRole('combobox', { name, exact: true });
const field = (parent, name) => parent.getByLabel(name, { exact: true });
const options = el => el.locator('option').evaluateAll(nodes => nodes.map(n => n.value));

async function open(t, url, width = 1260) {
  const { browser, snapshot } = await browserLab(t, 'IT-INTAKE-296');
  const page = await browser.newPage({ viewport: { width, height: 820 } });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  const task = page.getByRole('dialog', { name: 'New task', exact: true });
  const create = async () => {
    await button(page, 'New task').first().click();
    await task.waitFor();
  };
  return { page, create, task, errors, snapshot: name => snapshot(page, name) };
}

test('DV-296 · choose a bug or documentation request and reopen it in Print Studio', browserOptions, async t => {
  const lab = await printLab(t);
  const { page, task, create, errors, snapshot } = await open(t, lab.link());
  await button(page, 'Backlog').click();
  for (const [type, title, priority] of [['bug', 'Keep the A4 margin', 'P0'], ['documentation', 'Explain A5 printing', 'P2']]) {
    await create();
    const menu = select(task, 'Type');
    assert.equal(await menu.isEnabled(), true);
    assert.deepEqual(await options(menu), ['feature', 'bug', 'documentation']);
    await menu.selectOption(type);
    await field(task, 'Title').fill(title);
    await select(task, 'Priority').selectOption(priority);
    assert.match(await task.innerText(), /standard-sdd/);
    await button(task, 'Create task').click();
    await page.getByText(title, { exact: true }).waitFor();
    assert.equal((await lab.board()).tickets.find(t => t.title === title).type, type);
  }
  await page.reload();
  await button(page, 'Backlog').click();
  assert.deepEqual(await options(select(page, 'All types')), ['', 'feature', 'bug', 'documentation']);
  await snapshot('typed-backlog');
  for (const t of (await lab.board()).tickets.filter(t => t.id !== lab.id)) {
    await select(page, 'All types').selectOption(t.type);
    assert.equal(await page.locator('.card').count(), 1);
    assert.equal(t.priority, t.type === 'bug' ? 'P0' : 'P2');
    assert.equal(t.source.target_branch, 'main');
    assert.equal(t.workflow, 'standard-sdd');
    assert.equal(t.stage, 'backlog');
    await page.getByText(t.title, { exact: true }).click();
    await button(page, 'Start specification').click();
    await button(page, 'Start discussion').waitFor();
    const state = await lab.ticket(t.id).view();
    assert.equal(state.stage, 'spec');
    assert.ok(!state.run.discussion);
    await page.keyboard.press('Escape');
  }
  assert.deepEqual(errors, []);
});

test('DV-296 · typed print intake keeps the original access, workflow and target boundaries', async t => {
  const lab = await printLab(t);
  const initial = await lab.board();
  const valid = { type: 'bug', title: 'Measure page', workflow: 'standard-sdd', branch: 'main' };
  const ordinary = await lab.connect(lab.ordinary());
  assert.equal((await ordinary('tickets', post(valid, initial.revision))).status, 403);
  for (const change of [{ type: 'prototype' }, { type: 'epic' }, { type: 'arbitrary' }, { branch: 'trial' }, { remote: 'origin' }]) {
    assert.equal((await lab.request('tickets', post({ ...valid, ...change }, initial.revision))).status, 403);
  }
  assert.equal((await lab.board()).revision, initial.revision);
  const response = await lab.request('tickets', post(valid, initial.revision));
  assert.equal(response.status, 201);
  const { id } = await response.json();
  await lab.restart();
  assert.equal((await lab.ticket(id).view()).stage, 'backlog');
  assert.equal((await lab.board()).tickets.find(t => t.id === id).type, 'bug');
});
