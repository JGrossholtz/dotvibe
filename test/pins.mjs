import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';

export function changeTicket(lab, fields) {
  const [, header, body] = readFileSync(lab.ticket, 'utf8').split(/^---\r?\n/m);
  writeFileSync(lab.ticket, '---\n' + stringify({ ...parse(header), ...fields }) + '---\n' + body);
}

export function linkSpec(lab) {
  const folder = join(lab.knowledge, 'docs/specs/printing');
  mkdirSync(folder, { recursive: true });
  const doc = join(folder, 'paper.md');
  const save = (revision = 2, limit = 20) => writeFileSync(doc, [
    '---', 'id: SPEC-PRINT-001', 'title: Print layout', 'status: draft', 'revision: ' + revision, '---',
    '# Print layout', '', '## REQ-PAPER-001 — Leave space',
    'Leave at least ' + limit + ' mm on all sides.', '', '## REQ-PAPER-002 — Unrelated',
    'Do not share this paragraph.', '', '## Legacy requirements',
    '| ID | Scope | Behavior |', '|---|---|---|', '| DV-PRINT-01 | M | Use exact metric units. |',
    '', '```md', '## REQ-EXAMPLE-001 — Example', 'No example text.', '```', ''
  ].join('\n'));
  save();
  const pin = (revision = 2, requirements = ['REQ-PAPER-001', 'DV-PRINT-01']) => changeTicket(lab, {
    specs: ['SPEC-PRINT-001'], spec_revisions: { 'SPEC-PRINT-001': revision }, requirements
  });
  pin();
  return { folder, doc, save, pin };
}
