import assert from 'node:assert/strict';
import test from 'node:test';
import { browserLab, browserOptions } from './browser.mjs';
import { discussionLab, linux } from './discussion.mjs';

test('DV-227 · an earlier board refresh cannot hide a newer question', {
  skip: linux.skip || browserOptions.skip
}, async t => {
  const lab = await discussionLab(t);
  const { browser } = await browserLab(t, 'AG-227');
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(lab.invoke(['view']).url);
  const card = page.getByRole('button', { name: /Choose a paper size/ });
  await card.waitFor();
  const earlier = Promise.withResolvers();
  await page.route('**/v1/board', async route => {
    const response = await route.fetch();
    earlier.resolve(() => route.fulfill({ response }));
  }, { times: 1 });
  await page.getByRole('button', { name: 'Refresh board' }).click();
  const deliver = await earlier.promise;
  lab.start(1);
  await card.getByText('Paper size?').waitFor();
  const received = page.waitForResponse(r => r.url().endsWith('/v1/board'));
  await deliver();
  await (await received).finished();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.match(await card.innerText(), /Paper size\?/);
  await lab.disconnect();
});
