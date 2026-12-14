import { join } from 'node:path';
import { digest } from './board.js';
import { Problem } from './errors.js';
import { currentSpecs } from './spec-tree.js';
import { testCatalog } from './test-catalog.js';
import { exists, type Project, repository, ticketRecords, validId } from './tickets.js';
import { decode, readKnowledge } from './workflow.js';

type Kind = 'spec' | 'requirement' | 'ticket' | 'test' | 'block' | 'interface' | 'unknown';
type RecordInfo = { id: string; kind: Kind; title: string; parent: string | null; missing: boolean };
type Relation = 'implements' | 'expresses' | 'changes' | 'verifies';
export type RecordLink = {
  project: string; origin: string; relation: Relation; target: string; source: string; revision: string;
};

export function architecture(root: string) {
  const name = 'docs/arch/model/architecture.yaml';
  for (const dir of ['docs', 'docs/arch', 'docs/arch/model']) {
    if (!exists(join(root, dir), 'directory')) return;
  }
  if (exists(join(root, name), 'file')) return { file: name, data: decode(readKnowledge(root, name)) };
}

// Resolve both directions from the authority that declared each relationship.
// Record revisions refer to the declaring inputs, so reading a link needs no Git write.
export function relationships(project: Project, tree = currentSpecs(project)) {
  const projectId = repository(project);
  const records = new Map<string, RecordInfo>();
  const edges: RecordLink[] = [];
  function add(id: string, kind: Kind, title: string, parent: string | null = null) {
    if (typeof id !== 'string' || !validId(id) || records.has(id) || typeof title !== 'string'
        || (parent !== null && (typeof parent !== 'string' || !validId(parent)))) throw new Problem('invalidTrace');
    records.set(id, { id, kind, title, parent, missing: false });
  }
  function declare(origin: string, relation: Relation, source: string, revision: string, ...sets: unknown[]) {
    const targets = new Set<string>();
    for (const refs of sets) {
      if (refs === undefined) continue;
      if (!Array.isArray(refs)) throw new Problem('invalidTrace');
      for (const target of refs) {
        if (typeof target !== 'string' || !validId(target)) throw new Problem('invalidTrace');
        targets.add(target);
      }
    }
    for (const target of targets) edges.push({ project: projectId, origin, relation, target, source, revision });
  }
  for (const doc of tree.docs.values()) {
    add(doc.id, 'spec', doc.title, doc.parent);
    for (const rule of doc.requirements) add(rule.id, 'requirement', rule.title, doc.id);
  }
  for (const { ticket, raw } of ticketRecords(project)) {
    const { id, title, parent, specs, requirements, blocks, interfaces } = ticket;
    add(id, 'ticket', title, parent);
    declare(id, 'changes', 'tickets/' + id + '/ticket.md', digest(raw), specs, requirements, blocks, interfaces);
  }
  for (const test of testCatalog(project).values()) {
    add(test.id, 'test', test.title);
    declare(test.id, 'verifies', test.file, test.digest, test.requirements);
  }
  const model = architecture(project.knowledge);
  if (model) {
    for (const kind of ['block', 'interface'] as const) {
      const entries = model.data[kind + 's'] ?? [];
      if (!Array.isArray(entries)) throw new Problem('invalidTrace');
      for (const item of entries) {
        add(item?.id, kind, item?.name, item?.parent);
        declare(item.id, kind === 'block' ? 'implements' : 'expresses',
          model.file, digest(JSON.stringify(item)), item.specs, item.requirements);
      }
    }
  }
  for (const { target } of edges) {
    if (!records.has(target)) records.set(target, { id: target, kind: 'unknown', title: target, parent: null, missing: true });
  }

  function related(id: string, subtree = false) {
    const record = records.get(id);
    if (!record) throw new Problem('missingTrace');
    const scope = new Set([id]);
    for (const ref of scope) {
      for (const r of records.values()) {
        if (r.parent === ref && (subtree || r.kind === 'requirement')) scope.add(r.id);
      }
    }
    const others = new Map<string, Set<string>>();
    const links = edges.filter(link => {
      const { origin, target } = link;
      const outgoing = scope.has(origin);
      if (!outgoing && !scope.has(target)) return false;
      const key = outgoing ? target : origin;
      const refs = others.get(key) ?? new Set<string>();
      refs.add(outgoing ? origin : target);
      others.set(key, refs);
      return true;
    });
    const rows = [...others].map(([key, refs]) =>
      ({ ...records.get(key)!, references: [...refs], direct: refs.has(id) }));
    return { record, subtree, records: rows, links,
      tickets: rows.filter(row => row.kind === 'ticket'), tests: rows.filter(row => row.kind === 'test') };
  }
  return { related, edges };
}

export function specRecords(project: Project, id: string, subtree = false) {
  return relationships(project).related(id, subtree);
}
