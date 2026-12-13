import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { margins, size, traceLab } from './trace.mjs';

export const unit = 'UT-SIZE-001', manual = 'MT-PRT-001', agentic = 'AG-PRT', release = 'VER-A';
export const untested = 'REQ-PRT-003';
export const script = 'test/size.test.mjs', contract = 'docs/detailed_design/dimensions.md';

export function coverageLab(t) {
  const lab = traceLab(t);
  const { repo, git, path, save, invoke } = lab;
  const write = (name, value) => {
    mkdirSync(path(name, '..'), { recursive: true });
    writeFileSync(path(name), value);
  };
  const shared = { kind: 'unit', revision: 1, title: 'Metric paper', requirements: [size], source: script,
    setup: 'Use the metric fixture.', contracts: [contract] };
  const define = (id, fields) => save('tests/' + fields.kind + '/' + id + '.yaml', { id, ...fields });
  const units = (fields = {}) => define(unit, { ...shared, ...fields });
  units();
  define(manual, { kind: 'manual', title: 'Print two pages', revision: 2, requirements: [margins, size],
    setup: 'Load paper.', steps: ['Print pages one and two.'], expected: 'Both pages have margins.' });
  define(agentic, { kind: 'agentic', revision: 3, requirements: [margins], scope: 'task', tickets: [lab.early],
    release, setup: 'Use the preview.', steps: ['Change the font.', 'Inspect the margins.'],
    expected: 'Margins stay constant.', evidence: 'Preview comparison' });
  write('docs/specs/extra.md', [
    '---', 'id: SPEC-EXT-001', 'title: Extra settings', 'parent: SPEC-PRT-001', 'revision: 1', '---',
    '', '## ' + untested + ' — Colors', '', 'Preserve the palette.', ''
  ].join('\n'));
  write(contract, 'Interface v1. Use millimeters.\n');
  mkdirSync(join(repo, 'test'));
  writeFileSync(join(repo, script), "throw Error('Do not execute the test from the catalog.');\n");
  git('add', '.vibe', script);
  git('commit', '-qm', 'Define the printing checks');
  const candidate = git('rev-parse', 'HEAD');
  const inspect = (id, code) => invoke(['test', 'show', id, '--offline'], code);
  const matrix = (args = [], code) => invoke(['coverage', 'show', ...args, '--offline'], code);
  return { ...lab, write, define, units, candidate, inspect, matrix };
}
