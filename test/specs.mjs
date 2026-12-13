import { feature } from './conversation.mjs';
import { changeTicket } from './pins.mjs';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { stringify } from 'yaml';
import { workerFixture } from './daemon.mjs';

export const base = 'SPEC-BASE-001', leaf = 'SPEC-PAPER-001', target = 'SPEC-ZOOM-001', nested = 'SPEC-EDGE-001';
export const rule = 'REQ-PAPER-001';
export const content = (width = 13) => [
  '# Paper setup', '', '## ' + rule + ' — Printable area', '',
  'Keep **' + width + ' mm** for the paper margin.', '', '### Examples', '',
  '```md', '## REQ-FALSE-001 — Example', '```', '',
  '## REQ-PAPER-002 — Color', '', 'Use black.', ''
].join('\n');

export function specsIn(knowledge) {
  const root = join(knowledge, 'docs/specs');
  const first = 'paper.md', second = 'print/setup.md';
  function put(file, id, parent, title, body = '# ' + title + '\n', revision = 1, extra = {}) {
    const full = join(root, file);
    mkdirSync(dirname(full), { recursive: true });
    const text = '---\n' + stringify({ id, parent, title, revision, status: 'draft', locale: 'en-US', ...extra }) + '---\n' + body;
    writeFileSync(full, text);
    return text;
  }
  put('base.md', base, null, 'Print', '| ID | Scope | Rule |\n|---|---|---|\n| DV-PRINT-01 | M | Choose paper. |\n');
  put('zoom.md', target, null, 'Preview');
  put('edges/bleed.md', nested, leaf, 'Bleed');
  const original = put(first, leaf, base, 'Paper setup', content());
  function move(width = 18) {
    mkdirSync(join(root, 'print'), { recursive: true });
    renameSync(join(root, first), join(root, second));
    return put(second, leaf, target, 'Paper setup', content(width), 2);
  }
  return { root, first, second, put, move, original };
}

export function specLab(t) {
  const lab = workerFixture(t);
  const files = specsIn(lab.knowledge);
  function commit(message = 'Document print options') {
    lab.git('add', '--', '.vibe/docs/specs');
    lab.git('commit', '-qm', message);
    return lab.git('rev-parse', 'HEAD');
  }
  const spec = (args, status = 0) => lab.invoke(['spec', ...args], status);
  return { ...lab, ...files, spec, commit };
}

export function linkRecords(lab) {
  const { id } = feature(lab, 'Verify paper margins');
  const ticket = join(lab.knowledge, 'tickets', id, 'ticket.md');
  changeTicket({ ticket }, { specs: [leaf], requirements: [rule], spec_revisions: { [leaf]: 1 } });
  const dir = join(lab.knowledge, 'tests/manual');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'MT-PAPER-001.yaml'), stringify({ kind: 'manual', id: 'MT-PAPER-001', revision: 1,
    title: 'Measure page margins', requirements: [rule], steps: ['Print a page'], expected: 'Matches the paper size' }));
  return id;
}
