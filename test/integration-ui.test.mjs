import assert from 'node:assert/strict';
import test from 'node:test';
import { browserLab, browserOptions } from './browser.mjs';
import { cli, command } from './helpers.mjs';
import { isolated } from './transition.mjs';
import { integrationLab, recommend } from './integration.mjs';

const options = { skip: isolated.skip || browserOptions.skip };

async function open(t, lab) {
  const { browser, snapshot } = await browserLab(t, 'AG-249');
  const page = await browser.newPage({ viewport: { width: 1240, height: 980 } });
  page.setDefaultTimeout(7500);
  await page.goto(lab.invoke(['view']).url);
  await page.getByRole('button', { name: /Check the paper/ }).click();
  await page.getByRole('button', { name: 'Stage actions' }).click();
  const dialog = page.getByRole('dialog', { name: 'Stage actions' });
  await dialog.locator('.stage-row strong').waitFor();
  const button = name => dialog.getByRole('button', { name, exact: true });
  const reason = dialog.getByLabel('Reason', { exact: true });
  const check = dialog.getByRole('checkbox');
  const screenshot = async name => {
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
    await snapshot(page, name);
  };
  return { dialog, button, reason, check, page, screenshot };
}

function transitions(lab) {
  return command(lab.repo, process.execPath, [cli, 'ticket', 'transitions', lab.id, '--home', lab.home]).stdout;
}

test('DV-249 · the text CLI exposes the local target and exact patch digest without an approval command', isolated, async t => {
  const lab = await integrationLab(t);
  lab.commit();
  lab.pass();
  const packet = lab.history().integration;
  const output = transitions(lab);
  for (const item of [lab.target, lab.base, packet.candidate, packet.patch_digest]) assert.ok(output.includes(item), item);
  assert.ok(!output.includes('diff --git'));
  assert.equal(lab.tip(), lab.base);
});

// This test uses a synthetic viewer inside a disposable Git fixture.
test('DV-249 · read the diff, recommend, approve and integrate in distinct steps with no preselected consent', options, async t => {
  const lab = await integrationLab(t);
  const candidate = lab.commit();
  const testResult = lab.pass();
  const { dialog, button, reason, check, page, screenshot } = await open(t, lab);
  const diff = dialog.getByRole('region', { name: 'Candidate diff' });
  assert.equal(await diff.count(), 1);
  assert.equal(await diff.textContent(), lab.history().integration.patch);
  const review = await dialog.innerText();
  for (const expected of [lab.target, candidate, lab.base, 'PASS', 'paper.txt', 'verify.mjs']) {
    assert.ok(review.includes(expected), expected);
  }
  assert.equal(await check.count(), 0);
  assert.ok(await button('Recommend for approval').isDisabled());
  assert.equal(await button('Approve candidate').count(), 0);
  await reason.fill('Checked the paper size and the new test.');
  await screenshot('integration-review');
  await button('Recommend for approval').click();
  await button('Approve candidate').waitFor();
  assert.ok(!await check.isChecked());
  assert.equal(await reason.inputValue(), '');
  assert.equal(lab.tip(), lab.base);
  await reason.fill('The fixture requires this A4 revision.');
  assert.ok(await button('Approve candidate').isDisabled());
  await page.setViewportSize({ width: 360, height: 800 });
  const exact = lab.target + ' · ' + candidate;
  assert.ok((await check.evaluate(input => input.labels[0].innerText)).includes(exact));
  await check.check();
  await button('Approve candidate').scrollIntoViewIfNeeded();
  await screenshot('integration-approval-phone');
  await button('Approve candidate').click();
  await button('Fast-forward branch').waitFor();
  assert.ok(!await check.isChecked());
  assert.equal(await reason.inputValue(), '');
  assert.equal(lab.tip(), lab.base);
  const decision = lab.history().integration.decision;
  assert.ok((await dialog.innerText()).includes(decision.digest));
  const trace = transitions(lab);
  for (const item of [lab.base, candidate, decision.digest, testResult.run_id, decision.patch_digest]) assert.ok(trace.includes(item));
  await reason.fill('Advance the isolated trial branch.');
  assert.ok(await button('Fast-forward branch').isDisabled());
  assert.ok((await check.evaluate(input => input.labels[0].innerText)).includes(exact));
  await check.check();
  await page.setViewportSize({ width: 1220, height: 980 });
  await button('Fast-forward branch').scrollIntoViewIfNeeded();
  await screenshot('integration-ready');
  await button('Fast-forward branch').click();
  await dialog.getByText('Local branch updated', { exact: true }).waitFor();
  assert.equal(lab.tip(), candidate);
  assert.equal(await button('Fast-forward branch').count(), 0);
  assert.equal(await button('Pause visit').count(), 0);
  assert.equal(await dialog.getByText('Done', { exact: true }).count(), 1);
  assert.equal(await check.count(), 0);
  const history = lab.history();
  const final = history.attempts.at(-1).transition.integration;
  assert.ok((await dialog.innerText()).includes(final.decision_digest));
  assert.ok(transitions(lab).includes(final.operation));
  await screenshot('integration-done');
});

test('DV-GH-02 · an edit under an open approval form cannot be confirmed after refresh', options, async t => {
  const lab = await integrationLab(t);
  lab.commit();
  lab.pass();
  await recommend(lab);
  const { dialog, button, reason, check, screenshot } = await open(t, lab);
  assert.equal(await button('Approve candidate').count(), 1);
  await reason.fill('Accept this revision only.');
  await check.check();
  lab.edit('paper.txt', 'Letter');
  await button('Approve candidate').click();
  await dialog.getByRole('alert').getByText(/Refresh the ticket/).waitFor();
  assert.equal(await button('Approve candidate').count(), 0);
  await button('Refresh stage').click();
  await dialog.getByText('Review expired', { exact: true }).waitFor();
  assert.equal(await check.count(), 0);
  assert.equal(await button('Approve candidate').count(), 0);
  assert.equal(lab.tip(), lab.base);
  assert.equal(lab.read().stage, 'validation');
  await screenshot('integration-stale');
  await reason.fill('Restore the reviewed paper size and repeat the check.');
  await button('Return to Fix').click();
  await dialog.getByText('Fix', { exact: true }).first().waitFor();
  assert.equal(lab.read().stage, 'fix');
});

test('DV-249 · show why a checked out target cannot be integrated without touching the worktree', options, async t => {
  const lab = await integrationLab(t, 'main');
  lab.commit();
  lab.pass();
  const { dialog, button } = await open(t, lab);
  assert.equal(await button('Recommend for approval').count(), 0);
  assert.match(await dialog.innerText(), /checked out in a worktree/);
  assert.equal(lab.tip(), lab.base);
});
