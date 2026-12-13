import { hash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual } from 'node:util';
import { draftScope } from './drafts.js';
import { Problem } from './errors.js';
import type { Project, Ticket } from './tickets.js';
import { loadWorkflow, pinnedWorkflow, readKnowledge, snapshotOf, sources } from './workflow.js';

// A hash in a ticket proves identity. Only the local review receipts explain why a newer default differs.
export function verifiedWorkflow(db: DatabaseSync, project: Project, ticket: Ticket) {
  const pinned = pinnedWorkflow(project, ticket);
  const active = loadWorkflow(project, sources(project, ticket.workflow === 'prototype'));
  if (isDeepStrictEqual(active, pinned)) return pinned;
  const scope = draftScope(project);
  const prior = db.prepare('SELECT previous, receipt FROM workflow_publications WHERE scope = ? AND current = ?');
  const seen = new Set<string>();
  let current = active.digest, snapshot = snapshotOf(active).snapshot;
  while (current !== pinned.digest) {
    const row = prior.get(scope, current);
    if (!row || seen.has(current)) throw new Problem('workflowSnapshot');
    seen.add(current);
    const { from, to } = JSON.parse(String(row.receipt));
    if (to.digest !== current || to.snapshot !== snapshot || from.digest !== row.previous) throw new Problem('workflowSnapshot');
    current = from.digest;
    snapshot = from.snapshot;
  }
  if (snapshot !== ticket.workflow_snapshot || pinned.profiles.some(p =>
    hash('sha256', readKnowledge(project.knowledge, p.instructions)) !== p.instruction_digest)) {
    throw new Problem('workflowSnapshot');
  }
  return pinned;
}
