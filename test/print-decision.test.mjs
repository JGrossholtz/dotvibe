import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { browserLab, browserOptions } from './browser.mjs';
import { newTicket, post, printLab, toDesign, waitForStage } from './print-lab.mjs';

const history = 'specs/SPEC-PRINT-001/history';
const record = run => {
  const { actor, at } = run.history.find(e => e.stage === 'spec');
  return { ticket: run.ticket, actor, at };
};
const refs = lab => [
  lab.git(lab.repo, 'show-ref'),
  lab.git(lab.root + '/delivery.git', 'for-each-ref'),
  lab.git(lab.repo, 'worktree', 'list', '--porcelain')
];

async function ready(lab, input) {
  await toDesign(lab, 'standard', input);
  await lab.send('approveDesign');
  return (await waitForStage(lab, 'merge')).run;
}

test('DV-286 · bind local decisions to integrated commits and keep both sides across restart', async t => {
  const lab = await printLab(t);
  const original = await lab.get(history);
  const first = await ready(lab, 'A4, 13 mm');
  assert.deepEqual((await lab.get(history)).entries, original.entries);
  await lab.send('merge');
  const before = refs(lab);
  const merged = await lab.get(history);
  assert.deepEqual(merged.print_decisions, { [first.spec]: record(first) });
  assert.equal(merged.entries[0].oid, first.spec);
  assert.notEqual(first.spec, first.head);
  assert.equal(merged.entries[0].approval, null);
  assert.equal(merged.entries[0].status, 'candidate');
  assert.equal(merged.print_decisions[first.base], undefined);
  const ordinary = await lab.connect(lab.ordinary());
  const restricted = await (await ordinary(history)).json();
  assert.ok(!Object.hasOwn(restricted, 'print_decisions'));
  assert.deepEqual(restricted.entries, merged.entries);
  assert.equal((await ordinary(lab.route)).status, 403);
  assert.deepEqual(refs(lab), before);
  await lab.send('deploy');
  const next = await newTicket(lab, 'Adjust the margins');
  const second = await ready(next, 'A5, 25 mm');
  await next.send('merge');
  const advanced = refs(lab);
  await lab.restart();
  for (const id of ['SPEC-PRINT-001', 'REQ-PAPER-001', 'REQ-MARGIN-001']) {
    const seen = await lab.get('specs/' + id + '/history');
    assert.deepEqual(seen.entries.map(e => e.oid), [second.spec, first.spec, first.base]);
    assert.deepEqual(seen.print_decisions, { [second.spec]: record(second), [first.spec]: record(first) });
  }
  assert.deepEqual(refs(lab), advanced);
});

test('DV-286 · no local decision from a copied trailer, changed record or pending write', async t => {
  const lab = await printLab(t);
  const run = await ready(lab, 'A4, 13 mm');
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  t.after(() => db.close());
  const revision = (await lab.view()).revision;
  db.exec("CREATE TRIGGER pause BEFORE UPDATE OF state ON print_runs BEGIN SELECT RAISE(ABORT, 'pause'); END");
  assert.equal((await lab.request(lab.route, post({ action: 'merge' }, revision))).status, 409);
  assert.equal(lab.git(lab.repo, 'rev-parse', 'main'), run.head);
  assert.deepEqual((await lab.get(history)).print_decisions, {});
  db.exec('DROP TRIGGER pause');
  await lab.restart();
  const stable = refs(lab);
  const file = join(lab.repo, '.vibe/tickets', lab.id, 'run.yaml');
  const expected = readFileSync(file, 'utf8');
  assert.deepEqual((await lab.get(history)).print_decisions, { [run.spec]: record(run) });
  writeFileSync(file, expected + '\n# external edit\n');
  assert.deepEqual((await lab.get(history)).print_decisions, {});
  writeFileSync(file, expected);
  assert.deepEqual(refs(lab), stable);
  const path = '.vibe/docs/specs/print.md';
  const altered = readFileSync(join(lab.repo, path), 'utf8').replace('13 mm', '19 mm');
  writeFileSync(join(lab.repo, path), altered);
  lab.git(lab.repo, 'add', '--', path);
  lab.git(lab.repo, 'commit', '-C', run.spec);
  const changed = refs(lab);
  const rows = await lab.get(history);
  assert.equal(rows.entries[0].revision, rows.entries[1].revision);
  assert.notEqual(rows.entries[0].oid, run.spec);
  assert.deepEqual(rows.print_decisions, { [run.spec]: record(run) });
  assert.deepEqual(refs(lab), changed);
});

test('DV-286 · open the exact print decision and return to the comparison at both widths', browserOptions, async t => {
  const lab = await printLab(t);
  const { browser, snapshot } = await browserLab(t, 'IT-PRINT-286');
  const page = await browser.newPage({ viewport: { width: 881, height: 904 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const open = name => page.getByRole('button', { name, exact: true }).click();
  await page.goto(lab.link());
  await open('Specs');
  await open('History');
  const pair = page.locator('.spec-pair');
  await pair.getByRole('link', { name: 'Open revision 1' }).waitFor();
  assert.equal(await pair.getByRole('button').count(), 0);
  const run = await ready(lab, 'A4, 13 mm');
  assert.equal(await pair.locator('section').count(), 1);
  await lab.send('merge');
  await pair.getByRole('link', { name: 'Open revision 2' }).waitFor();
  await page.locator('.spec-reader').getByText('r2', { exact: true }).waitFor();
  await page.locator('.spec-changes').getByText(/REQ-MARGIN-001/).waitFor();
  const decision = pair.getByRole('button', { name: 'Open ticket ' + lab.id, exact: true });
  assert.equal(await decision.count(), 1, 'open the ticket from the approved revision');
  const after = refs(lab);
  const result = pair.locator('section').last();
  assert.match(await result.innerText(), /candidate/);
  assert.match(await result.innerText(), /Spec approved locally/);
  assert.match(await result.innerText(), /local:owner/);
  assert.doesNotMatch(await result.innerText(), /No approval recorded/);
  assert.equal(await result.locator('time').getAttribute('datetime'), record(run).at);
  for (const width of [881, 360]) {
    await page.setViewportSize({ width, height: width === 881 ? 904 : 740 });
    await decision.scrollIntoViewIfNeeded();
    assert.ok(await decision.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await snapshot(page, 'history-' + width);
    await decision.click();
    await page.locator('.print-ticket').getByRole('button', { name: 'History' }).click();
    await open('Inspect Spec commit');
    assert.match(await page.locator('.print-inspection .candidate-diff').textContent(), new RegExp('commit ' + run.spec));
    await page.keyboard.press('Escape');
    await page.getByRole('dialog', { name: 'Spec commit', exact: true }).waitFor({ state: 'hidden' });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.locator('.print-ticket').waitFor({ state: 'hidden' });
    assert.equal(await result.locator('select').inputValue(), run.spec);
    assert.ok(await decision.evaluate(el => el === document.activeElement));
    assert.deepEqual(refs(lab), after);
  }
  assert.deepEqual(errors, []);
});

test('DV-286 · keep a supplied approval header separate from a verified local decision', browserOptions, async t => {
  const lab = await printLab(t);
  const path = '.vibe/docs/specs/print.md';
  const original = readFileSync(join(lab.repo, path), 'utf8');
  writeFileSync(join(lab.repo, path), original.replace('status: candidate', 'status: candidate\napproval: DV-200'));
  lab.git(lab.repo, 'add', '--', path);
  lab.git(lab.repo, 'commit', '-m', 'Import a document with an approval header');
  const before = refs(lab);
  const { browser } = await browserLab(t, 'IT-PRINT-286');
  const page = await browser.newPage();
  page.setDefaultTimeout(7500);
  await page.goto(lab.link());
  await page.getByRole('button', { name: 'Specs', exact: true }).click();
  await page.getByRole('button', { name: 'History', exact: true }).click();
  const side = page.locator('.spec-pair section').last();
  await side.waitFor();
  assert.equal((await lab.get(history)).entries[0].approval, 'DV-200');
  assert.match(await side.innerText(), /No verified ticket decision/);
  assert.equal(await side.getByRole('button').count(), 0);
  assert.deepEqual(refs(lab), before);
});
