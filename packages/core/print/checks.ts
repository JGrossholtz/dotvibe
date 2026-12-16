import { workerPaths } from '../paths.js';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { digest } from '../board.js';
import { Problem } from '../errors.js';
import { checkCommand, requireIsolation, runIsolated } from '../isolation.js';
import { sensitive } from '../codex.js';
import { dimensions, type Settings } from './documents.js';
import { checkFiles, template } from './project.js';
import { fileAt } from './revisions.js';

export const testFile = 'test/print.test.mjs';
export const layoutFile = 'layout.mjs';

export type TestResult = {
  id: string; phase: 'baseline' | 'candidate' | 'global'; scope: 'focused' | 'global'; at: string; duration_ms: number;
  tree: string; commit: string | null; command: string; runtime: string; exit: number;
  outcome: 'PASS' | 'FAIL'; passed: number; failed: number; report_sha256: string;
  cases: Array<{ name: string; level: 'unit' | 'integration' | 'system'; outcome: 'PASS' | 'FAIL' }>;
};

export function layoutSource(settings: Settings, options: {
  geometry?: boolean; duplicate?: boolean; regression?: boolean; simplified?: boolean;
} = {}) {
  let code = template(layoutFile).replace("size: 'Letter', margin: 20",
    "size: '" + settings.size + "', margin: " + settings.margin);
  if (options.geometry) code = code.replace('height - 2 * margin', 'height - margin');
  if (options.duplicate) code = code.replace('>= defaults.margin', '>= ' + settings.margin);
  if (options.regression) code = code.replace('sizes[size]', 'sizes[defaults.size]');
  if (options.simplified) code = code.replaceAll('2 * margin', 'inset')
    .replace('  return { size,', '  const inset = 2 * margin;\n  return { size,');
  return code;
}

// The system oracle is derived from the approved drawing contract, separately from the implementation.
export function expectedPage({ size, margin }: Settings) {
  const [width, height] = dimensions[size];
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + 'mm" height="' + height + 'mm" viewBox="0 0 ' +
    width + ' ' + height + '"><rect x="' + margin + '" y="' + margin + '" width="' + (width - margin - margin) +
    '" height="' + (height - margin - margin) +
    '" fill="#e1f3eb" stroke="#238568" stroke-width="0.5" stroke-dasharray="3 2"/></svg>';
}

export function testSource(spec: string, design: string, settings: Settings, issue?: 'contradiction' | 'coverage') {
  const { size, margin } = settings;
  const [width, height] = dimensions[size];
  const innerWidth = width - margin - margin, innerHeight = height - margin - margin;
  const expected = expectedPage(settings);
  const source = [
    '// SPEC-PRINT-001 · REQ-PAPER-001 · REQ-MARGIN-001', '// Spec ' + spec, '// Design ' + design,
    "import assert from 'node:assert/strict';", "import test from 'node:test';",
    "import { validate, layout, print } from '../layout.mjs';", '',
    "test('unit - accept the inclusive minimum', () => {",
    '  assert.equal(validate(' + margin + '), ' + (issue !== 'contradiction') + ');', '});', '',
    "test('unit - reject the value below the minimum', () => {",
    '  assert.equal(validate(' + (margin - 1) + '), false);', '});', '',
    "test('unit - require whole millimeters', () => {",
    '  assert.equal(validate(' + (margin + 0.5) + '), false);', '});', '',
    "test('integration - honor the page defaults', () => {",
    "  assert.equal(layout().size, '" + size + "');", '  assert.equal(layout().margin, ' + margin + ');', '});', '',
    "test('integration - apply the margin on all four sides', () => {",
    '  assert.equal(layout().innerWidth, ' + innerWidth + ');',
    '  assert.equal(layout().innerHeight, ' + innerHeight + ');', '});', '',
    "test('system - render the approved page', () => {",
    "  assert.equal(print(), '" + expected + "');", '});', '',
    "test('system - stop a print job below the minimum', () => {",
    "  assert.throws(() => print('" + size + "', " + (margin - 1) + '), RangeError);', '});', ''
  ].join('\n');
  return issue === 'coverage' ? source.slice(0, source.indexOf("test('system - stop a print job below")) : source;
}

function result(raw: string, exit: number, tree: string, phase: TestResult['phase'], started: number, expected: number): TestResult {
  const cases: TestResult['cases'] = [];
  for (const match of raw.matchAll(/^(not ok|ok) \d+ - (unit|integration|system) - (.+)$/gm)) {
    const [, status, level, name] = match;
    cases.push({ level: level as TestResult['cases'][number]['level'], name: name!.trim(), outcome: status === 'ok' ? 'PASS' : 'FAIL' });
  }
  const passed = cases.filter(c => c.outcome === 'PASS').length;
  const failed = cases.length - passed;
  if (cases.length !== expected || new Set(cases.map(item => item.name)).size !== expected || Number(/^# tests (\d+)/m.exec(raw)?.[1]) !== cases.length ||
      Number(/^# pass (\d+)/m.exec(raw)?.[1]) !== passed || Number(/^# fail (\d+)/m.exec(raw)?.[1]) !== failed ||
      exit !== (failed ? 1 : 0)) throw new Problem('labCheck');
  return {
    id: 'check-' + randomUUID(), at: new Date().toISOString(), scope: phase === 'global' ? 'global' : 'focused', phase, cases, passed, failed,
    command: phase === 'global' ? 'node --test' : 'node --test ' + testFile, runtime: process.version, tree, commit: null,
    duration_ms: Math.round(performance.now() - started), report_sha256: digest(raw), exit, outcome: failed ? 'FAIL' : 'PASS'
  };
}

// Never run scripts from the checkout. Compare the tree to the bounded local adapter's complete outputs first.
export async function execute(home: string, repo: string, tree: string, source: string, tests: string, phase: TestResult['phase']) {
  if (fileAt(repo, tree, layoutFile) !== source || fileAt(repo, tree, testFile) !== tests) throw new Problem('labChanged');
  const global = phase === 'global';
  if (global) checkFiles(repo, tree);
  const expected = global ? 12 : tests.includes("test('system - stop a print job below") ? 7 : 6;
  const root = mkdtempSync(join(workerPaths(home).runtime, 'print-check-'));
  const started = performance.now();
  try {
    mkdirSync(join(root, 'test'));
    writeFileSync(join(root, layoutFile), source, { flag: 'wx' });
    writeFileSync(join(root, testFile), tests, { flag: 'wx' });
    if (global) writeFileSync(join(root, 'test/compatibility.test.mjs'), template('compatibility.test.mjs'), { flag: 'wx' });
    const output = await new Promise<{ raw: string; exit: number }>((resolve, reject) => {
      execFile(process.execPath, ['--test', '--test-reporter=tap', ...(global ? [] : [testFile])], {
        cwd: root, env: { SystemRoot: process.env.SystemRoot, NODE_DISABLE_COLORS: '1' },
        timeout: 10000, maxBuffer: 128 * 1024, windowsHide: true, encoding: 'utf8'
      }, (error, stdout) => {
        if (error && (error.code !== 1 || error.killed || error.signal)) return reject(new Problem('labCheck'));
        resolve({ raw: stdout, exit: error ? 1 : 0 });
      });
    });
    return result(output.raw, output.exit, tree, phase, started, expected);
  } finally { rmSync(root, { force: true, recursive: true }); }
}

// Generated JavaScript is never loaded by the worker or executed by the offline template runner.
export async function isolatedSuite(source: string, tests: string, tree: string, phase: TestResult['phase']) {
  const started = performance.now();
  const names = [...tests.matchAll(/^\s*test\(\s*(['"])(unit|integration|system) - ([^\r\n]{1,140}?)\1\s*,/gm)]
    .map(m => m[2] + ' - ' + m[3]);
  if (names.length > 20 || new Set(names).size !== names.length ||
      !['unit', 'integration', 'system'].every(level => names.some(name => name.startsWith(level + ' - '))) ||
      names.some(sensitive)) throw new Problem('labCheck');
  const global = phase === 'global';
  const include = global ? [testFile, 'test/compatibility.test.mjs'] : [testFile];
  const file = (path: string, body: string) => ({ path, bytes: Buffer.from(body) });
  requireIsolation();
  const { code, stdout } = await runIsolated([
    file('suite.mjs', include.map(path => "import './" + path + "';").join('\n')),
    file(layoutFile, source), file(testFile, tests),
    ...(global ? [file(include[1]!, template('compatibility.test.mjs'))] : [])
  ], 'tap');
  if (code !== 0 && code !== 1) throw new Problem('labCheck');
  const report = result(stdout, code, tree, phase, started, names.length + (global ? 5 : 0));
  const observed = report.cases.map(c => c.level + ' - ' + c.name);
  if (names.some(name => !observed.includes(name)) ||
      /^# (skipped|todo|cancelled) [1-9]/m.test(stdout) || !/^TAP version 13$/m.test(stdout)) throw new Problem('labCheck');
  report.command = checkCommand('suite.mjs', 'tap').join(' ');
  return report;
}
