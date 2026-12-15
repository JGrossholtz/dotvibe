import { headingKey, markerKey } from './markers.js';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { digest } from './board.js';
import { Problem } from './errors.js';
import { exists, type Ticket, validId } from './tickets.js';
import { decode, readKnowledge } from './workflow.js';

export type Criterion = { id: string; spec: string; revision: number; text: string };

export function specSource(file: string, raw: string) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(raw);
  if (!match?.[1]) return;
  const header = decode(match[1]);
  if (typeof header.id === 'string') header.id = markerKey(header.id);
  if (typeof header.parent === 'string') header.parent = markerKey(header.parent);
  return { file, raw, header, body: raw.slice(match[0].length), sha256: digest(raw) };
}

export function* specifications(root: string, dir = 'docs/specs'): Generator<NonNullable<ReturnType<typeof specSource>>> {
  if (!exists(join(root, 'docs'), 'directory') || !exists(join(root, dir), 'directory')) return;
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const file = dir + '/' + entry.name;
    if (entry.isDirectory()) yield* specifications(root, file);
    if (!entry.isFile() || !file.endsWith('.md')) continue;
    const source = specSource(file, readKnowledge(root, file));
    if (source) yield source;
  }
}

// The seed uses section headings and legacy rows in the product requirements table.
export function* criteria(body: string) {
  const lines = body.split('\n');
  let section: { id: string; start: number } | undefined;
  let fence = '';
  for (const [i, line] of lines.entries()) {
    if (fence) {
      if (line.trim().startsWith(fence) && !line.trim().split(fence[0]!).join('')) fence = '';
      continue;
    }
    fence = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1] ?? '';
    if (fence) continue;
    if (/^#{1,2}\s/.test(line)) {
      if (section) yield { id: section.id, text: lines.slice(section.start, i).join('\n').trimEnd() };
      const id = line.startsWith('## ') ? headingKey(line.slice(3)) : undefined;
      section = id ? { id, start: i } : undefined;
    }
    const legacy = /^\| (DV-[A-Z]+-\d+) \|/.exec(line)?.[1];
    if (legacy) yield { id: legacy, text: line };
  }
  if (section) yield { id: section.id, text: lines.slice(section.start).join('\n').trimEnd() };
}

function identifiers(value: unknown): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || new Set(value).size !== value.length
      || value.some(v => typeof v !== 'string' || !validId(v))) throw new Problem('missingRequirements');
  return value;
}

export function readPins(root: string, ticket: Ticket) {
  const documents: { id: string; revision: number; sha256: string }[] = [];
  const rules = new Map<string, Criterion>();
  const specs = identifiers(ticket.specs);
  const requested = identifiers(ticket.requirements);
  const pins = ticket.spec_revisions ?? {};
  const missing = () => new Problem('missingRequirements');
  if (Object.keys(pins).length !== specs.length) throw missing();
  if (specs.length) {
    for (const { header, body, sha256 } of specifications(root)) {
      const spec = header.id;
      if (typeof spec !== 'string' || !specs.includes(spec)) continue;
      const revision = pins[spec];
      if (!Number.isSafeInteger(revision) || !revision || revision < 1 || header.revision !== revision
          || documents.some(doc => doc.id === spec)) throw missing();
      documents.push({ id: spec, revision, sha256 });
      for (const { id, text } of criteria(body)) {
        if (!requested.includes(id)) continue;
        if (rules.has(id)) throw missing();
        rules.set(id, { id, spec, revision, text });
      }
    }
  }
  if (documents.length !== specs.length || rules.size !== requested.length) throw missing();
  documents.sort((a, b) => a.id.localeCompare(b.id));
  const selected = requested.map(id => rules.get(id)!);
  return { documents, selected, references: selected.map(({ id, spec, revision }) => ({ id, spec, revision })) };
}
