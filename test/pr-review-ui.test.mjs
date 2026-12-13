import assert from 'node:assert/strict';
import test from 'node:test';
import { browserLab, browserOptions } from './browser.mjs';
import { transport } from './draft.mjs';
import { reviewLab } from './pr-review.mjs';

test('DV-247 · review a check source, compare the next commit and reopen a saved observation offline', {
  skip: transport.skip || browserOptions.skip
}, async t => {
  const lab = await reviewLab(t);
  const { browser, snapshot } = await browserLab(t, 'AG-247');
  const page = await browser.newPage({ viewport: { width: 1130, height: 900 } });
  page.setDefaultTimeout(7500);
  const external = [];
  await page.route('https://**/*', route => { external.push(route.request().url()); return route.abort(); });
  const button = page.getByRole('button', { name: 'Review and checks' });
  const modal = page.getByRole('dialog', { name: 'Review and checks' });
  const refresh = modal.getByRole('button', { name: 'Refresh from GitHub' });
  const open = async () => {
    await page.goto('about:blank');
    await page.goto(lab.invoke(['view']).url);
    await page.getByRole('button', { name: /Prepare release notes/ }).click();
    await button.click();
    await modal.waitFor();
  };
  const before = lab.calls();
  await open();
  await modal.getByText('Saved observations only').waitFor();
  assert.deepEqual(lab.calls(), before);
  await refresh.click();
  await modal.getByText(/GitHub checks and review passed/).waitFor();
  const result = await modal.innerText();
  for (const token of ['sample/lab#31', 'APP_ci', 'Build', 'Lint', 'github:18', 'APPROVED', 'SUCCESS', lab.old]) {
    assert.ok(result.includes(token), token);
  }
  assert.ok(result.includes('Local candidate · ' + lab.workspace.branch));
  assert.ok(result.includes('Selected base · ' + lab.linked.target_branch));
  assert.ok(result.includes('Observed base · ' + lab.linked.base_oid));
  await snapshot(page, 'pr-review');
  await page.keyboard.press('Escape');
  await button.waitFor();
  const candidate = lab.advance();
  await button.click();
  await modal.getByText(/differs from the local candidate/).waitFor();
  assert.ok((await modal.innerText()).includes(candidate));
  await refresh.click();
  await modal.getByText('GitHub requirements pending').waitFor();
  const history = modal.getByRole('region', { name: 'Previous observations' });
  await history.locator('summary').click();
  assert.ok((await history.innerText()).includes('github:18'));
  assert.ok((await history.innerText()).includes(lab.old));
  await page.keyboard.press('Escape');
  await button.waitFor();
  lab.git('update-ref', 'refs/remotes/origin/' + lab.linked.target_branch, lab.old, lab.linked.base_oid);
  await button.click();
  await modal.getByText(/The local tracking ref has moved/).waitFor();
  assert.equal(await refresh.isEnabled(), false);
  assert.equal(await modal.getByText(/Refresh from GitHub to check/).count(), 0);
  await history.waitFor();
  const calls = lab.calls();
  await lab.restart(['--offline']);
  await page.setViewportSize({ width: 360, height: 780 });
  await open();
  await modal.getByText('Saved observations only').waitFor();
  assert.equal(await refresh.isEnabled(), false);
  assert.ok(await modal.evaluate(el => el.scrollWidth <= el.clientWidth));
  assert.ok((await modal.innerText()).includes(candidate));
  await snapshot(page, 'pr-review-phone');
  assert.deepEqual(lab.calls(), calls);
  assert.deepEqual(external, []);
});
