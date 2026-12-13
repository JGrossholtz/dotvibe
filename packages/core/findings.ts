import { digest } from './board.js';
import { changes } from './checkpoint.js';
import { Problem } from './errors.js';
import { fingerprint } from './fingerprint.js';
import type { Project, Ticket } from './tickets.js';
import { withWorkspace } from './worktrees.js';

export function requireTrial(ticket: Ticket) {
  if (ticket.workflow !== 'prototype' || ticket.stage !== 'trial' || ticket.status !== 'manual') {
    throw new Problem('trialRequired');
  }
}

export function observe(project: Project, ticket: Ticket, home: string, revision: string) {
  requireTrial(ticket);
  return withWorkspace(project, ticket.id, home, 'inspect', (workspace, record) => {
    if (digest(record.raw) !== revision) throw new Problem('concurrentEdit');
    const before = fingerprint(workspace);
    const { workspace_state } = changes(workspace, before.candidate);
    const workspace_revision = digest(JSON.stringify(before));
    if (digest(JSON.stringify(fingerprint(workspace))) !== workspace_revision) throw new Problem('unverifiedFiles');
    return {
      repository: ticket.source.repository, branch: workspace.branch, base: before.base,
      candidate: before.candidate, workspace_state, workspace_revision
    };
  });
}
