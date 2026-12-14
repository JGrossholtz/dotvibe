import test from 'node:test';
import assert from 'node:assert/strict';
import { template } from '../dist/packages/core/print/project.js';
import * as checks from '../dist/packages/core/print/checks.js';

const tests = [
  "import test from 'node:test';", "import assert from 'node:assert/strict';",
  "import { validate, layout, print } from '../layout.mjs';",
  "test('unit - whole numbers', () => assert.equal(validate(21), true));",
  "test('integration - printable output', () => assert.equal(layout('A4', 21).innerWidth, 168));",
  "test('system - render the layout', () => assert.match(print(), /svg/));"
].join('\n');

test('DV-288 · exercise a proposed module and its tests only inside the offline sample boundary', async () => {
  const ordinary = template('layout.mjs');
  const scope = [
    "import assert from 'node:assert/strict';",
    "import fs from 'node:fs';",
    "import os from 'node:os';",
    "assert.equal(process.cwd(), '/workspace');",
    "assert.equal(process.env.HOME, undefined);",
    "assert.equal(process.env.CODEX_HOME, undefined);",
    "assert.equal(process.env.OPENAI_API_KEY, undefined);",
    "assert.ok(Object.keys(os.networkInterfaces()).every(n => n === 'lo'));",
    "assert.equal(process.permission.has('child'), false);",
    "assert.equal(process.permission.has('fs.write'), false);",
    "assert.throws(() => fs.readFileSync('/etc/hostname'));",
    "assert.throws(() => fs.readFileSync('.vibe/project.yaml'));"
  ].join('\n');
  const check = (code, suite = tests, phase = 'candidate') => checks.isolatedSuite(code, suite, 'a'.repeat(40), phase);
  const local = await check(scope + '\n' + ordinary);
  assert.equal(local.passed, 3);
  assert.equal(local.outcome, 'PASS');
  assert.equal(local.command, 'node --permission --allow-fs-read=/workspace --max-old-space-size=128 --test-reporter=tap ./suite.mjs');
  const global = await check(ordinary, tests, 'global');
  assert.equal(global.passed, 8);
  assert.equal(global.scope, 'global');
  const fail = await check(ordinary, tests.replace('168', '169'), 'baseline');
  assert.equal(fail.failed, 1);
  assert.equal(fail.outcome, 'FAIL');
  assert.equal(fail.cases[1].level, 'integration');
  for (const result of [fail, local, global]) {
    assert.equal(result.command, local.command);
    assert.equal(result.runtime, process.version);
    assert.equal(result.tree, 'a'.repeat(40));
  }
  for (const bad of [tests.replace("test('system", "test.skip('system"), tests.replace('unit -', 'integration -'),
    tests.replace("numbers', ()", "numbers', { skip: true }, ()"),
    tests + '\nthrow Error();', 'process.exit(0)', "console.log('untrusted')", tests + "\nconsole.log('ok 4 - unit - invented');"]) {
    await assert.rejects(() => check(ordinary, bad), { code: 'labCheck' });
  }
});
