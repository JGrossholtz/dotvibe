// Manual AG-288 exercise. Excluded from the native test suite. Requires an explicit, fresh quota grant.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as pause } from 'node:timers/promises';
import { parse, stringify } from 'yaml';
import { codexProgram } from '../dist/packages/core/codex-process.js';
import { inspectCodex, sensitive } from '../dist/packages/core/codex.js';
import { isolatedSuite } from '../dist/packages/core/print/checks.js';
import { browserLab } from './browser.mjs';
import { command } from './helpers.mjs';
import { printLab } from './print-lab.mjs';

const request = 'Add optional landscape mode to layout(size, margin, landscape) and print(size, margin, landscape). ' +
  'Only boolean true swaps width and height before calculating the inner rectangle and rendering the SVG. ' +
  'Apply it to every supported size. Preserve output exactly when omitted or given any other value. ' +
  'Keep all defaults, page sizes, margin rules and error behavior. Please propose the requirements now.';
const oracle = [
  "import test from 'node:test';", "import assert from 'node:assert/strict';",
  "import { layout, print } from '../layout.mjs';",
  "test('unit - preserve validation', () => assert.throws(() => layout('A5', 19, true), RangeError));",
  "test('integration - swap geometry', () => {",
  "  const { width, height, innerWidth, innerHeight } = layout('A5', 20, true);",
  '  assert.deepEqual([width, height, innerWidth, innerHeight], [210, 148, 170, 108]);',
  "  assert.equal(layout('A4', 20, true).width, 297);",
  '  assert.equal(layout(undefined, undefined, true).width, 279);',
  '});',
  "test('system - preserve prior output and render landscape', () => {",
  "  for (const arg of [false, 'true', 1, null]) assert.equal(print('A5', 20, arg), print('A5', 20));",
  "  const actual = print('A5', 20, true);",
  '  for (const field of [\'width="210mm"\', \'height="148mm"\', \'viewBox="0 0 210 148"\', \'width="170"\', \'height="108"\']) assert.ok(actual.includes(field));',
  '});'
].join('\n');

const hash = value => createHash('sha256').update(value).digest('hex');
const log = record => console.log(JSON.stringify({ at: new Date().toISOString(), ...record }));
const [optIn, limit, executable] = process.argv.slice(2);
const ceiling = Number(limit);
const cleanup = [];
const t = { after(fn) { cleanup.unshift(fn); } };
let step = 'startup';
let used = 0;
async function exercise() {
  const repository = (...args) => command('.', 'git', args).stdout.trim();
  assert.equal(repository('status', '--porcelain'), '');
  const revision = repository('rev-parse', 'HEAD');
  const lab = await printLab(t, { agents: 'codex' });
  const git = (...args) => lab.git(lab.repo, ...args);
  const base = git('rev-parse', 'main');
  assert.equal(git('remote'), '');
  const { browser } = await browserLab(t, 'AG-288');
  const page = await browser.newPage({ viewport: { width: 881, height: 904 } });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', () => errors.push('browser'));
  const button = name => page.getByRole('button', { name, exact: true });
  const open = name => button(name).click();
  const file = join(lab.home, 'worker.yaml');
  const models = ['gpt-6.3-astra', 'gpt-6.2-sol'];
  const codex = { enabled: true, executable, models, allow_network: true, use_cli_login: true };
  writeFileSync(file, stringify({ ...parse(readFileSync(file, 'utf8')), runners: { codex } }));
  step = 'catalog';
  const program = codexProgram({ repo: lab.repo, knowledge: join(lab.repo, '.vibe') }, lab.home, undefined, false);
  const { allowed, version, missing } = await inspectCodex(program);
  assert.deepEqual(missing, []);
  assert.ok(!version.includes('fixture'));
  log({ revision, base, allowed, version, ceiling, request_sha256: hash(request), runtime: process.version, browser: browser.version() });
  let prior = '';
  async function until(condition) {
    const end = Date.now() + 135000 * ceiling;
    while (Date.now() < end) {
      const view = await lab.view();
      const { stage, run } = view;
      const attempt = run?.live.attempts.at(-1);
      const event = [stage, view.activity, attempt?.status, run?.sequence].join('/');
      if (event !== prior) {
        prior = event;
        used = run?.live.attempts.length ?? 0;
        log({ stage, used, role: attempt?.role, model: attempt?.model, status: attempt?.status, verified: attempt?.verified,
          reason: attempt?.reason, activity: view.activity, messages: view.messages.length, remaining: run?.turns.remaining });
      }
      assert.ok(!view.fault && !run?.blocked && used <= ceiling);
      if (condition(view)) return view;
      if (run?.question && !run.live.pending && stage === step && (stage === 'design' || used > 1)) {
        step = 'extra-clarification';
        assert.fail();
      }
      if (run?.live.pending && !run.turns.remaining && attempt?.status !== 'running' && stage !== 'global_test') {
        step = 'ceiling';
        assert.fail();
      }
      await pause(450);
    }
    assert.fail();
  }
  step = 'start';
  await page.goto(lab.link());
  await page.locator('.card').first().click();
  await open('Start specification');
  await open('Review agent access');
  const grant = page.getByRole('dialog', { name: 'Codex access', exact: true });
  for (const model of models) assert.ok((await grant.innerText()).includes(model));
  assert.equal((await lab.view()).run.live.attempts.length, 0);
  await grant.getByLabel('Maximum turns').fill(limit);
  step = 'question';
  await open('Start discussion');
  await button('Stop agent').waitFor();
  const first = await until(v => v.run?.question || v.changes.length);
  assert.ok(first.run.question);
  const input = page.getByLabel('Message to analyst', { exact: true });
  await page.getByRole('log').getByText(first.run.question, { exact: true }).waitFor();
  step = 'clarification';
  await input.fill(request);
  await input.press('Enter');
  const approvals = [];
  for (const stage of ['spec', 'design']) {
    step = stage;
    const draft = await until(v => v.stage === stage && !!v.changes.length);
    const [{ path, after }] = draft.changes;
    assert.match(after, /landscape/i);
    assert.ok(!sensitive(after));
    await open('Review diff');
    assert.match(await page.locator('.candidate-diff').innerText(), /landscape/i);
    await open('Approve & commit ' + (stage === 'spec' ? 'Spec' : 'Design'));
    const next = await until(v => v.stage !== stage);
    const commit = next.run[stage];
    assert.equal(command(lab.repo, 'git', ['show', commit + ':' + path]).stdout, after);
    assert.equal(git('rev-parse', commit + '^'), draft.run.head);
    assert.equal(next.run.history.find(e => e.head === commit && e.stage === stage).reviewed, draft.revision);
    approvals.push({ stage, path, commit, file_sha256: hash(after), matched: true, synthetic: true });
    log(approvals.at(-1));
  }
  step = 'automatic';
  const result = await until(v => v.stage === 'merge');
  const { run } = result;
  const attempts = run.live.attempts;
  assert.ok(attempts.every(a => a.verified && a.status === 'completed'));
  assert.ok(attempts[1].resumed && attempts[0].context === attempts[1].context);
  assert.equal(run.turns.remaining + attempts.length, ceiling);
  assert.equal(new Set(attempts.map(a => a.role)).size, 5);
  for (const a of attempts) {
    assert.ok(!attempts.some(other => other.role !== a.role && other.context === a.context));
    if (a.role === 'reviewer') assert.ok(!a.resumed && attempts.filter(b => b.context === a.context).length === 1);
  }
  step = 'evidence';
  const tree = git('rev-parse', run.head + '^{tree}');
  assert.equal(run.checks[0].outcome, 'FAIL');
  assert.equal(run.checks.at(-1).scope, 'global');
  for (const check of run.checks.slice(-2)) {
    assert.equal(check.commit, run.head);
    assert.equal(check.tree, tree);
    assert.equal(check.outcome, 'PASS');
  }
  assert.equal(run.checks.at(-1).passed, run.checks.at(-2).passed + 5);
  const independent = await isolatedSuite(git('show', run.head + ':layout.mjs'), oracle, tree, 'candidate');
  assert.equal(independent.passed, 3);
  assert.equal(git('rev-parse', 'main'), base);
  assert.equal(lab.git(join(lab.root, 'delivery.git'), 'for-each-ref', 'refs/heads/main'), '');
  const shared = JSON.stringify(result) + readFileSync(join(lab.repo, '.vibe/tickets', lab.id, 'run.yaml'), 'utf8');
  assert.ok(!sensitive(shared) && !shared.includes('auth.json'));
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'), { readOnly: true });
  try {
    const sessions = db.prepare('SELECT handle FROM print_sessions').all();
    assert.ok(sessions.length >= 4 && sessions.every(s => !shared.includes(s.handle)));
  } finally { db.close(); }
  step = 'popup';
  const [outside] = await Promise.all([page.waitForEvent('popup'), open('View code diff')]);
  await outside.locator('pre').getByText(/layout.mjs/).first().waitFor();
  assert.equal(await outside.evaluate(() => window.opener), null);
  assert.match(await outside.locator('pre').innerText(), /landscape/i);
  assert.equal((await lab.view()).stage, 'merge');
  assert.equal(errors.length, 0);
  assert.equal(repository('rev-parse', 'HEAD'), revision);
  const contexts = [...new Set(attempts.map(a => a.context))];
  log({ result: 'PASS', revision, used, base, head: run.head, tree, approvals,
    attempts: attempts.map(({ stage, role, model, verified, status, resumed, context, started, finished }) =>
      ({ stage, role, model, verified, status, resumed, context: contexts.indexOf(context) + 1, started, finished })),
    checks: run.checks.map(({ phase, passed, failed, tree, commit, report_sha256 }) =>
      ({ phase, passed, failed, tree, commit, report_sha256 })),
    commits: git('rev-list', '--reverse', base + '..' + run.head).split('\n').map(sha =>
      ({ sha, files: git('diff', '--name-only', sha + '^', sha).split('\n') })),
    route: run.history.map(e => [e.stage, e.outcome, e.next]), messages: result.messages.map(m => [m.sequence, m.author]),
    independent: independent.passed, refs: { main: base, delivery: null }, popup: true, privateHandlesAbsent: true });
}

if (!process.env.NODE_TEST_CONTEXT) {
  if (optIn !== '--authorize-synthetic-codex' || !Number.isInteger(ceiling) || ceiling < 6 || ceiling > 12 ||
      !executable || !isAbsolute(executable) || process.argv.length !== 5) {
    console.error('Requires explicit authorization, a 6–12 turn ceiling and an absolute Codex CLI path.');
    process.exitCode = 2;
  } else {
    try { await exercise(); }
    catch (error) {
      log({ result: 'INCOMPLETE', step, used, code: error.code ?? error.name,
        line: error.stack?.match(/live-print\.mjs:(\d+)/)?.[1] });
      process.exitCode = 1;
    } finally { for (const fn of cleanup) await fn(); }
  }
}
