import assert from 'node:assert/strict';
import test from 'node:test';
import { browserLab, browserOptions } from './browser.mjs';
import { agentProject } from './workflow-runner.mjs';
import { printLab } from './print-lab.mjs';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const question = 'What should the new option do?';

async function openTicket(t, live) {
  const lab = live ? await agentProject(t) : await printLab(t);
  await lab.send('start');
  await lab.send('discuss');
  if (live) await lab.until(v => v.run.question === question);
  const { browser, snapshot } = await browserLab(t, 'IT-REPLY-289');
  const page = await browser.newPage({ viewport: { width: 881, height: 904 } });
  page.setDefaultTimeout(12000);
  await page.goto(lab.link());
  await page.locator('.card').first().click();
  const field = page.getByLabel('Message to analyst', { exact: true });
  await field.waitFor();
  const posts = [];
  page.on('request', r => {
    if (r.method() === 'POST' && r.url().endsWith(lab.route)) posts.push(r.postDataJSON().action);
  });
  // Only delay the next pushed refresh. The other tab and the command endpoint stay live.
  async function during(trigger, act, fail = false) {
    const release = Promise.withResolvers();
    const incoming = page.waitForRequest(r => r.method() === 'GET' && r.url().endsWith(lab.route));
    await page.route('**/v1/' + lab.route, async route => {
      assert.equal(route.request().method(), 'GET');
      await release.promise;
      if (fail) await route.abort();
      else await route.continue();
    }, { times: 1 });
    await trigger();
    try {
      await incoming;
      await act();
    } finally { release.resolve(); }
  }
  return { lab, page, field, during, posts, snapshot };
}

for (const live of [true, false]) {
  test('DV-289 · keep typing and submit once during a note refresh in ' + (live ? 'Codex' : 'offline') + ' mode', browserOptions, async t => {
    const { lab, page, field, during, posts, snapshot } = await openTicket(t, live);
    const message = live ? 'Add a Proof label' : 'A5, 11 mm';
    await field.fill(message.slice(0, -3));
    await during(() => lab.send('note', { text: 'Do not forward.' }), async () => {
      await field.press('End');
      await field.pressSequentially(message.slice(-3));
      assert.equal(await field.inputValue(), message);
      await field.press('Enter');
      await field.press('Enter');
      await page.getByText('Waiting for the ticket update…').waitFor();
      assert.equal(posts.length, 0);
      if (live) await snapshot(page, 'waiting');
    });
    await button(page, 'Review diff').waitFor();
    assert.equal(await field.inputValue(), '');
    assert.deepEqual(posts, ['message']);
    const { messages, run } = await lab.view();
    assert.equal(messages.filter(m => m.text === message).length, 1);
    assert.equal(run.discussion, true);
    if (live) {
      assert.equal(lab.calls().length, 2);
      assert.equal(lab.calls()[1].input.request, message);
      assert.doesNotMatch(JSON.stringify(lab.calls()), /Do not forward/);
    }
    assert.equal(run.stage, 'spec');
  });
}

test('DV-289 · another tab can change the recipient but cannot forward an old draft', browserOptions, async t => {
  const { lab, page, field, during, posts, snapshot } = await openTicket(t, false);
  await lab.send('message', { text: 'A4, 12 mm' });
  await button(page, 'Review diff').waitFor();
  const draft = 'A5, 14 mm';
  await field.fill(draft);
  await during(() => lab.send('approveSpec'), async () => { await field.press('Enter'); });
  await page.getByText('The conversation changed. Your message was not sent. Review your draft.').waitFor();
  const kept = page.locator('.print-compose textarea');
  assert.equal(await kept.inputValue(), draft);
  assert.deepEqual(posts, []);
  const view = await lab.view();
  assert.equal(view.stage, 'design');
  assert.equal(view.run.design, undefined);
  assert.ok(!view.messages.some(m => m.text.includes(draft)));
  await snapshot(page, 'changed');
});

test('DV-289 · retain the draft on a failed read without auto-sending it on recovery', browserOptions, async t => {
  const { lab, page, field, during, posts } = await openTicket(t, true);
  await field.fill('Add Proof.');
  await during(() => lab.send('note', { text: 'Reopen this.' }), async () => {
    await button(page, 'Send to analyst').click();
    await page.getByText('Waiting for the ticket update…').waitFor();
  }, true);
  const alert = page.getByRole('alert').filter({ has: page.getByRole('button') });
  await alert.waitFor();
  assert.equal(await field.inputValue(), 'Add Proof.');
  await alert.getByRole('button').click();
  await page.getByText('Internal note · Reopen this.', { exact: true }).waitFor();
  assert.equal(lab.calls().length, 1);
  assert.deepEqual(posts, []);
  await field.press('Enter');
  await button(page, 'Review diff').waitFor();
  assert.deepEqual(posts, ['message']);
  assert.equal(lab.calls().length, 2);
});

test('DV-289 · editing a waiting draft cancels the send and preserves the new text', browserOptions, async t => {
  const { lab, page, field, during, posts } = await openTicket(t, false);
  await field.fill('A4, 12 mm');
  await during(() => lab.send('note', { text: 'Keep this.' }), async () => {
    await field.press('Enter');
    await page.getByText('Waiting for the ticket update…').waitFor();
    await field.fill('A5, 12 mm');
    assert.equal(await page.getByText('Waiting for the ticket update…').count(), 0);
  });
  await page.getByText('Internal note · Keep this.', { exact: true }).waitFor();
  assert.equal(await field.inputValue(), 'A5, 12 mm');
  assert.deepEqual(posts, []);
  await field.press('Enter');
  await button(page, 'Review diff').waitFor();
  assert.deepEqual(posts, ['message']);
  assert.ok((await lab.view()).changes[0].after.includes('A5'));
});

test('DV-289 · a competing reply keeps the next submission local until reconfirmed', browserOptions, async t => {
  const { lab, page, field, during, posts } = await openTicket(t, false);
  const draft = 'A4, 15 mm';
  await field.fill(draft);
  await during(() => lab.send('message', { text: 'A5, 12 mm' }), async () => { await field.press('Enter'); });
  await page.getByText('The conversation changed. Your message was not sent. Review your draft.').waitFor();
  assert.equal(await field.inputValue(), draft);
  assert.deepEqual(posts, []);
  await field.press('Enter');
  await page.getByRole('log').getByText(draft, { exact: true }).waitFor();
  assert.deepEqual(posts, ['message']);
  assert.ok((await lab.view()).changes[0].after.includes('A4'));
});

for (const live of [true, false]) {
  test('DV-291 · retain review focus on a late update in ' + (live ? 'Codex' : 'offline') + ' mode', browserOptions, async t => {
    const { lab, page, field, during, posts } = await openTicket(t, live);
    await lab.send('message', { text: live ? 'Add a Proof label' : 'A5, 11 mm' });
    const review = button(page, 'Review diff');
    const focused = target => target.evaluate(el => document.activeElement === el);
    await review.click();
    const diff = page.locator('.candidate-diff');
    const original = await diff.innerText();
    await page.keyboard.press('Escape');
    await review.waitFor();
    assert.ok(await focused(review));
    const before = await lab.view();
    await during(() => lab.send('note', { text: 'After closing' }), async () => {
      assert.ok(await focused(review), 'a background read must not move focus to the document');
      await page.keyboard.press('Enter');
      assert.equal(await diff.innerText(), original);
      assert.ok(await button(page, 'Approve & commit Spec').isDisabled());
      await page.keyboard.press('Escape');
      await review.waitFor();
      assert.ok(await focused(review));
    });
    await page.getByRole('log').getByText(/After closing/).waitFor();
    assert.ok(await focused(review));
    await page.keyboard.press('Enter');
    assert.equal(await diff.innerText(), original);
    await page.keyboard.press('Escape');
    await review.waitFor();
    await during(() => lab.send('note', { text: 'Let me type' }), async () => {
      await page.keyboard.press('Tab');
      assert.ok(await focused(field));
      await page.keyboard.type('Follow up');
    });
    await page.getByRole('log').getByText(/Let me type/).waitFor();
    assert.ok(await focused(field));
    assert.equal(await field.inputValue(), 'Follow up');
    assert.deepEqual(posts, []);
    const after = await lab.view();
    assert.equal(after.stage, 'spec');
    assert.deepEqual(after.run.live?.attempts, before.run.live?.attempts);
    assert.equal(after.run.head, before.run.head);
    assert.deepEqual(after.changes, before.changes);
  });
}

test('DV-291 · never open the previous stage while the next proposal loads', browserOptions, async t => {
  const { lab, page, during, posts } = await openTicket(t, false);
  await lab.send('message', { text: 'A4, 12 mm' });
  const review = button(page, 'Review diff');
  await review.waitFor();
  await during(() => lab.send('approveSpec'), async () => {
    await page.locator('.ticket-stage').getByText('Architecture', { exact: true }).waitFor();
    assert.equal(await review.count(), 0, 'the old Spec opener is gone when the ticket reaches Design');
  });
  await review.click();
  await button(page, 'Approve & commit Architecture').waitFor();
  assert.equal(await button(page, 'Approve & commit Spec').count(), 0);
  assert.deepEqual(posts, []);
  const after = await lab.view();
  assert.equal(after.stage, 'design');
  assert.equal(after.run.design, undefined);
});

test('DV-292 · do not reopen the superseded diff while a local edit is loading', browserOptions, async t => {
  const { lab, page, posts } = await openTicket(t, false);
  await lab.send('message', { text: 'A4, 12 mm' });
  await lab.send('approveSpec');
  await page.getByText('Proposed architecture', { exact: true }).waitFor();
  const review = button(page, 'Review diff');
  await review.click();
  const updated = 'Validate first. Use one margin for all sides.';
  await page.getByLabel('Edit description').fill(updated);
  const release = Promise.withResolvers();
  await page.route('**/v1/' + lab.route, async route => {
    if (route.request().method() === 'GET') await release.promise;
    await route.continue();
  });
  try {
    await button(page, 'Update architecture').click();
    await page.getByLabel('Edit description').waitFor({ state: 'detached' });
    assert.ok(await review.isDisabled(), 'the saved proposal is newer than the one in the viewer');
  } finally { release.resolve(); }
  await review.click();
  await page.locator('.candidate-diff').getByText(updated, { exact: false }).first().waitFor();
  assert.deepEqual(posts, ['editDesign']);
  assert.equal((await lab.view()).run.design, undefined);
});
