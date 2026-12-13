import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { base, content, leaf, linkRecords, rule, specLab } from './specs.mjs';

export const block = 'BLK-PRESS', port = 'IF-PRINT', procedure = 'MT-PAPER-001';

export function documentLab(t) {
  const lab = specLab(t);
  const ticket = linkRecords(lab);
  const model = 'docs/arch/model/architecture.yaml';
  const dir = join(lab.knowledge, 'docs/arch/model');
  mkdirSync(dir, { recursive: true });
  const architecture = { schema: 1, revision: 1,
    blocks: [{ id: block, name: 'Print engine', specs: [leaf], requirements: [rule, rule] }],
    interfaces: [{ id: port, name: 'Printer', specs: [base], requirements: [rule], tests: [procedure] }] };
  const save = () => writeFileSync(join(lab.knowledge, model), stringify(architecture));
  save();
  const related = (id, subtree = false) => lab.spec(['related', id, ...subtree ? ['--subtree'] : []]);
  return { ...lab, ticket, model, dir, architecture, save, related };
}

export const impact = 'Update the print preview and rerun margin checks.';

export function approvedLab(t) {
  const lab = documentLab(t);
  const old = lab.put(lab.first, leaf, base, 'Paper setup', content(), 1, {
    status: 'approved', approval: 'REVIEW-001', tags: ['ink', 'paper']
  });
  const sha = lab.commit();
  const body = content(17).replace('REQ-PAPER-002 — Color', 'REQ-PAPER-003 — Ink');
  const input = { action: 'submit', spec: leaf, impact, text: body };
  const propose = (fields = {}, revision, expected = 0, ticket = lab.ticket) => {
    const data = { ...input, ...fields };
    return lab.spec(['propose', data.spec, '--ticket', ticket, '--impact', data.impact, '--text=' + data.text,
      ...revision ? ['--authorize', revision] : []], expected);
  };
  return { ...lab, old, sha, body, input, propose };
}
