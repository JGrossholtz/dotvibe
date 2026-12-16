import { workerPaths } from '../paths.js';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { sensitive } from '../codex.js';
import { Problem } from '../errors.js';
import { requireIsolation, runIsolated } from '../isolation.js';
import { layoutFile, layoutSource } from './checks.js';
import { dimensions, type Settings } from './documents.js';
import type { Run } from './flow.js';
import { template } from './project.js';
import { fileAt } from './revisions.js';

export type Example = [size?: string | null, margin?: number | null, option?: string | number | boolean | null];
export type Page = Settings & { width: number; height: number; innerWidth: number; innerHeight: number };
export type Trial = { head: string } & ({ rejected: true } | { rejected: false; svg: string; page: Page });

export function example(value: unknown): Example {
  if (!Array.isArray(value) || value.length > 3) throw new Problem('invalidRequest');
  const [size, margin, option] = value;
  if ((size != null && (typeof size !== 'string' || !Object.hasOwn(dimensions, size))) ||
      (margin != null && (!Number.isFinite(margin) || Math.abs(margin) > 10000)) ||
      (option != null && !(typeof option === 'boolean' || Number.isFinite(option) ||
        (typeof option === 'string' && option.length <= 160 && !/[\u0000-\u001f]/.test(option) && !sensitive(option))))) {
    throw new Problem('invalidRequest');
  }
  return value as Example;
}

// Display only bounded, self-contained pictures in an image context. Never insert SVG into the document.
export function checkImage(value: unknown): value is string {
  return typeof value === 'string' && Buffer.byteLength(value) <= 32768 && !sensitive(value) &&
    /^<svg[\s>][\s\S]*<\/svg>$/.test(value) &&
    !/<(?!\/?(?:svg|g|title|desc|defs|rect|line|path|circle|ellipse|polyline|polygon|text|tspan|clipPath)(?:\s|\/?>))|(?:href|src|style|on[\w-]+)\s*=|url\s*\(/i.test(value);
}

export async function renderPage(repo: string, home: string, run: Run, args: Example, before = false): Promise<Trial> {
  const head = before ? run.base : run.head;
  const source = fileAt(repo, head, layoutFile);
  const files = [['example.mjs', template('example.mjs')], [layoutFile, source], ['arguments.json', JSON.stringify(args)]] as const;
  let output: string;
  try {
    if (run.live) {
      requireIsolation();
      const result = await runIsolated(files.map(([path, body]) => ({ path, bytes: Buffer.from(body) })), 'output');
      if (result.code !== 0) throw new Problem('printOutput');
      output = result.stdout;
    } else {
      // Practice runs can contain a seeded defect before review or global checks.
      const settings = before ? run.original : run.settings;
      const variants = before ? [false] : [false, true];
      if (![false, true].some(simplified => variants.some(duplicate => variants.some(regression =>
        source === layoutSource(settings, { simplified, duplicate, regression }))))) {
        throw new Problem('labChanged');
      }
      const root = mkdtempSync(join(workerPaths(home).runtime, 'print-example-'));
      try {
        for (const [path, body] of files) writeFileSync(join(root, path), body, { flag: 'wx' });
        output = (await promisify(execFile)(process.execPath, ['--permission', '--allow-fs-read=.', 'example.mjs'], {
          cwd: root, env: { SystemRoot: process.env.SystemRoot }, timeout: 5000, maxBuffer: 128 * 1024, windowsHide: true
        })).stdout;
      } finally { rmSync(root, { force: true, recursive: true }); }
    }
    const result = JSON.parse(output);
    if (result?.rejected === true) return { head, rejected: true };
    const { svg, page } = result;
    if (!checkImage(svg) || !page || typeof page.size !== 'string' || !Object.hasOwn(dimensions, page.size) ||
        ![page.width, page.height, page.margin, page.innerWidth, page.innerHeight].every(n => Number.isFinite(n) && n > 0 && n < 10000)) {
      throw new Problem('printOutput');
    }
    const { size, width, height, margin, innerWidth, innerHeight } = page;
    return { head, rejected: false, svg, page: { size, width, height, margin, innerWidth, innerHeight } };
  } catch (error) {
    throw error instanceof Problem ? error : new Problem('printOutput');
  }
}
