import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { browserOptions } from './browser.mjs';
import { graphLab } from './graph-ui.mjs';

test('MT-GRAPH-005 · export and reopen a draft on a narrow screen, including unsaved work', browserOptions, async t => {
  const output = mkdtempSync(join(homedir(), 'dotvibe-test-graph-'));
  t.after(() => rmSync(output, { recursive: true, force: true }));
  const { page, enter, field, dialog, inspect, read, save, done } = await graphLab(t, 360, 'AG-218', output);
  const original = read();
  await field('Inspect stage').selectOption('fix');
  await field('X position').fill('872');
  await enter('Apply changes');
  await enter('Edit exit test · failed → fix');
  await field('Destination').selectOption('dev');
  await enter('Update exit');
  async function exportFile() {
    const event = page.waitForEvent('download');
    await enter('Export JSON');
    const file = await event;
    assert.equal(file.suggestedFilename(), 'standard-sdd-draft.json');
    return readFileSync(await file.path(), 'utf8');
  }
  const bytes = await exportFile();
  const expected = structuredClone(original.graph);
  expected.layout.fix[0] = 872;
  expected.stages.find(s => s.id === 'test').transitions.failed = 'dev';
  assert.deepEqual(JSON.parse(bytes), expected);
  await enter('Undo');
  await enter('Undo');
  const load = async text => {
    const picker = page.waitForEvent('filechooser');
    await enter('Open JSON');
    await (await picker).setFiles({ name: 'draft.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  };
  const invalid = Buffer.from(bytes.replace('"id":"test"', '"id":"test","name":"@X@"'));
  invalid[invalid.indexOf('@X@')] = 255;
  for (const bad of [invalid, Buffer.alloc(128 * 1024 + 1, 32), bytes.replace('{', '{"version":4,'), bytes.replace('"review"', '"missing_target"'),
    JSON.stringify({ ...expected, layout: {} }), JSON.stringify({ ...expected, id: 'foreign' }), '{']) {
    await load(bad);
    const notice = await dialog.getByRole('alert').innerText();
    assert.match(notice, /JSON/);
    assert.doesNotMatch(notice, /YAML/);
    assert.deepEqual(JSON.parse(await exportFile()), original.graph);
  }
  await load(bytes);
  await dialog.getByText('Draft opened for editing.', { exact: true }).waitFor();
  assert.deepEqual(JSON.parse(await exportFile()), expected);
  assert.deepEqual(read(), original);
  await enter('Simulate');
  for (const outcome of ['start', 'approved', 'completed', 'completed', 'failed']) await enter('Choose ' + outcome);
  assert.equal(await dialog.locator('[data-node][aria-pressed=true]').getAttribute('data-node'), 'dev');
  await inspect('simulation-phone');
  await enter('Back to editor');
  const saved = await save();
  assert.deepEqual(saved, { ...expected, version: 5 });
  await enter('Add stage');
  await field('Stage name').fill('Unfinished');
  await enter('Create stage');
  const incomplete = await exportFile();
  await enter('Undo');
  await load(incomplete);
  await dialog.getByText('Draft opened for editing.', { exact: true }).waitFor();
  await enter('Check draft');
  await dialog.getByText('Unreachable from the start', { exact: true }).waitFor();
  await inspect('diagnostics-phone');
  assert.deepEqual(read().graph, saved);
  done();
});
