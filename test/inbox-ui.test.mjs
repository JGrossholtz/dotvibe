import assert from 'node:assert/strict';
import test from 'node:test';
import { browserLab, browserOptions } from './browser.mjs';
import { feature } from './conversation.mjs';
import { workerFixture } from './daemon.mjs';
import { linux, waiting } from './discussion.mjs';
import { evidence, manifest, queueDecisions } from './inbox.mjs';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const select = page => button(page, 'My decisions').click();

test('AG-003 · answer a single visit from the inbox, sync two pages and reopen an exact link', {
  skip: linux.skip || browserOptions.skip
}, async t => {
  const { lab, draft, read, first, other, initial, question, warning } = await queueDecisions(t);
  const { browser, snapshot } = await browserLab(t, 'AG-003');
  const main = await browser.newPage({ viewport: { width: 1360, height: 860 } });
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  const previous = await read(other.id);
  const before = initial.pending_question;
  const entry = (page, id) => page.locator('.inbox button[data-question-id="' + id + '"]');
  const proof = page => page.getByRole('button', { name: /Expiring evidence.*art-proof-51/ });
  const review = main.getByRole('button', { name: /Specification review.*Choose a paper size/ });
  const dialog = main.getByRole('dialog');
  for (const page of [main, phone]) {
    page.setDefaultTimeout(7500);
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(lab.invoke(['view']).url);
    await select(page);
    const inbox = page.getByRole('region', { name: 'Pending decisions' });
    await inbox.waitFor();
    assert.equal(await inbox.getByRole('button').count(), 4);
    assert.equal(await inbox.getByRole('link').count(), 4);
    const links = await inbox.getByRole('link').evaluateAll(nodes => nodes.map(n => n.href));
    assert.equal(new Set(links).size, 4);
    assert.ok(links.some(link => link.includes(initial.visit_id) && link.includes(before.id) && link.includes(initial.revision)));
    assert.ok(links.some(link => link.includes(question.visit_id) && link.includes(question.id)));
    assert.ok(links.every(link => !link.includes('connect=') && !link.includes('fixture-private')));
    for (const [q, task] of [[before, first], [question, other]]) {
      const row = entry(page, q.id);
      assert.match(await row.innerText(), /local:owner/);
      assert.ok((await row.innerText()).includes(task.priority));
      assert.equal(await row.locator('time').getAttribute('datetime'), task.deadline);
    }
    assert.equal(await proof(page).locator('time').getAttribute('datetime'), warning.expires_at);
    assert.ok(await inbox.evaluate(node => node.scrollWidth <= node.clientWidth));
    assert.ok(await page.locator('.toolbar').evaluate(node => node.scrollWidth <= node.clientWidth),
      'All decision filters fit the viewport');
    await snapshot(page, page === main ? 'inbox-before' : 'inbox-phone');
  }
  const search = main.getByRole('searchbox');
  for (const [phrase, result] of [['account number', question.id], [warning.id, warning.id]]) {
    await search.fill(phrase);
    const rows = main.locator('.inbox button');
    assert.equal(await rows.count(), 1);
    assert.ok((await rows.first().getAttribute('data-question-id') ?? await rows.first().innerText()).includes(result));
    await search.clear();
  }
  assert.match(await review.innerText(), /No deadline/);
  const old = await main.locator('.inbox a[href*="' + before.id + '"]').getAttribute('href');
  await main.locator('.inbox a[href*="' + draft.id + '"]').click();
  await dialog.getByText('Use Letter paper.', { exact: true }).first().waitFor();
  await dialog.locator('.spec-diff').waitFor();
  await button(main, 'Close dialog').click();
  await proof(main).click();
  await dialog.getByText(warning.id, { exact: true }).waitFor();
  await dialog.getByText(warning.source_revision.slice(0, 12), { exact: true }).waitFor();
  await button(main, 'Close dialog').click();
  await entry(main, before.id).click();
  assert.ok(main.url().endsWith(old));
  await main.reload();
  await dialog.locator('#' + before.id).waitFor();
  await dialog.getByLabel('Answer question').fill('B5');
  await button(main, 'Send answer').click();
  await dialog.getByRole('log').getByText('B5', { exact: true }).waitFor();
  const after = await waiting(() => read(first.id), s => s.pending_question && s.pending_question.id !== before.id);
  assert.equal(after.visit_id, initial.visit_id);
  assert.deepEqual(await read(other.id), previous);
  assert.equal(lab.inputs().length, 5);
  assert.equal(lab.inputs().at(-1).visit, initial.visit_id);
  assert.equal(lab.inputs().at(-1).mode, 'resume');
  assert.equal(lab.inputs().at(-1).changes[0].reply_to, before.id);
  await button(main, 'Close dialog').click();
  for (const page of [main, phone]) {
    await entry(page, after.pending_question.id).waitFor();
    assert.equal(await entry(page, before.id).count(), 0);
    assert.equal(await entry(page, question.id).count(), 1);
    assert.equal(await proof(page).count(), 1);
  }
  assert.equal(await review.count(), 1);
  await snapshot(main, 'inbox-after');
  await main.goto(new URL(old, main.url()).href);
  await main.getByRole('alert').getByText(/decision has changed/i).waitFor();
  assert.equal(await dialog.count(), 0);
  assert.deepEqual(errors, []);
  await lab.disconnect();
});

test('DV-003 · refresh an open inbox at expiration without a Git event or model request', browserOptions, async t => {
  const lab = workerFixture(t);
  const task = feature(lab);
  const { browser } = await browserLab(t, 'AG-003');
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const daemon = await lab.start(['--offline']);
  const ref = evidence(task.id, lab.git('rev-parse', 'HEAD'));
  ref.expires_at = new Date(Date.now() + 4500).toISOString();
  manifest(lab, [ref]);
  await page.goto(lab.invoke(['view']).url);
  await select(page);
  await page.getByText(ref.id, { exact: true }).waitFor();
  await page.getByText('No decisions waiting for you').waitFor();
  assert.ok(Date.now() >= Date.parse(ref.expires_at));
  assert.deepEqual(lab.invoke(['ticket', 'thread', task.id]).messages, []);
  lab.invoke(['stop']);
  await daemon.closed;
});
