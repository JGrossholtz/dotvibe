import { parse, stringify } from 'yaml';
import { Problem } from '../errors.js';
import { presentation } from '../locale.js';

export const specFile = '.vibe/docs/specs/print.md';
export const modelFile = '.vibe/docs/arch/printing.yaml';
export const dimensions = { Letter: [216, 279], A4: [210, 297], A5: [148, 210] } as const;
export type Settings = { size: keyof typeof dimensions; margin: number };
export const original: Settings = { size: 'Letter', margin: 20 };
export const requirements = ['REQ-PAPER-001', 'REQ-MARGIN-001'];
export const specification = 'SPEC-PRINT-001';

export function specSource({ size, margin }: Settings, revision: number, draft?: { paper: string; area: string }) {
  const [width, height] = dimensions[size];
  return ['---', 'id: ' + specification, 'title: Print layout', 'status: candidate', 'revision: ' + revision,
    'locale: en-US', '---', '', '# Print layout', '',
    '## REQ-PAPER-001 — Default paper size', '',
    draft?.paper ?? 'Start new pages on ' + size + ' paper (' + width + ' × ' + height + ' mm). Preserve explicit page sizes.', '',
    '## REQ-MARGIN-001 — Printable area', '',
    draft?.area ?? 'Leave at least ' + margin + ' mm on all sides. Use that minimum by default.\n' +
    'Reject non-integer margins, smaller values and margins over 50 mm.', ''].join('\n');
}

export function readSpec(source: string) {
  const revision = Number(/^revision: (\d+)$/m.exec(source)?.[1]);
  const size = /Start new pages on (Letter|A[45]) paper/.exec(source)?.[1] as Settings['size'];
  const margin = Number(/Leave at least (\d+) mm/.exec(source)?.[1]);
  if (!size || !Number.isSafeInteger(revision) || revision < 1 || !(margin >= 1 && margin <= 50)
      || source !== specSource({ size, margin }, revision)) throw new Problem('labMismatch');
  return { settings: { size, margin }, revision };
}

export type Descriptions = { settings: string; validator: string; renderer: string; contract: string };
export function describe({ size, margin }: Settings): Descriptions {
  return {
    settings: 'Supply ' + size + ' and ' + margin + ' mm as defaults. Keep explicit page settings.',
    validator: 'Accept whole margins from ' + margin + ' to 50 mm, inclusive.',
    renderer: 'Draw the inner rectangle after checking both dimensions and all four margins.',
    contract: 'Read one shared default for layout and validation. Reject invalid margins before drawing.'
  };
}

export function modelSource(settings: Settings, fields: Descriptions, revision: number, live = false) {
  const [width, height] = dimensions[settings.size];
  return stringify({
    schema_version: 1, id: 'ARCH-PRINT', revision, source: 'layout.mjs', requirements,
    ...(!live && { defaults: { ...settings, unit: 'mm', width, height } }),
    blocks: [
      { id: 'BLK-SET', name: 'Page settings', operation: 'defaults', responsibility: fields.settings },
      { id: 'BLK-VAL', name: 'Validator', operation: 'validate', responsibility: fields.validator },
      { id: 'BLK-OUT', name: 'Renderer', operation: 'layout, print', responsibility: fields.renderer }
    ],
    interfaces: [
      { id: 'IF-PAGE', from: 'BLK-SET', to: 'BLK-OUT', mechanism: 'function defaults',
        data: 'Paper size and integer millimeters', policy: fields.contract },
      { id: 'IF-CHECK', from: 'BLK-OUT', to: 'BLK-VAL', mechanism: 'synchronous function',
        data: 'validate(margin) returns a boolean', error: 'Throw RangeError before rendering invalid input.' }
    ],
    compatibility: live ? 'Preserve explicit page sizes and existing 50 mm calls.' :
      'Explicit sizes remain available. Previously valid margins below a raised minimum will fail.',
    tests: ['Margin boundaries', 'Default page geometry', 'Printed SVG', 'Existing explicit sizes']
  }, { lineWidth: 0 });
}

// Retain the approved descriptions. Accept only the known diagram structure for this project.
export function readModel(source: string, settings: Settings, live = false) {
  try {
    const { revision, blocks, interfaces } = parse(source, { maxAliasCount: 0 });
    const descriptions: Descriptions = {
      settings: blocks[0].responsibility, validator: blocks[1].responsibility,
      renderer: blocks[2].responsibility, contract: interfaces[0].policy
    };
    if (Number.isSafeInteger(revision) && revision > 0 &&
        Object.values(descriptions).every(value => typeof value === 'string' && value.trim() && value.length <= 500) &&
        modelSource(settings, descriptions, revision, live) === source) {
      return { descriptions, design_revision: revision };
    }
  } catch { /* Invalid YAML or a different model shape. */ }
  throw new Problem('labMismatch');
}

// Accept a single unambiguous change. Unknown intent stops review instead of reusing the last proposal.
export function clarify(message: string, previous: Settings, baseline: Settings) {
  const { text, format } = presentation();
  const normalized = message.normalize('NFKC').toLowerCase().replaceAll('−', '-')
    .replace(/\b(?:from|de)\s+(\d+)\s+(?:to|à)\s+(?=\d+\s*mm\b)/g, '$1 mm to ')
    .replace(/\b(\d+)\s*mm\s+(?:instead of|au lieu de)\s+(\d+)\s*mm\b/g, '$2 mm to $1 mm');
  const sizes = [...normalized.matchAll(/\b(a\d+|letter)\b/g)].map(m => m[1]!);
  const numbers = [...normalized.matchAll(/([+-]?\s*\d+(?:[.,]\d+)?)\s*(mm|millim[eè]tre[s]?|millimeter[s]?)\b/g)];
  const values = numbers.map(m => Number(m[1]!.replace(/\s/g, '')));
  const fromTo = values.length === 2 && values[0] === previous.margin &&
    /^(?:\s*(?:to|à|->|→)\s*)$/.test(normalized.slice(numbers[0]!.index! + numbers[0]![0].length, numbers[1]!.index));
  const size = sizes[0] === 'letter' ? 'Letter' : sizes[0]?.toUpperCase() ?? previous.size;
  const margin = values.at(-1) ?? previous.margin;
  const leftover = normalized.replace(/\b(?:a\d+|letter)\b/g, '').replace(/[+-]?\s*\d+(?:[.,]\d+)?\s*(?:mm|millim[eè]tre[s]?|millimeter[s]?)\b/g, '');
  if (sizes.length > 1 || !Object.hasOwn(dimensions, size) || (!sizes.length && !values.length)
      || (values.length > 1 && !fromTo) || /\d|\b(?:or|ou|no|not|don['’]t|instead of|pas|sans|ne|non|except|cm|inches)\b/.test(leftover)
      || !Number.isInteger(margin) || margin < 1 || margin > 50) {
    return { settings: previous, question: text['lab.clarify'], reply: text['lab.clarify'] };
  }
  const settings = { size: size as Settings['size'], margin };
  if (size === baseline.size && margin === baseline.margin) {
    return { settings, question: text['lab.unchanged'], reply: text['lab.unchanged'] };
  }
  return { settings, question: null, reply: format('lab.specDraft', settings) };
}
