import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { browserLab, browserOptions } from './browser.mjs';
import { draftLab, target, transport } from './draft.mjs';
import { changeTicket } from './pins.mjs';

test('DV-246 · an open ticket shows the saved PR after the command and remains readable offline', {
  skip: transport.skip || browserOptions.skip
}, async t => {
  const lab = await draftLab(t);
  lab.commit();
  const { browser, snapshot } = await browserLab(t, 'AG-246');
  const page = await browser.newPage({ viewport: { width: 1160, height: 900 } });
  page.setDefaultTimeout(7500);
  const external = [];
  await page.route('https://**/*', route => {
    external.push(route.request().url());
    return route.abort();
  });
  const open = async () => {
    // A grant only changes the fragment. Leave the existing document to start a fresh session.
    await page.goto('about:blank');
    await page.goto(lab.invoke(['view']).url);
    await page.getByRole('button', { name: /Prepare release notes/ }).click();
  };
  await open();
  const panel = page.getByRole('region', { name: 'Pull request' });
  await panel.getByText('dotvibe ticket draft-pr ' + lab.id, { exact: true }).waitFor();
  assert.ok((await panel.innerText()).includes('origin/' + target));
  assert.deepEqual(lab.calls(), ['fetch']);
  const receipt = lab.draft(lab.draft().revision);
  const link = panel.getByRole('link', { name: 'sample/lab#31' });
  await link.waitFor();
  await link.focus();
  assert.equal(await link.getAttribute('href'), receipt.url);
  assert.equal(await link.getAttribute('rel'), 'noopener noreferrer');
  assert.ok((await panel.innerText()).includes(lab.workspace.branch));
  await snapshot(page, 'draft-desktop');
  const before = lab.calls();
  await lab.restart(['--offline']);
  await page.setViewportSize({ width: 360, height: 800 });
  await open();
  await link.scrollIntoViewIfNeeded();
  await panel.getByText(/Saved link/).waitFor();
  assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
  await snapshot(page, 'draft-phone');
  assert.deepEqual(lab.calls(), before);
  const source = lab.read().source;
  changeTicket({ ticket: join(lab.knowledge, 'tickets', lab.id, 'ticket.md') },
    { source: { ...source, github_repository: 'sample/../../malformed' } });
  await open();
  await panel.getByText('#31', { exact: true }).waitFor();
  assert.equal(await panel.getByRole('link').count(), 0);
  assert.deepEqual(external, []);
});
