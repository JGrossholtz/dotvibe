import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { browserLab, browserOptions } from './browser.mjs';
import { transitionLab } from './transition.mjs';

for (const stage of ['fix', 'validation']) {
  test('MT-GRAPH-003 · confirm a real ' + stage + ' abandonment separately from the simulator', browserOptions, async t => {
    const lab = await transitionLab(t, stage);
    const { browser, snapshot } = await browserLab(t, 'AG-218');
    const page = await browser.newPage({ viewport: { width: stage === 'fix' ? 360 : 1280, height: 900 } });
    page.setDefaultTimeout(7500);
    const calls = [];
    page.on('request', request => {
      if (request.method() === 'POST' && request.url().endsWith('transition-requests')) calls.push(request.postDataJSON());
    });
    const button = name => page.getByRole('button', { name, exact: true });
    const open = async () => {
      await page.getByRole('button', { name: /Check the paper/ }).press('Enter');
      await button('Stage actions').press('Enter');
    };
    await page.goto(lab.invoke(['view']).url);
    await open();
    const modal = page.getByRole('dialog', { name: 'Stage actions', exact: true });
    const held = await lab.request();
    await modal.getByRole('button', { name: 'Abandon ticket', exact: true }).press('Enter');
    assert.ok(await button('Confirm abandonment').isDisabled());
    await button('Keep ticket').press('Enter');
    assert.deepEqual(await lab.request(), held);
    await modal.getByRole('button', { name: 'Abandon ticket', exact: true }).press('Enter');
    const reason = 'The new print service cannot use this format.';
    await modal.getByLabel('Reason for abandonment').fill(reason);
    await modal.getByText('Keep the discussion, branch and working files. This ticket will not count as delivered.').waitFor();
    assert.equal(await button('Queue check').count(), 0);
    assert.deepEqual(calls, []);
    await snapshot(page, 'abandon-' + stage);
    await button('Confirm abandonment').press('Enter');
    await modal.getByText('The discussion and worktree were preserved.').waitFor();
    assert.deepEqual(calls, [{ result: 'abandon', reason }]);
    assert.equal(lab.read().status, 'abandoned');
    assert.equal(readFileSync(lab.input, 'utf8'), 'A4');
    await page.reload();
    await open();
    const row = modal.locator('details').last();
    await row.locator('summary').press('Enter');
    await row.getByText(reason, { exact: true }).waitFor();
    assert.match(await row.innerText(), /local:owner/);
    assert.equal(await button('Abandon ticket').count(), 0);
    await snapshot(page, 'abandoned-' + stage);
    await page.keyboard.press('Escape');
    await modal.waitFor({ state: 'hidden' });
    for (const action of ['Open worktree', 'Take over', 'Switch to prototyping', 'Migrate workflow', 'Reopen trial']) {
      assert.equal(await button(action).count(), 0, action);
    }
    assert.equal(lab.history().attempts.length, 1);
  });
}
