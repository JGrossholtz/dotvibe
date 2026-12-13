import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { browserLab, browserOptions } from './browser.mjs';
import { isolated } from './transition.mjs';
import { selectionLab, both, file, paper } from './selection.mjs';
import { choosePaper } from './prepare.mjs';

async function open(t, lab, width = 1260) {
  const { browser, snapshot } = await browserLab(t, 'AG-204');
  const page = await browser.newPage({ viewport: { width, height: width < 500 ? 844 : 940 } });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(lab.invoke(['view']).url);
  await page.getByRole('button', { name: /Try print layouts/ }).click();
  await page.getByRole('button', { name: 'Prepare integration' }).click();
  const dialog = page.getByRole('dialog', { name: 'Prepare integration' });
  await dialog.getByText(lab.head, { exact: true }).first().waitFor();
  const button = name => dialog.getByRole('button', { name, exact: true });
  const capture = async name => {
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
    await snapshot(page, name);
  };
  return { page, dialog, button, capture };
}

test('select a hunk by keyboard, review the exact candidate, then explicitly start the normal workflow', {
  skip: browserOptions.skip || isolated.skip
}, async t => {
  const lab = await selectionLab(t);
  const { page, dialog, button, capture } = await open(t, lab);
  const checks = dialog.getByRole('checkbox');
  assert.equal(await checks.count(), 2);
  assert.ok(await button('Save selection').isDisabled());
  await checks.first().focus();
  await page.keyboard.press('Space');
  await capture('selection-desktop');
  await button('Save selection').click();
  const selected = dialog.getByRole('region', { name: 'Selected changes' });
  await selected.waitFor();
  assert.equal(await selected.textContent(), lab.view().selection.patch);
  assert.doesNotMatch(await selected.textContent(), /blue/);
  await button('Prepare candidate').click();
  const diff = dialog.getByRole('region', { name: 'Candidate diff' });
  await diff.waitFor();
  const candidate = lab.view().preparation;
  assert.equal(await diff.textContent(), candidate.patch);
  for (const [label, value] of [['Candidate branch', candidate.branch], ['Candidate commit', candidate.candidate]]) {
    const row = dialog.locator('dl div').filter({ has: dialog.page().getByText(label, { exact: true }) });
    assert.equal(await row.count(), 1);
    assert.equal(await row.locator('dd').textContent(), value);
  }
  assert.ok((await dialog.innerText()).includes(candidate.path));
  assert.equal(await button('Fast-forward branch').count(), 0);
  await dialog.getByText('dotvibe ticket run ' + lab.id, { exact: true }).waitFor();
  lab.cli('run', ['--authorize', lab.cli('run').revision]);
  await button('Refresh').click();
  await dialog.getByText(/PASS · project.checks/).waitFor();
  const resume = button('Resume normal workflow');
  assert.ok(await resume.isDisabled());
  const flow = dialog.getByRole('combobox', { name: 'Next workflow' });
  assert.equal(await flow.inputValue(), '');
  await flow.selectOption('standard-sdd@4');
  assert.ok(await resume.isDisabled());
  const confirm = dialog.getByRole('checkbox');
  assert.ok(!await confirm.isChecked());
  await confirm.check();
  await capture('selection-reviewed');
  await resume.click();
  await dialog.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Stage actions' }).waitFor();
  assert.equal(lab.cli('show').stage, 'spec');
  assert.equal(lab.git('rev-parse', 'trial'), lab.trial.base);
});

test('a narrow screen exposes conflict files and the staged resolution before accepting it', browserOptions, async t => {
  const lab = await choosePaper(t);
  lab.move();
  lab.prepare();
  const { path } = lab.view().preparation;
  const { dialog, button, capture } = await open(t, lab, 360);
  await dialog.getByText('Resolve conflicts', { exact: true }).waitFor();
  assert.ok((await dialog.innerText()).includes(file));
  assert.ok((await dialog.innerText()).includes(path));
  assert.equal(await button('Accept staged resolution').count(), 0);
  await capture('selection-conflict-phone');
  writeFileSync(join(path, file), paper);
  lab.git('-C', path, 'add', file);
  await button('Refresh').click();
  const diff = dialog.getByRole('region', { name: 'Staged resolution' });
  await diff.waitFor();
  assert.match(await diff.textContent(), /\+paper=A4/);
  await button('Accept staged resolution').click();
  await dialog.getByRole('region', { name: 'Candidate diff' }).waitFor();
  assert.equal(lab.view().preparation.state, 'prepared');
  await button('Return to trial').click();
  await button('Commits').click();
  await dialog.getByRole('checkbox', { name: /Change color/ }).check();
  await capture('selection-commits-phone');
  lab.commit(both + 'later\n', 'Change the trial during review');
  await button('Save selection').click();
  await dialog.getByRole('alert').getByText(/trial or the ticket changed/).waitFor();
  assert.equal(lab.cli('show').stage, 'trial');
  assert.ok(await button('Save selection').isDisabled());
  await button('Refresh').click();
  await dialog.getByText('Change the trial during review', { exact: true }).waitFor();
});
