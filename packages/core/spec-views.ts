import { specHistory } from './spec-history.js';
import { currentSpecs } from './spec-tree.js';
import type { Project } from './tickets.js';
import { specRecords } from './record-links.js';

export { specRecords };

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
