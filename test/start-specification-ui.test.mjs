import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { browserLab, browserOptions } from './browser.mjs';
import { workerFixture } from './daemon.mjs';
import { feature } from './conversation.mjs';
import { linux } from './discussion.mjs';
import { runnerLab } from './runner.mjs';
import { changeTicket, linkSpec } from './pins.mjs';

const options = { skip: linux.skip || browserOptions.skip };
const button = (page, name) => page.getByRole('button', { name, exact: true });
const inView = node => { const r = node.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; };
const fits = node => node.scrollWidth <= node.clientWidth + 1;
const plan = page => page.getByRole('dialog', { name: 'Review specification discussion' });
const open = (page, id) => page.locator('[data-plan-ticket="' + id + '"] .plan-card').click();

async function browserFixture(t, lab) {
  const daemon = await lab.start(['--offline']);
  const { browser, snapshot } = await browserLab(t, 'AG-278');
  async function view(allowed = true, width = 1280) {
    const page = await browser.newPage({ viewport: { width, height: 820 } });
    page.setDefaultTimeout(7500);
    await page.goto(lab.invoke(['view', ...(allowed ? ['--allow-spec'] : [])]).url);
    await button(page, 'Backlog').click();
    return page;
  }
  return { daemon, view, snapshot, close: async () => { lab.invoke(['stop']); await daemon.closed; } };
}

function longTicket(lab, title) {
  const { id } = feature(lab, title);
  const ticket = join(lab.knowledge, 'tickets', id, 'ticket.md');
  appendFileSync(ticket, 'Please keep the margins.\n'.repeat(90));
  return { id, ticket, knowledge: lab.knowledge };
}

test('DV-278 · enter Spec from the backlog, inspect exact input, defer and confirm in the same visit', options, async t => {
  const lab = runnerLab(t, 'draft');
  const record = longTicket(lab, 'Clarify printable margins');
  const { id } = record;
  linkSpec(record);
  const { daemon, view, snapshot, close } = await browserFixture(t, lab);
  const page = await view(), witness = await view(false);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const read = () => lab.invoke(['ticket', 'show', id]);
  const runs = () => lab.invoke(['ticket', 'runs', id]);
  const trees = () => lab.git('worktree', 'list', '--porcelain');
  const before = trees();
  await open(page, id);
  const start = button(page, 'Start specification');
  await start.waitFor();
  assert.ok(await start.evaluate(inView));
  assert.equal(trees(), before);
  assert.equal(read().stage, 'backlog');
  assert.equal(await button(page, 'Open worktree').count(), 0);
  await page.getByRole('log').getByText(/Comments never start the agent/).waitFor();
  await snapshot(page, 'entry');
  await start.press('Enter');
  const review = plan(page);
  await button(review, 'Start discussion').waitFor();
  const ticket = read();
  assert.equal(ticket.stage, 'spec');
  assert.ok(ticket.selected_worker && ticket.visit_id && ticket.context_id);
  const after = trees();
  assert.ok(after.includes('refs/heads/' + ticket.source.work_branch));
  assert.equal(after.split('worktree ').length, before.split('worktree ').length + 1);
  assert.equal(await review.getByRole('spinbutton').count(), 0);
  assert.doesNotMatch(await review.innerText(), /turns|allowance/i);
  assert.match(await review.innerText(), /answers.*comments.*corrections/i);
  for (const value of ['analyst', 'openai', 'fixture-a', 'REQ-PAPER-001', 'SPEC-PRINT-001',
    ticket.selected_worker, 'agents/spec.agent.md', 'Read-only', 'Offline']) {
    assert.ok((await review.innerText()).includes(value), value);
  }
  assert.doesNotMatch(await review.textContent(), /REQ-PAPER-002|fixture-private|Do not share this paragraph/);
  await review.locator('summary').first().click();
  await review.getByText(/Leave at least 20 mm/).waitFor();
  assert.deepEqual(runs(), []);
  await button(review, 'Not now').click();
  const copy = button(page, 'Copy path');
  await copy.waitFor();
  assert.ok(await copy.evaluate(inView));
  await page.keyboard.press('Escape');
  await open(page, id);
  await button(page, 'Open worktree').click();
  await copy.waitFor();
  assert.equal(trees(), after);
  assert.equal(read().visit_id, ticket.visit_id);
  await open(witness, id);
  await witness.getByText(/dotvibe view --allow-spec/).waitFor();
  assert.equal(await button(witness, 'Start discussion').count(), 0);
  await button(page, 'Review discussion').click();
  await button(review, 'Start discussion').waitFor();
  await witness.getByLabel('Add a comment').fill('Use whole millimeters.');
  await button(witness, 'Post comment').click();
  await witness.getByRole('log').getByText('Use whole millimeters.').waitFor();
  await button(review, 'Start discussion').click();
  await review.getByRole('alert').waitFor();
  assert.deepEqual(runs(), []);
  await button(review, 'Refresh review').click();
  await button(review, 'Start discussion').waitFor();
  assert.equal(await review.getByLabel('Maximum turns').count(), 0);
  await review.getByRole('status').waitFor({ state: 'hidden' });
  assert.ok((await review.textContent()).includes('Use whole millimeters.'));
  await snapshot(page, 'review');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await review.evaluate(fits));
  await snapshot(page, 'phone-review');
  await button(review, 'Start discussion').click();
  await page.getByLabel('Answer question').waitFor();
  await witness.getByRole('log').getByText('Paper size?').waitFor();
  assert.equal(runs().length, 1);
  assert.equal(runs()[0].discussion.authorization, 'visit');
  assert.ok(await page.getByRole('dialog').evaluate(fits));
  await page.getByLabel('Answer question').fill('A4');
  await button(page, 'Send answer').click();
  await witness.getByRole('log').getByText('Orientation?').waitFor();
  await page.getByRole('log').getByText('Orientation?').waitFor();
  assert.equal(runs().length, 2);
  assert.equal('remaining' in runs()[0].discussion, false);
  assert.equal(read().visit_id, ticket.visit_id);
  assert.equal(read().stage, 'spec');
  const named = read().source.work_branch;
  assert.equal(named, 'dotvibe/answer-paper-size');
  assert.equal(trees(), after.replace('branch refs/heads/' + ticket.source.work_branch, 'branch refs/heads/' + named));
  await snapshot(page, 'phone-question');
  await page.getByLabel('Answer question').fill('Portrait');
  await button(page, 'Send answer').click();
  await witness.getByRole('log').getByText('Proposed criteria', { exact: true }).waitFor();
  await page.getByRole('log').getByText('Proposed criteria', { exact: true }).waitFor();
  const proposal = await (await daemon.request('/v1/tickets/' + id + '/specification')).json();
  assert.equal(proposal.gate, 'awaiting_approval');
  assert.equal(read().stage, 'spec');
  assert.equal(runs().length, 3);
  assert.equal(runs()[0].discussion.mode, 'resume');
  assert.ok(runs().every(run => run.discussion.authorization === 'visit'));
  assert.equal(await button(page, 'Review discussion').count(), 0);
  assert.deepEqual(errors, []);
  await close();
});

test('DV-292 · one review continues after a matching A5 answer without a counter', options, async t => {
  const lab = runnerLab(t);
  const { view, close } = await browserFixture(t, lab);
  const page = await view();
  await open(page, lab.id);
  await button(page, 'Review discussion').click();
  await button(plan(page), 'Start discussion').waitFor();
  assert.deepEqual(lab.runs(), []);
  await button(plan(page), 'Start discussion').click();
  await page.getByLabel('Answer question').waitFor();
  assert.equal(lab.runs()[0].discussion.authorization, 'visit');
  await page.getByLabel('Answer question').fill('A5');
  await button(page, 'Send answer').click();
  await page.getByRole('log').getByText('Orientation?').waitFor();
  const runs = lab.runs();
  assert.equal(runs.length, 2);
  assert.doesNotMatch(await page.getByRole('dialog').innerText(), /turns? left|allowance|Maximum turns/i);
  assert.equal(runs[0].discussion.visit, runs[1].discussion.visit);
  assert.equal(await button(page, 'Review discussion').count(), 0);
  await close();
});

test('DV-278 · show configuration and dependency blockers without losing manual access on a phone', browserOptions, async t => {
  const lab = workerFixture(t);
  const task = longTicket(lab, 'Start without an analyst');
  const blocked = longTicket(lab, 'Finish the printer task');
  const epic = longTicket(lab, 'Print settings');
  changeTicket(epic, { kind: 'epic', epic_color: 'rose' });
  changeTicket(blocked, { depends_on: [task.id], parent: epic.id });
  const { view, snapshot, close } = await browserFixture(t, lab);
  const page = await view(true, 390);
  for (const [id, hint] of [[blocked.id, /Check prerequisites/], [epic.id, /Tracking epic/]]) {
    await open(page, id);
    const note = page.getByRole('dialog').getByText(hint);
    await note.waitFor();
    assert.ok(await note.evaluate(inView));
    assert.equal(await button(page, 'Start specification').count(), 0);
    if (id === blocked.id) {
      const header = page.getByRole('dialog').locator('.ticket-heading');
      await header.getByText('#epic Print settings', { exact: true }).waitFor();
      assert.equal(await header.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(250, 233, 239)');
      assert.equal(await header.evaluate(fits), true);
    }
    await page.keyboard.press('Escape');
  }
  await open(page, task.id);
  const neutral = page.getByRole('dialog').locator('.ticket-heading');
  assert.equal(await neutral.locator('.epic-tag').count(), 0);
  assert.notEqual(await neutral.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(250, 233, 239)');
  const start = button(page, 'Start specification');
  assert.ok(await start.evaluate(inView));
  await start.click();
  const review = plan(page);
  await review.getByRole('alert').filter({ hasText: /no configured Spec analyst/i }).waitFor();
  assert.equal(await button(review, 'Start discussion').count(), 0);
  await snapshot(page, 'unconfigured');
  await button(review, 'Not now').click();
  await button(page, 'Copy path').waitFor();
  await button(page, 'Review discussion').waitFor();
  assert.ok(await button(page, 'Review discussion').evaluate(inView));
  await page.keyboard.press('Escape');
  await open(page, task.id);
  assert.ok(await button(page, 'Review discussion').evaluate(inView));
  assert.equal(lab.invoke(['ticket', 'show', task.id]).stage, 'spec');
  assert.deepEqual(lab.invoke(['ticket', 'runs', task.id]), []);
  await close();
});

test('DV-278 · make the absence of requirements explicit and leave a dismissed grant unused', options, async t => {
  const lab = runnerLab(t);
  const { view, close } = await browserFixture(t, lab);
  const page = await view();
  await open(page, lab.id);
  await button(page, 'Review discussion').click();
  await plan(page).getByText('No linked requirements').waitFor();
  await page.keyboard.press('Escape');
  await button(page, 'Review discussion').waitFor();
  assert.deepEqual(lab.runs(), []);
  await close();
});

test('DV-278 · distinguish an unavailable local runner from a missing analyst', options, async t => {
  const lab = runnerLab(t);
  lab.data.runners.codex.enabled = false;
  lab.save();
  const { view, close } = await browserFixture(t, lab);
  const page = await view();
  await open(page, lab.id);
  await button(page, 'Review discussion').click();
  await plan(page).getByRole('alert').filter({ hasText: /enable a local Codex runner/i }).waitFor();
  assert.equal(await button(page, 'Start discussion').count(), 0);
  assert.deepEqual(lab.runs(), []);
  await close();
});
