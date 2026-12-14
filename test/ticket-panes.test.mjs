import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { browserLab, browserOptions } from './browser.mjs';
import { feature } from './conversation.mjs';
import { workerFixture } from './daemon.mjs';
import { printLab, waitForStage } from './print-lab.mjs';
import { paper, print, size, traceLab } from './trace.mjs';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const fits = node => node.scrollWidth <= node.clientWidth + 1;

async function viewer(t, url) {
  const { browser, snapshot } = await browserLab(t, 'IT-PANES-295');
  const page = await browser.newPage({ viewport: { width: 1680, height: 950 } });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  const left = page.locator('.ticket-context');
  const right = page.locator('.ticket-current');
  const stage = async (label, position) => {
    await page.locator('.ticket-stage').getByText(label, { exact: true }).waitFor();
    await page.locator('.ticket-stage').getByText(position, { exact: true }).waitFor();
  };
  const columns = async () => {
    const [context, active] = await Promise.all([left.boundingBox(), right.boundingBox()]);
    assert.ok(context.x + context.width <= active.x + 1);
    assert.ok(active.width > context.width);
    assert.ok(context.width + active.width > 1450);
    for (const pane of [left, right]) assert.ok(await pane.evaluate(fits));
  };
  const escape = () => page.keyboard.press('Escape');
  return { page, left, right, stage, columns, escape, errors, snapshot: name => snapshot(page, name) };
}

test('DV-295 · follow the original request, live records and exact commits alongside the current discussion', browserOptions, async t => {
  const lab = await printLab(t);
  const { page, left, right, stage, columns, escape, snapshot, errors } = await viewer(t, lab.link());
  const base = lab.git(lab.repo, 'rev-parse', 'main');
  await page.locator('.stage-backlog .card').click();
  await button(page, 'Start specification').waitFor();
  assert.equal(await left.count(), 1, 'a dedicated pane holds the ticket context');
  await columns();
  await stage('Backlog', 'Step 1 of 11');
  await left.getByText(/Choose a default page size/).waitFor();
  await left.getByText('Unscheduled', { exact: true }).waitFor();
  await left.getByText('No commits yet', { exact: true }).waitFor();
  assert.equal(await left.locator('[data-commit]').count(), 0);
  await snapshot('backlog');
  await button(right, 'Start specification').click();
  await stage('Spec', 'Step 2 of 11');
  const reference = left.locator('[data-record="SPEC-PRINT-001"]');
  await reference.getByText('Print layout', { exact: true }).waitFor();
  await right.getByLabel('Message to analyst', { exact: true }).waitFor();
  assert.match(await reference.innerText(), /Starting specification/);
  assert.ok(!(await reference.innerText()).includes(base.slice(0, 10)));
  await reference.click();
  const original = page.getByRole('dialog').last();
  assert.match(await original.innerText(), /Starting specification/);
  assert.ok((await original.innerText()).includes(base));
  await escape();
  assert.equal(await left.locator('[data-commit]').count(), 0);
  const input = right.getByLabel('Message to analyst', { exact: true });
  await input.fill('A4, 10 mm');
  await input.press('Enter');
  await button(right, 'Review diff').waitFor();
  await left.getByText('SPEC-PRINT-001', { exact: true }).waitFor();
  await input.fill('Keep this in the editor');
  const spec = left.locator('[data-record="SPEC-PRINT-001"]');
  assert.match(await spec.innerText(), /Draft/);
  assert.ok(!(await spec.innerText()).includes(base.slice(0, 10)));
  assert.match(await spec.innerText(), /Print layout/);
  await spec.press('Enter');
  const detail = page.getByRole('dialog').last();
  await detail.getByText(/Leave at least 10 mm/).first().waitFor();
  assert.match(await detail.innerText(), /Draft/);
  assert.equal(await button(page, 'Approve & commit Spec').count(), 0);
  await escape();
  assert.equal(await spec.evaluate(el => el === document.activeElement), true);
  assert.equal(await input.inputValue(), 'Keep this in the editor');
  await snapshot('spec');
  await input.fill('');
  await lab.send('note', { text: 'Do not treat this note as a requirement.' });
  await lab.send('message', { text: 'A5, 15 mm' });
  await spec.click();
  await detail.getByText(/Leave at least 15 mm/).first().waitFor();
  await escape();
  const design = await lab.send('approveSpec');
  await stage('Architecture', 'Step 3 of 11');
  assert.equal((await lab.view()).stage, 'design');
  assert.match(await page.locator('.lane.stage-design h2').innerText(), /Architecture/);
  await spec.getByText(/^Approved · /).waitFor();
  assert.ok((await spec.innerText()).includes(design.run.spec.slice(0, 10)));
  const model = left.locator('[data-record="BLK-OUT"]');
  await model.click();
  await detail.getByText(/Draw the inner rectangle/).first().waitFor();
  await detail.getByText('layout.mjs', { exact: true }).waitFor();
  await escape();
  await snapshot('design');
  await lab.send('approveDesign');
  const view = await waitForStage(lab, 'human_validation');
  await stage('Human validation', 'Step 8 of 11');
  const snippets = left.locator('.ticket-answers');
  await snippets.locator('summary').click();
  assert.match(await snippets.innerText(), /A4, 10 mm[\s\S]+A5, 15 mm/);
  assert.doesNotMatch(await snippets.innerText(), /note as a requirement|approved|commit/i);
  await snippets.locator('summary').click();
  await button(left, 'View test results').click();
  await detail.locator('.print-results[open]').getByText('PASS', { exact: true }).first().waitFor();
  await escape();
  const current = (await lab.board()).tickets[0];
  assert.ok(current.source.work_branch);
  assert.ok((await left.innerText()).includes(current.source.work_branch));
  await spec.click();
  assert.ok((await detail.innerText()).includes(design.run.spec.slice(0, 10)));
  await escape();
  const edits = view.run.history.filter(entry => entry.files);
  assert.ok(edits.length >= 4);
  assert.equal(await left.locator('[data-commit]').count(), edits.length);
  const chat = right.getByLabel('Message to developer', { exact: true });
  await chat.fill('How do I test the margin?');
  for (const entry of edits) {
    await left.locator('[data-commit="' + entry.head + '"]').click();
    const patch = await detail.locator('.candidate-diff').textContent();
    assert.equal(patch.trimEnd(), lab.git(lab.repo, 'show', '--no-ext-diff', '--no-textconv', '--format=fuller', entry.head, '--'));
    await escape();
  }
  assert.equal(await chat.inputValue(), 'How do I test the margin?');
  await left.evaluate(node => { node.scrollTop = 0; });
  await snapshot('validation');
  await button(left, 'View comparison').click();
  await detail.locator('img').first().waitFor();
  assert.equal(await detail.locator('img').count(), 2);
  assert.equal(await button(detail, 'Accept feature').isDisabled(), true);
  await escape();
  await page.setViewportSize({ width: 375, height: 812 });
  await stage('Human validation', 'Step 8 of 11');
  await snapshot('phone-chat');
  await button(page, 'Ticket info').click();
  assert.equal(await right.locator('.ticket-action').isVisible(), false);
  assert.ok(await left.evaluate(fits));
  await spec.click();
  await detail.getByText(/Leave at least 15 mm/).first().waitFor();
  await escape();
  await snapshot('phone-info');
  await button(page, 'Current stage').click();
  assert.equal(await chat.inputValue(), 'How do I test the margin?');
  await button(right, 'Send question').click();
  await right.getByRole('log').getByText('How do I test the margin?', { exact: true }).waitFor();
  await escape();
  await page.locator('.stage-human_validation .card').click();
  await stage('Human validation', 'Step 8 of 11');
  await page.setViewportSize({ width: 1280, height: 800 });
  await button(left, 'View comparison').waitFor();
  assert.equal(await left.locator('[data-commit]').count(), edits.length);
  assert.equal(lab.git(lab.repo, 'rev-parse', 'main'), base);
  assert.equal(lab.git(join(lab.root, 'delivery.git'), 'for-each-ref'), '');
  assert.deepEqual(errors, []);
});

test('DV-295 · ordinary tickets resolve linked docs, actual architecture, release, revision and lazy Git diffs', browserOptions, async t => {
  const lab = traceLab(t);
  lab.seed();
  // The trace-only fixture omits the status required to render the full documents.
  for (const file of ['paper.md', 'print.md']) {
    const path = lab.path('docs', 'specs', file);
    writeFileSync(path, readFileSync(path, 'utf8').replace('revision: 2', 'status: draft\nrevision: 2'));
  }
  lab.edit(lab.early, { specs: [paper, print], requirements: [size], blocks: ['BLK-PRINTER'], interfaces: ['IF-MISSING'] });
  const doc = lab.path('tickets', lab.early, 'ticket.md');
  appendFileSync(doc, '\nOnly portrait invoices should change.\n');
  lab.save('docs/arch/model/architecture.yaml', {
    schema: 1, revision: 3, project: 'button-lab', blocks: [
      { id: 'BLK-PRINTER', name: 'Invoice printer', description: 'Render invoices for the selected paper size.' },
      { id: 'BLK-PICKER', name: 'Sheet selector', role: 'Resolve a size.', requirements: [size] },
      { id: 'BLK-OTHER', name: 'Unrelated', description: 'Leave this alone.' }
    ]
  });
  const original = readFileSync(doc, 'utf8');
  await lab.start(['--offline']);
  const { page, left, right, stage, columns, escape, snapshot, errors } = await viewer(t, lab.invoke(['view']).url);
  const requests = [];
  page.on('request', r => { if (/\/v1\/(links|commits)/.test(r.url())) requests.push(r.url()); });
  await page.locator('.card').filter({ hasText: 'Paper settings' }).click();
  await page.locator('.detail').waitFor();
  assert.equal(await left.count(), 1, 'regular projects use the same wide ticket');
  await stage('Backlog', 'Step 1 of 11');
  await columns();
  await left.getByText(/Only portrait invoices/).waitFor();
  assert.match(await left.innerText(), /VER-A/);
  assert.match(await left.innerText(), /2\.1/);
  const draft = right.locator('textarea').last();
  await draft.fill('Remember Letter.');
  const detail = page.getByRole('dialog').last();
  await left.locator('[data-record="' + paper + '"]').getByText('Paper size', { exact: true }).waitFor();
  for (const id of [paper, print]) {
    await left.locator('[data-record="' + id + '"]').click();
    await detail.getByText('Respect the printing preferences.').waitFor();
    await escape();
  }
  await left.locator('[data-record="BLK-PRINTER"]').click();
  await detail.getByText('Render invoices for the selected paper size.').waitFor();
  await escape();
  await left.locator('[data-record="BLK-PICKER"]').click();
  await detail.getByText('Resolve a size.').waitFor();
  await escape();
  assert.match(await left.innerText(), /IF-MISSING/);
  assert.doesNotMatch(await left.innerText(), /BLK-OTHER/);
  assert.deepEqual(requests, []);
  await button(left, 'Show commits').click();
  await left.locator('[data-commit="' + lab.oid + '"]').click();
  await detail.getByText('First-parent diff', { exact: true }).click();
  assert.match(await detail.locator('pre').innerText(), /\+A4/);
  await escape();
  assert.equal(await draft.inputValue(), 'Remember Letter.');
  await snapshot('ordinary');
  await page.setViewportSize({ width: 390, height: 810 });
  assert.ok(await right.evaluate(fits));
  await button(page, 'Ticket info').click();
  assert.ok(await left.evaluate(fits));
  await button(page, 'Current stage').click();
  assert.equal(await draft.inputValue(), 'Remember Letter.');
  assert.equal(readFileSync(doc, 'utf8'), original);
  assert.equal(lab.git('rev-parse', 'HEAD'), lab.oid);
  assert.deepEqual(errors, []);
});

test('DV-295 · the ticket stage follows its saved route and never guesses a missing pin', async t => {
  const lab = traceLab(t);
  const prototype = lab.invoke(['ticket', 'create', '--type', 'prototype', '--branch', 'main', '--title', 'Explore an option']);
  lab.edit(lab.late, { workflow_snapshot: 'b'.repeat(64) });
  const server = await lab.start(['--offline']);
  const context = async id => {
    const result = await server.request('/v1/tickets/' + id + '/context');
    assert.equal(result.status, 200);
    return result.json();
  };
  assert.deepEqual((await context(prototype.id)).stages, ['backlog', 'trial', 'abandoned', 'prepare', 'handoff']);
  const original = readFileSync(lab.path('workflow.yaml'), 'utf8');
  const data = await context(lab.early);
  assert.equal(data.stages.length, 11);
  writeFileSync(lab.path('workflow.yaml'), original.replace('version: 4', 'version: 9'));
  assert.deepEqual((await context(lab.early)).stages, data.stages);
  assert.equal((await context(lab.late)).stages, undefined);
});

test('DV-295 · repeat corrections keep the latest clarification and never promote an ordinary note', browserOptions, async t => {
  const lab = workerFixture(t);
  const { id } = feature(lab);
  const server = await lab.start(['--offline']);
  lab.invoke(['ticket', 'open', id]);
  lab.invoke(['ticket', 'question', id, '--text', 'Which margin?']);
  const { page, left, right, snapshot } = await viewer(t, lab.invoke(['view']).url);
  const card = page.locator('[data-ticket-id="' + id + '"]');
  await card.click();
  const log = right.getByRole('log');
  const draft = right.getByLabel('Add a comment');
  const entry = text => log.locator('article').filter({ hasText: text });
  const correct = async (before, after) => {
    await button(entry(before), 'Correct').click();
    await draft.fill(after);
    await button(right, 'Save correction').click();
    await entry(after).waitFor();
  };
  await right.getByLabel('Answer question').fill('20 mm');
  await button(right, 'Send answer').click();
  await left.locator('.ticket-answers summary').click();
  await draft.fill('Private reminder');
  await button(right, 'Post comment').click();
  await correct('Private reminder', 'Later reminder');
  await correct('20 mm', '12 mm');
  await correct('12 mm', '15 mm');
  const answers = left.locator('.ticket-answers p');
  const verify = async () => {
    assert.equal(await answers.count(), 1);
    assert.match(await answers.innerText(), /15 mm/);
    assert.equal(await log.locator('article').count(), 6);
  };
  await verify();
  await page.reload();
  await card.click();
  await entry('15 mm').waitFor();
  await left.locator('.ticket-answers summary').click();
  await verify();
  await snapshot('corrected');
  lab.invoke(['stop']);
  await server.closed;
});
