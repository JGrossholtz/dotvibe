import { specHistory } from './spec-history.js';
import { currentSpecs } from './spec-tree.js';
import { testCatalog } from './test-catalog.js';
import { type Project, ticketRecords } from './tickets.js';

export function specRecords(project: Project, id: string, subtree = false) {
  const tree = currentSpecs(project);
  const doc = tree.show(id);
  const specs = new Set<string>();
  const rules = new Set<string>();
  if (doc.requirement) rules.add(doc.requirement);
  else {
    specs.add(id);
    for (const row of tree.list().specs) {
      if (subtree && row.parent && specs.has(row.parent)) specs.add(row.id);
      if (specs.has(row.id)) for (const rule of row.requirements) rules.add(rule.id);
    }
  }
  const tickets = ticketRecords(project).flatMap(({ ticket }) => {
    const references = [...ticket.specs ?? [], ...ticket.requirements ?? []]
      .filter(id => specs.has(id) || rules.has(id));
    return references.length ? [{ id: ticket.id, title: ticket.title, references }] : [];
  });
  const tests = [...testCatalog(project).values()].flatMap(test => {
    const references = test.requirements.filter(id => rules.has(id));
    return references.length ? [{ id: test.id, title: test.title, references }] : [];
  });
  return { tickets, tests };
}

export type SpecQuery =
  | { kind: 'specs' }
  | { kind: 'spec'; id: string; revision?: string; version?: string }
  | { kind: 'specHistory'; id: string }
  | { kind: 'specCompare'; id: string; from: string; to: string }
  | { kind: 'specRelated'; id: string; subtree: boolean };

export function specRead(project: Project, query: SpecQuery) {
  switch (query.kind) {
    case 'specs': return currentSpecs(project).list();
    case 'specRelated': return specRecords(project, query.id, query.subtree);
    case 'specHistory': return specHistory(project).history(query.id);
    case 'specCompare': return specHistory(project).compare(query.id, query.from, query.to);
    case 'spec': return specHistory(project).show(query.id, query.revision, query.version);
  }
}
