import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { browserLab } from './browser.mjs';
import { feature } from './conversation.mjs';
import { workerFixture } from './daemon.mjs';

export async function graphLab(t, width = 1440, testCase = 'AG-217', downloadsPath) {
  const lab = workerFixture(t);
  const { id } = feature(lab);
  lab.invoke(['ticket', 'open', id]);
  const active = () => ['workflow.yaml', 'agents/index.yaml', 'tickets/' + id + '/ticket.md']
    .map(name => readFileSync(join(lab.knowledge, name), 'utf8'));
  const original = active(), refs = lab.git('show-ref');
  const daemon = await lab.start(['--offline']);
  const { browser, snapshot } = await browserLab(t, testCase, downloadsPath);
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.setDefaultTimeout(7500);
  const errors = [], writes = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', req => {
    const url = new URL(req.url());
    if (url.hostname !== '127.0.0.1') errors.push(url.hostname);
    if (req.method() === 'POST' && url.pathname !== '/v1/session') writes.push(url.pathname);
  });
  const button = name => page.getByRole('button', { name, exact: true, disabled: false });
  const field = name => page.getByLabel(name, { exact: true });
  const enter = name => button(name).press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Workflow editor', exact: true });
  const inspect = async name => {
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await snapshot(page, name);
  };
  const editor = async () => {
    await enter('Settings');
    await enter('Workflow editor');
    await dialog.waitFor();
  };
  const read = () => lab.invoke(['workflow', 'draft']);
  async function save() {
    await dialog.getByRole('button', { name: 'Save draft', exact: true, disabled: false }).press('Enter');
    await dialog.getByRole('status').filter({ hasText: 'Draft saved' }).waitFor();
    return read().graph;
  }
  const done = () => {
    assert.deepEqual(errors, []);
    assert.deepEqual(active(), original);
    assert.deepEqual(lab.git('show-ref'), refs);
    assert.deepEqual(lab.invoke(['ticket', 'runs', id]), []);
    assert.ok(writes.every(path => path === '/v1/workflow/drafts' || path === '/v1/workflow/validate'), writes.join(', '));
  };
  await page.goto(lab.invoke(['view']).url);
  await editor();
  return { ...lab, daemon, page, button, field, dialog, enter, inspect, read, save, editor, writes, done };
}
