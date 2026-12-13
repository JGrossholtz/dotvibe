import assert from 'node:assert/strict';
import test from 'node:test';
import { browserLab, browserOptions } from './browser.mjs';
import { discussionLab, linux } from './discussion.mjs';

const options = { skip: linux.skip || browserOptions.skip };

async function openTicket(browser, lab) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(5000);
  await page.goto(lab.invoke(['view']).url);
  await page.getByRole('button', { name: /Choose a paper size/ }).click();
  await page.getByRole('log').waitFor();
  return page;
}

test('DV-227 · show what the next reply shares and leave the proposal in Spec across viewers', options, async t => {
  const lab = await discussionLab(t, 'slow');
  const { browser, snapshot } = await browserLab(t, 'AG-227');
  const page = await openTicket(browser, lab);
  const witness = await openTicket(browser, lab);
  const button = name => page.getByRole('button', { name, exact: true });
  const reply = page.getByLabel('Answer question');
  const log = witness.getByRole('log');
  const send = async text => {
    await reply.fill(text);
    await button('Send answer').click();
    await log.getByText(text, { exact: true }).waitFor();
  };
  lab.start(4);
  await log.getByText('Paper size?').waitFor();
  const notice = page.getByRole('note', { name: 'Provider access' });
  await notice.getByText('Turns left 3').waitFor();
  assert.match(await notice.innerText(), /fixture-a/);
  assert.match(await notice.innerText(), /answer.*comments.*corrections/i);
  await button('Default').click();
  assert.equal(await reply.inputValue(), 'Default');
  await page.getByRole('dialog').getByText('Waiting for input').waitFor();
  await snapshot(page, 'first-question');
  await send('Letter');
  await page.getByLabel('Add a comment').fill('Use metric units for margins.');
  const response = page.waitForResponse(r => r.url().endsWith('/messages') && r.request().method() === 'POST');
  await button('Post comment').click();
  const saved = await response;
  assert.equal(saved.status(), 201, await saved.text());
  await log.getByText('Use metric units for margins.').waitFor();
  await notice.getByText('Turns left 2').waitFor();
  await log.getByText('Orientation?').waitFor();
  await send('Portrait');
  await log.getByText('Margins?').waitFor();
  await notice.getByText('Turns left 1').waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await reply.scrollIntoViewIfNeeded();
  await snapshot(page, 'phone-question');
  assert.ok(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth));
  await send('20 mm');
  await log.getByText('Proposed criteria', { exact: true }).waitFor();
  await page.getByText('Proposed criteria', { exact: true }).waitFor();
  assert.equal(await page.getByText('Use the requested size, orientation and margins.').count(), 1);
  assert.equal(await notice.count(), 0);
  assert.equal(await reply.count(), 0);
  await button('Show session log').click();
  const panel = page.getByRole('region', { name: 'Local sessions' });
  await panel.getByText('Resumed session').waitFor();
  assert.match(await panel.innerText(), /New messages 1/);
  assert.doesNotMatch(await panel.innerText(), /fixture-private|private-test|native-error/);
  assert.equal(lab.inputs().length, 4);
  assert.equal(lab.invoke(['ticket', 'show', lab.id]).stage, 'spec');
  await witness.getByRole('dialog').getByText('Awaiting review', { exact: true }).waitFor();
  await snapshot(witness, 'proposal');
  await lab.disconnect();
});

test('DV-227 · a reply at the turn limit stays visible with instructions to resume', options, async t => {
  const lab = await discussionLab(t);
  const { browser, snapshot } = await browserLab(t, 'AG-227');
  lab.start(1);
  await lab.question();
  const page = await openTicket(browser, lab);
  const note = page.getByRole('note', { name: 'Provider access' });
  await note.getByText(/new allowance/).waitFor();
  await page.getByLabel('Answer question').fill('Letter');
  await page.getByRole('button', { name: 'Send answer' }).click();
  await page.getByRole('alert').filter({ hasText: /turn limit.*ticket discuss/ }).waitFor();
  await page.getByRole('log').getByText('Letter').waitFor();
  assert.equal(await page.getByText('Answer saved. Continuation queued.').count(), 0);
  await page.getByRole('dialog').getByText('Queued', { exact: true }).waitFor();
  await snapshot(page, 'blocked');
  assert.equal(lab.inputs().length, 1);
  await lab.disconnect();
});
