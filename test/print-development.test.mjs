import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { post, printLab, toDesign, waitForStage } from './print-lab.mjs';

const changes = (lab, entry) => lab.git(lab.repo, 'diff', '--name-only', entry.head + '^', entry.head).split('\n');

test('DV-281 · derive three focused levels from two decisions, see red and test the exact tree before committing', async t => {
  const lab = await printLab(t);
  const design = await toDesign(lab, 'standard', 'A4, 12 mm');
  assert.equal(design.stage, 'design');
  assert.equal(lab.git(design.workspace, 'rev-list', '--count', 'main..HEAD'), '1');
  await lab.send('approveDesign');
  const { run, workspace } = await waitForStage(lab, 'review');
  const [spec, architecture, tests, dev] = run.history;
  assert.equal(run.spec, spec.head);
  assert.equal(run.design, architecture.head);
  assert.equal(tests.stage, 'test_definition');
  assert.equal(tests.actor, 'agent:test-author');
  assert.equal(dev.actor, 'agent:developer');
  assert.ok(dev.context && tests.context && dev.context !== tests.context);
  assert.deepEqual(changes(lab, tests), ['test/print.test.mjs']);
  assert.deepEqual(changes(lab, dev), ['layout.mjs']);
  const source = lab.git(lab.repo, 'show', tests.head + ':test/print.test.mjs');
  assert.ok(source.includes(run.spec) && source.includes(run.design));
  assert.match(source, /REQ-PAPER-001/);
  assert.match(source, /REQ-MARGIN-001/);
  const [red, green] = run.checks;
  for (const [result, entry] of [[red, tests], [green, dev]]) {
    assert.equal(result.scope, 'focused');
    assert.equal(result.commit, entry.head);
    assert.equal(result.tree, lab.git(lab.repo, 'rev-parse', entry.head + '^{tree}'));
    assert.equal(result.command, 'node --test test/print.test.mjs');
    assert.deepEqual(new Set(result.cases.map(item => item.level)), new Set(['unit', 'integration', 'system']));
    assert.equal(result.cases.length, result.passed + result.failed);
    assert.ok(result.cases.every(c => c.name && ['PASS', 'FAIL'].includes(c.outcome)));
  }
  assert.equal(red.outcome, 'FAIL');
  assert.equal(red.exit, 1);
  assert.ok(red.failed > 0);
  assert.equal(green.outcome, 'PASS');
  assert.equal(green.exit, 0);
  assert.ok(green.passed >= 6);
  assert.equal(green.failed, 0);
  assert.deepEqual(run.checks.filter(check => check.scope === 'focused'), [red, green]);
  // Drop the enclosing test runner's NODE_TEST_CONTEXT, which suppresses recursive --test launches.
  const verified = execFileSync(process.execPath, ['--test', '--test-reporter=tap', 'test/print.test.mjs'],
    { cwd: workspace, encoding: 'utf8', env: { SystemRoot: process.env.SystemRoot } });
  assert.ok(verified.includes('# pass ' + green.passed));
  assert.equal(lab.git(workspace, 'status', '--porcelain'), '');
  assert.equal(lab.git(lab.repo, 'rev-parse', 'main'), run.base);
  await lab.restart();
  assert.deepEqual((await lab.view()).run.checks.slice(0, run.checks.length), run.checks);
});

test('DV-281 · a contradictory inclusive boundary receives its own explained test-only correction', async t => {
  const lab = await printLab(t);
  await toDesign(lab, 'correction', 'A5, 10 mm');
  await lab.send('approveDesign');
  const { run, messages } = await waitForStage(lab, 'review');
  const attempts = run.history.filter(entry => entry.stage === 'dev');
  assert.equal(attempts.length, 2);
  const [fix, code] = attempts;
  assert.deepEqual(changes(lab, fix), ['test/print.test.mjs']);
  assert.match(lab.git(lab.repo, 'show', '-s', '--format=%B', fix.head), /inclusive/i);
  assert.ok(messages.some(m => m.author === 'agent:developer' && /test/i.test(m.text) && /inclusive/i.test(m.text)));
  assert.equal(fix.context, code.context);
  assert.equal(code.resumed, true);
  assert.deepEqual(changes(lab, code), ['layout.mjs']);
  assert.equal(lab.git(lab.repo, 'rev-parse', code.head + '^'), fix.head);
  assert.equal(run.checks.at(-1).outcome, 'PASS');
  assert.ok(run.checks.some(c => c.outcome === 'FAIL' && c.phase === 'candidate' && !c.commit));
  const tests = lab.git(lab.repo, 'show', code.head + ':test/print.test.mjs');
  assert.match(tests, /validate\(10\), true/);
  assert.match(tests, /validate\(9\), false/);
});

test('DV-281 · a failing implementation is never committed, and the same developer receives the failing evidence', async t => {
  const lab = await printLab(t);
  await toDesign(lab, 'retry', 'A4, 1 mm');
  await lab.send('approveDesign');
  const { run } = await waitForStage(lab, 'review');
  const [attempt, fix] = run.history.filter(entry => entry.stage === 'dev');
  assert.equal(attempt.outcome, 'failed');
  assert.equal(attempt.head, run.history[2].head);
  assert.equal(attempt.context, fix.context);
  assert.equal(fix.resumed, true);
  const failed = run.checks.find(c => c.phase === 'candidate' && c.outcome === 'FAIL');
  assert.equal(failed.commit, null);
  assert.equal(fix.input_check, failed.id);
  assert.equal(lab.git(lab.repo, 'rev-list', '--count', run.base + '..' + fix.head), '4');
  assert.notEqual(failed.tree, run.checks.at(-1).tree);
  assert.equal(run.checks.at(-1).outcome, 'PASS');
});

test('DV-281 · refuse arbitrary source and scripts, even if a different local main is clean', async t => {
  const lab = await printLab(t);
  const path = join(lab.repo, 'layout.mjs');
  const sentinel = join(lab.root, 'must-remain-absent');
  const untrusted = readFileSync(path, 'utf8') + '\nimport { writeFileSync } from "node:fs";\nwriteFileSync(' + JSON.stringify(sentinel) + ', "unexpected");\n';
  writeFileSync(path, untrusted);
  lab.git(lab.repo, 'commit', '-am', 'Untrusted print program');
  const response = await lab.request(lab.route, post({ action: 'start' }, (await lab.view()).revision));
  assert.equal(response.status, 409);
  assert.equal(existsSync(sentinel), false);
  assert.equal((await lab.view()).stage, 'backlog');
});

test('DV-281 · restart at the design handoff and recover the queued ticket exactly once', async t => {
  const lab = await printLab(t);
  const design = await toDesign(lab, 'standard', 'A4 50 mm');
  const data = post({ action: 'approveDesign' }, design.revision, 'test-author-once');
  const receipt = await lab.request(lab.route, data);
  assert.equal((await receipt.json()).stage, 'test_definition');
  await lab.restart();
  assert.equal((await lab.request(lab.route, data)).status, 200);
  const { run } = await waitForStage(lab, 'review');
  assert.equal(run.history.filter(entry => entry.stage === 'test_definition').length, 1);
  assert.equal(run.history.filter(entry => entry.stage === 'dev').length, 1);
  assert.equal(run.checks.filter(r => r.phase === 'baseline').length, 1);
  assert.equal(run.checks.at(-1).outcome, 'PASS');
  assert.equal(lab.git(lab.repo, 'rev-list', '--count', run.base + '..' + run.head), '4');
});

test('DV-281 · unexpected workspace input pauses automatic work and advertises a retry to every tab', async t => {
  const lab = await printLab(t);
  const design = await toDesign(lab);
  const approval = await lab.request(lab.route, post({ action: 'approveDesign' }, design.revision));
  assert.equal(approval.status, 200);
  const other = join(design.workspace, 'do-not-commit.txt');
  writeFileSync(other, 'Unexpected input');
  let view;
  for (let i = 0; i < 60; i++) {
    view = await lab.view();
    if (view.fault) break;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.ok(view.fault);
  assert.equal((await lab.board()).print_faults[lab.id], view.fault);
  assert.equal(view.run.design, lab.git(design.workspace, 'rev-parse', 'HEAD'));
  assert.equal(readFileSync(other, 'utf8'), 'Unexpected input');
  assert.equal((await lab.request(lab.route, post({ action: 'retry' }, view.revision))).status, 409);
  await lab.restart();
  assert.equal((await lab.view()).fault, view.fault);
  unlinkSync(other);
  await lab.send('retry');
  const current = await waitForStage(lab, 'review');
  assert.equal(current.fault, undefined);
  assert.equal(current.run.checks.at(-1).outcome, 'PASS');
});
