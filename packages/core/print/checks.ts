import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { digest } from '../board.js';
import { Problem } from '../errors.js';
import { dimensions, type Settings } from './documents.js';
import { template } from './project.js';
import { fileAt } from './revisions.js';

export const testFile = 'test/print.test.mjs';
export const layoutFile = 'layout.mjs';

export type TestResult = {
  id: string; phase: 'baseline' | 'candidate'; scope: 'focused'; at: string; duration_ms: number;
  tree: string; commit: string | null; command: string; runtime: string; exit: number;
  outcome: 'PASS' | 'FAIL'; passed: number; failed: number; report_sha256: string;
  cases: Array<{ name: string; level: 'unit' | 'integration' | 'system'; outcome: 'PASS' | 'FAIL' }>;
};

export function layoutSource(settings: Settings, faulty = false) {
  const code = template(layoutFile).replace("size: 'Letter', margin: 20",
    "size: '" + settings.size + "', margin: " + settings.margin);
  return faulty ? code.replace('height - 2 * margin', 'height - margin') : code;
}

// The system oracle is derived from the approved drawing contract, separately from the implementation.
export function testSource(spec: string, design: string, settings: Settings, inconsistent: boolean) {
  const { size, margin } = settings;
  const [width, height] = dimensions[size];
  const innerWidth = width - margin - margin, innerHeight = height - margin - margin;
  const expected = '<svg viewBox="0 0 ' + width + ' ' + height + '"><rect x="' + margin + '" y="' + margin +
    '" width="' + innerWidth + '" height="' + innerHeight + '"/></svg>';
  return [
    '// SPEC-PRINT-001 · REQ-PAPER-001 · REQ-MARGIN-001', '// Spec ' + spec, '// Design ' + design,
    "import assert from 'node:assert/strict';", "import test from 'node:test';",
    "import { validate, layout, print } from '../layout.mjs';", '',
    "test('unit - accept the inclusive minimum', () => {",
    '  assert.equal(validate(' + margin + '), ' + !inconsistent + ');', '});', '',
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
}

function result(raw: string, exit: number, tree: string, phase: TestResult['phase'], started: number): TestResult {
  const cases: TestResult['cases'] = [];
  for (const match of raw.matchAll(/^(not ok|ok) \d+ - (unit|integration|system) - (.+)$/gm)) {
    const [, status, level, name] = match;
    cases.push({ level: level as TestResult['cases'][number]['level'], name: name!.trim(), outcome: status === 'ok' ? 'PASS' : 'FAIL' });
  }
  const passed = cases.filter(c => c.outcome === 'PASS').length;
  const failed = cases.length - passed;
  if (cases.length !== 7 || Number(/^# tests (\d+)/m.exec(raw)?.[1]) !== cases.length ||
      Number(/^# pass (\d+)/m.exec(raw)?.[1]) !== passed || Number(/^# fail (\d+)/m.exec(raw)?.[1]) !== failed ||
      exit !== (failed ? 1 : 0)) throw new Problem('labCheck');
  return {
    id: 'check-' + randomUUID(), at: new Date().toISOString(), scope: 'focused', phase, cases, passed, failed,
    command: 'node --test ' + testFile, runtime: process.version, tree, commit: null,
    duration_ms: Math.round(performance.now() - started), report_sha256: digest(raw), exit, outcome: failed ? 'FAIL' : 'PASS'
  };
}

// Never run scripts from the checkout. Compare the tree to the bounded local adapter's complete outputs first.
export async function execute(home: string, repo: string, tree: string, source: string, tests: string, phase: TestResult['phase']) {
  if (fileAt(repo, tree, layoutFile) !== source || fileAt(repo, tree, testFile) !== tests) throw new Problem('labChanged');
  const root = mkdtempSync(join(home, 'runtime', 'print-check-'));
  const started = performance.now();
  try {
    mkdirSync(join(root, 'test'));
    writeFileSync(join(root, layoutFile), source, { flag: 'wx' });
    writeFileSync(join(root, testFile), tests, { flag: 'wx' });
    const output = await new Promise<{ raw: string; exit: number }>((resolve, reject) => {
      execFile(process.execPath, ['--test', '--test-reporter=tap', testFile], {
        cwd: root, env: { SystemRoot: process.env.SystemRoot, NODE_DISABLE_COLORS: '1' },
        timeout: 10000, maxBuffer: 128 * 1024, windowsHide: true, encoding: 'utf8'
      }, (error, stdout) => {
        if (error && (error.code !== 1 || error.killed || error.signal)) return reject(new Problem('labCheck'));
        resolve({ raw: stdout, exit: error ? 1 : 0 });
      });
    });
    return result(output.raw, output.exit, tree, phase, started);
  } finally { rmSync(root, { force: true, recursive: true }); }
}
