import { markerKey } from './markers.js';
import { Problem } from './errors.js';
import { criteria, specifications, type specSource } from './requirements.js';
import { validId, type Project } from './tickets.js';

type Source = NonNullable<ReturnType<typeof specSource>>;
type ParentChange = { id: string; parent: string | null };
const specId = (id: unknown): id is string => typeof id === 'string' && /^SPEC-[A-Za-z0-9][\w-]*$/.test(id);
const singleLine = (text: unknown): text is string => typeof text === 'string' && !!text.trim() && !/[\x00-\x1f]/.test(text);

function item({ file, sha256, header, body, raw }: Source, move?: ParentChange) {
  const { id, title, revision, status, locale = 'en-US' } = header;
  const parent = move && move.id === id ? move.parent : header.parent ?? null;
  if (!specId(id) || !singleLine(title) || !singleLine(status) || !validId(status)
      || typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1
      || !singleLine(locale) || (parent !== null && !specId(parent))) throw new Problem('specInvalid');
  const requirements = [...criteria(body)].map(({ id, text }) => {
    const line = text.split('\n', 1)[0]!;
    const title = line.startsWith('|') ? line.split('|')[2]!.trim() : line.slice(line.indexOf(' — ') + 3);
    return { id, title, text };
  });
  const marker = /^# \[(SPEC-\d{4,}-[^\]]+)\]/m.exec(body)?.[1];
  if (marker && markerKey(marker) !== id) throw new Problem('specInvalid');
  const approval = typeof header.approval === 'string' && validId(header.approval) ? header.approval : null;
  return { id, title, parent, revision, status, approval, locale, ...(marker && {marker}), number: '', file, sha256, requirements, body, raw };
}

type Document = ReturnType<typeof item>;
const ref = ({ id, title, number, revision }: Document) => ({ id, title, number, revision });

export function specTree(sources: Iterable<Source>, move?: ParentChange) {
  const docs = new Map<string, Document>();
  const owners = new Map<string, Document>();
  const children = new Map<string | null, Document[]>();
  for (const source of sources) {
    const doc = item(source, move);
    if (docs.has(doc.id)) throw new Problem('specDuplicate', [doc.id]);
    docs.set(doc.id, doc);
    const siblings = children.get(doc.parent) ?? [];
    siblings.push(doc);
    children.set(doc.parent, siblings);
    for (const rule of doc.requirements) {
      if (owners.has(rule.id)) throw new Problem('specDuplicate', [rule.id]);
      owners.set(rule.id, doc);
    }
  }

  // Check even the components that cannot be reached from a root.
  if (move && !docs.has(move.id)) throw new Problem('missingSpec');
  const verified = new Set<string>();
  for (const start of [...(move ? [move.id] : []), ...docs.keys()]) {
    const path = new Set<string>();
    let cursor: string | null = start;
    while (cursor && !verified.has(cursor)) {
      if (path.has(cursor)) throw new Problem('specCycle', [...path, cursor]);
      path.add(cursor);
      const current = docs.get(cursor);
      if (!current) throw new Problem('specParent', [...path]);
      cursor = current.parent;
    }
    for (const key of path) verified.add(key);
  }

  // File names, titles and localized sort order cannot change a sibling's position.
  for (const siblings of children.values()) siblings.sort((a, b) => a.id < b.id ? -1 : 1);
  const ordered: Document[] = [];
  const pending = (children.get(null) ?? []).map((doc, i) => ({ doc, number: String(i + 1) })).reverse();
  while (pending.length) {
    const { doc, number } = pending.pop()!;
    doc.number = number;
    ordered.push(doc);
    const next = children.get(doc.id) ?? [];
    for (let i = next.length - 1; i >= 0; i--) pending.push({ doc: next[i]!, number: number + '.' + (i + 1) });
  }

  function show(id: string) {
    id = markerKey(id);
    const doc = docs.get(id) ?? owners.get(id);
    if (!doc) throw new Problem('missingSpec');
    const breadcrumb = [ref(doc)];
    for (let parent = doc.parent; parent; ) {
      const current = docs.get(parent)!;
      breadcrumb.push(ref(current));
      parent = current.parent;
    }
    return { ...doc, requirement: id === doc.id ? null : id, breadcrumb: breadcrumb.reverse(),
      children: (children.get(doc.id) ?? []).map(ref) };
  }

  function list(text = '') {
    const query = text.trim().toLowerCase();
    const matches: { id: string; requirement: string | null; title: string }[] = [];
    const specs = ordered.map(({ raw, body, ...summary }) => {
      if (query) {
        const match = (s: string) => s.toLowerCase().includes(query);
        const { id, title, requirements } = summary;
        if (match(id) || match(title) || match(summary.marker ?? '')) matches.push({ id, title, requirement: null });
        for (const rule of requirements) {
          if (match(rule.text)) matches.push({ id, title: rule.title, requirement: rule.id });
        }
      }
      return summary;
    });
    return { specs, matches };
  }
  return { docs, owners, list, show };
}

export function currentSpecs(project: Project, move?: ParentChange) {
  return specTree(specifications(project.knowledge), move);
}
