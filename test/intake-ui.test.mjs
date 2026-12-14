import assert from 'node:assert/strict';
import test from 'node:test';
import { browserLab, browserOptions } from './browser.mjs';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { acceptForMerge, post, printLab, toDesign } from './print-lab.mjs';
import { first, releaseLab, second } from './backlog.mjs';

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
    assert.deepEqual(await options(menu), ['feature', 'bug', 'documentation', 'technical']);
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
  assert.deepEqual(await options(select(page, 'All types')), ['', 'feature', 'bug', 'documentation', 'technical']);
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
    await page.getByLabel('Message to analyst', { exact: true }).waitFor();
    const state = await lab.ticket(t.id).view();
    assert.equal(state.stage, 'spec');
    assert.ok(state.run.discussion);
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

async function versionDialog(page, menu) {
  const editor = page.getByRole('dialog', { name: 'New version', exact: true });
  await menu.selectOption({ label: 'New version' });
  await editor.waitFor();
  assert.ok(await field(editor, 'Display name').evaluate(el => el === document.activeElement));
  return editor;
}

async function define(dialog, id, label) {
  await field(dialog, 'Display name').fill(label);
  await field(dialog, 'Version ID').fill(id);
  await field(dialog, 'Description').fill('Prepare the first paper defaults.');
  await field(dialog, 'Suggested branch').fill('release/candidate');
}

test('DV-296 · make a first version on a phone without losing the task or changing its branch', browserOptions, async t => {
  const lab = await printLab(t);
  const old = await lab.board();
  const { page, task, create, errors, snapshot } = await open(t, lab.link(), 390);
  await button(page, 'Backlog').click();
  await create();
  const menu = select(task, 'Target version');
  assert.equal(await menu.count(), 1);
  await field(task, 'Title').fill('Small ticket');
  await field(task, 'Description').fill('Shorten the margin');
  await select(task, 'Type').selectOption('bug');
  await select(task, 'Priority').selectOption('P1');
  assert.deepEqual(await menu.locator('option').allTextContents(), ['Unscheduled', 'New version']);
  const editor = await versionDialog(page, menu);
  await define(editor, 'VER-JAN', '0.0.1');
  assert.ok(await editor.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await snapshot('first-version-phone');
  // Delay the independent refresh until the user can see and verify the selected option.
  const refresh = Promise.withResolvers();
  await page.route('**/v1/backlog', async route => {
    if (route.request().method() === 'GET') await refresh.promise;
    await route.continue();
  });
  await button(editor, 'Create version').click();
  await editor.waitFor({ state: 'hidden' });
  assert.equal(await menu.inputValue(), 'VER-JAN');
  assert.equal((await lab.board()).tickets.length, old.tickets.length);
  assert.equal(await field(task, 'Title').inputValue(), 'Small ticket');
  assert.equal(await field(task, 'Description').inputValue(), 'Shorten the margin');
  assert.equal(await select(task, 'Type').inputValue(), 'bug');
  assert.equal(await select(task, 'Priority').inputValue(), 'P1');
  try {
    assert.deepEqual(await menu.locator('option').allTextContents(), ['Unscheduled', '0.0.1 · VER-JAN', 'New version']);
    assert.ok(await task.locator('button[type=submit]').isDisabled());
  } finally { refresh.resolve(); }
  await menu.locator('option[value="VER-JAN"]:enabled').waitFor({ state: 'attached' });
  assert.ok(await task.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await snapshot('selected-version-phone');
  await button(task, 'Create task').click();
  await page.getByText('Small ticket', { exact: true }).waitFor();
  await lab.restart();
  const saved = (await lab.board()).tickets.find(t => t.title === 'Small ticket');
  assert.equal(saved.target_version, 'VER-JAN');
  assert.equal(saved.source.target_branch, 'main');
  assert.equal(saved.priority, 'P1');
  assert.equal(saved.type, 'bug');
  assert.equal(saved.stage, 'backlog');
  assert.equal((await lab.ticket(saved.id).view()).version, '0.0.1');
  assert.deepEqual(errors, []);
});

test('DV-296 · preserve the draft across cancellation, a duplicate ID and a concurrent plan edit', browserOptions, async t => {
  const lab = releaseLab(t);
  lab.seed();
  lab.save('releases/VER-X.yaml', { schema_version: 1, id: 'VER-X', name: 'Past', state: 'published' });
  lab.save('releases/VER-Y.yaml', { schema_version: 1, id: 'VER-Y', name: 'Future', state: 'planned' });
  const daemon = await lab.start(['--offline']);
  const { page, task, create, errors, snapshot } = await open(t, lab.invoke(['view']).url);
  await create();
  const menu = select(task, 'Target version');
  assert.equal(await menu.count(), 1);
  await field(task, 'Title').fill('New instructions');
  await select(task, 'Type').selectOption('documentation');
  await menu.selectOption(second);
  const items = menu.locator('option');
  assert.deepEqual(await items.allTextContents(),
    ['Unscheduled', '2.1 · VER-A', '2.2 · VER-B', 'Past · VER-X · Frozen scope', 'Future · VER-Y', 'New version']);
  assert.ok(await items.nth(3).isDisabled());
  const editor = await versionDialog(page, menu);
  await page.keyboard.press('Escape');
  await editor.waitFor({ state: 'hidden' });
  assert.equal(await menu.inputValue(), second);
  assert.equal(await menu.evaluate(el => document.activeElement === el), true);
  await versionDialog(page, menu);
  await define(editor, first, '2.3');
  await button(editor, 'Create version').click();
  await editor.getByRole('alert').filter({ hasText: /already exists/ }).waitFor();
  assert.equal(await field(editor, 'Display name').inputValue(), '2.3');
  assert.equal(await menu.inputValue(), second);
  await button(editor, 'Cancel').click();
  await versionDialog(page, menu);
  await define(editor, 'VER-C', '2.3');
  lab.git('branch', 'a-new-branch', 'main');
  const changed = lab.read('releases/VER-Y.yaml');
  lab.save('releases/VER-Y.yaml', { ...changed, name: 'Future revision' });
  await button(editor, 'Create version').click();
  await editor.getByRole('alert').waitFor();
  assert.equal(await field(editor, 'Display name').inputValue(), '2.3');
  assert.equal(await menu.inputValue(), second);
  assert.equal(lab.read('releases/VER-A.yaml').name, '2.1');
  await button(editor, 'Create version').click();
  await editor.waitFor({ state: 'hidden' });
  assert.equal(await menu.inputValue(), 'VER-C');
  assert.equal(await field(task, 'Title').inputValue(), 'New instructions');
  assert.equal(await select(task, 'Type').inputValue(), 'documentation');
  assert.match((await items.allTextContents()).join(' '), /Future revision/);
  await task.getByRole('button', { name: 'Create task', exact: true }).waitFor();
  await items.filter({ hasText: '2.3 · VER-C' }).waitFor({ state: 'attached' });
  assert.equal(await select(task, 'Git target').locator('option:checked').innerText(), 'Local only/main');
  await snapshot('selected-version');
  await menu.selectOption('VER-Y');
  await button(task, 'Create task').click();
  await page.getByText('New instructions', { exact: true }).waitFor();
  const created = lab.invoke(['ticket', 'list']).find(t => t.title === 'New instructions');
  assert.equal(created.target_version, 'VER-Y');
  assert.equal(created.source.target_branch, 'main');
  assert.deepEqual(lab.read('planning/backlog.yaml').version_order, [first, second, 'VER-X', 'VER-Y', 'VER-C', null]);
  assert.deepEqual(errors, []);
  lab.invoke(['stop']);
  await daemon.closed;
});

test('DV-296 · only create versions via the print viewer and keep the plan out of the verified delivery', async t => {
  const lab = await printLab(t);
  const { revision } = await lab.get('backlog');
  const ordinary = await lab.connect(lab.ordinary());
  const version = { id: 'VER-1', action: 'create_version', name: 'First', description: 'First test' };
  assert.equal((await ordinary('backlog', post(version, revision))).status, 403);
  for (const action of ['make_immediate', 'move_ticket', 'order_version', 'edit_version']) {
    assert.equal((await lab.request('backlog', post({ ...version, action }, revision))).status, 403);
  }
  assert.equal((await lab.request('backlog', post(version, revision))).status, 200);
  const group = (await lab.get('backlog')).groups.find(g => g.id === version.id);
  assert.equal(group.version.name, version.name);
  const path = name => join(lab.repo, '.vibe', name);
  const plan = readFileSync(path('planning/backlog.yaml'), 'utf8');
  await toDesign(lab);
  await lab.send('approveDesign');
  const tested = await acceptForMerge(lab);
  assert.equal(tested.delivery.blocked, undefined);
  for (const f of ['releases/extra.txt', 'releases/EXTRA.yaml', 'planning/manual.yaml']) {
    writeFileSync(path(f), 'Not a version');
    assert.ok((await lab.view()).delivery.blocked);
    rmSync(path(f));
  }
  await lab.send('merge');
  await lab.restart();
  const done = await lab.send('deploy');
  assert.equal(done.stage, 'done');
  assert.equal(lab.git(join(lab.root, 'delivery.git'), 'ls-tree', '-r', '--name-only', 'main',
    '.vibe/releases', '.vibe/planning'), '');
  assert.equal(readFileSync(path('planning/backlog.yaml'), 'utf8'), plan);
});

test('DV-296 · a removed version cannot silently become an unlinked target in the viewer', browserOptions, async t => {
  const lab = releaseLab(t);
  lab.seed();
  const server = await lab.start(['--offline']);
  const { task, create } = await open(t, lab.invoke(['view']).url);
  await create();
  await field(task, 'Title').fill('Revisit the change');
  const menu = select(task, 'Target version');
  await menu.selectOption(second);
  rmSync(lab.path('releases', second + '.yaml'));
  await button(task, 'Create task').click();
  await task.getByRole('alert').first().waitFor();
  assert.equal(lab.invoke(['ticket', 'list']).length, 3);
  assert.equal(await field(task, 'Title').inputValue(), 'Revisit the change');
  await menu.selectOption(first);
  await button(task, 'Create task').click();
  await task.waitFor({ state: 'hidden' });
  assert.equal(lab.invoke(['ticket', 'list']).find(t => t.title === 'Revisit the change').target_version, first);
  lab.invoke(['stop']);
  await server.closed;
});
