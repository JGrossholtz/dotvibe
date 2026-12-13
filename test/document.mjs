import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { base, leaf, linkRecords, rule, specLab } from './specs.mjs';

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
