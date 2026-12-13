import assert from 'node:assert/strict';
import test from 'node:test';
import { correctionLoop } from './correction-loop.mjs';
import { browserLab, browserOptions } from './browser.mjs';
import { isolated } from './transition.mjs';

test('AG-250 · compare applied checks once per tested visit after a duplicate on desktop and phone', {
  skip: isolated.skip || browserOptions.skip
}, async t => {
  const { lab, old, corrected, visits, failed, passed } = await correctionLoop(t);
  await lab.restart();
  lab.propose('failed', failed.run_id);
  const { browser, snapshot } = await browserLab(t, 'AG-250');
  const page = await browser.newPage({ viewport: { width: 1160, height: 900 } });
  page.setDefaultTimeout(7500);
  await page.goto(lab.invoke(['view']).url);
  await page.getByRole('button', { name: /Check the paper/ }).click();
  await page.getByRole('button', { name: 'Stage actions' }).click();
  const panel = page.getByRole('dialog', { name: 'Stage actions' });
  const results = panel.getByRole('region', { name: 'Applied checks' });
  await results.waitFor();
  const checks = results.locator('details');
  assert.equal(await checks.count(), 2);
  assert.match(await checks.first().innerText(), /FAIL.*7/);
  assert.match(await checks.last().innerText(), /PASS.*0/);
  await snapshot(page, 'correction-desktop');
  await page.setViewportSize({ width: 360, height: 800 });
  for (const [index, sha, visit, run] of [[0, old, visits[0], failed], [1, corrected, visits[2], passed]]) {
    const row = checks.nth(index);
    await row.locator('summary').press('Enter');
    await row.getByText(sha, { exact: true }).scrollIntoViewIfNeeded();
    const details = await row.innerText();
    for (const value of [run.run_id, visit, run.command.join(' '), run.worker, run.knowledge_digest, run.files[1].sha256]) {
      assert.ok(details.includes(value), value);
    }
    assert.ok(!details.includes(lab.workspace.path));
    assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
    if (index === 0) await snapshot(page, 'correction-phone');
    await row.locator('summary').press('Enter');
  }
  await panel.getByText('Already applied', { exact: true }).waitFor();
  assert.equal(lab.read().visit_id, visits[3]);
  assert.equal(lab.history().attempts.length, 4);
});
