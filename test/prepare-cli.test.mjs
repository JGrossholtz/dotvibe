import test from 'node:test';
import assert from 'node:assert/strict';
import { isolated } from './transition.mjs';
import { choosePaper } from './prepare.mjs';
import { command, cli } from './helpers.mjs';

test('the text CLI exposes the prepared path, current check and remaining gates', isolated, async t => {
  const lab = await choosePaper(t);
  lab.prepare();
  const check = lab.cli('run', ['--authorize', lab.cli('run').revision]);
  const view = lab.view();
  const report = command(lab.repo, process.execPath, [cli, 'ticket', 'selection', lab.id, '--home', lab.home]).stdout;
  for (const text of [check.run_id, 'PASS', view.preparation.path, view.preparation.candidate, 'Independent review', 'Human approval']) {
    assert.ok(report.includes(text), text);
  }
  assert.ok(!report.includes('color=blue'));
});
