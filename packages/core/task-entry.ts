import { workerPaths } from './paths.js';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { digest } from './board.js';
import { git, localBranch } from './git.js';
import { threadScope } from './thread.js';
import { exists, loadTicket, type Project, type Ticket } from './tickets.js';
import type { Run } from './print/flow.js';

type Owner = { root: string; id: string };
type RecordFile = ReturnType<typeof loadTicket>;

// Scheduling edits leave scope intact. A different goal, parent, target, route or prerequisite needs review.
export function scopeProof(project: Project, ticket: Ticket, body: string) {
  const { source } = ticket;
  return digest(JSON.stringify([project.repo, project.knowledge, ticket.id, ticket.parent, ticket.type, ticket.title,
    body.trim(), ticket.depends_on, ticket.workflow_snapshot, source.repository, source.remote, source.target_branch]));
}

function approvedTechnical(db: DatabaseSync, project: Project, { ticket, body }: RecordFile) {
  if (ticket.type !== 'technical' || !ticket.parent || !['backlog', 'design'].includes(ticket.stage)) return false;
  const parent = loadTicket(project, ticket.parent).ticket;
  if (parent.kind !== 'epic' || parent.epic_plan?.from !== 'design' || !parent.epic_plan.children.includes(ticket.id)) return false;
  const receipts = db.prepare("SELECT result FROM commands WHERE json_extract(result, '$.ticket') = ? AND json_type(result, '$.technical') = 'object'");
  return receipts.all(parent.id).some(row => JSON.parse(String(row.result)).technical[ticket.id] === scopeProof(project, ticket, body));
}

// Only this worker's completed integration can supply the commit. A portable "done" label is insufficient.
function integrated(db: DatabaseSync, project: Project, owner: Owner, record: RecordFile, child: Ticket) {
  const { ticket, raw } = record;
  if (ticket.kind !== 'task' || ticket.selected_worker !== owner.id || ticket.source.repository !== child.source.repository ||
      ticket.source.target_branch !== child.source.target_branch || ticket.source.remote !== child.source.remote) return;
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'print_runs'").get()) {
    const row = db.prepare('SELECT state, intent, revision FROM print_runs WHERE id = ?').get(ticket.id);
    if (row) {
      if (row.intent || row.revision !== digest(raw)) return;
      const run: Run = JSON.parse(String(row.state));
      if (run.ticket === ticket.id && run.stage === ticket.stage && ['deploy', 'done'].includes(run.stage) &&
          run.integration?.branch === ticket.source.target_branch && run.integration.head === run.head &&
          run.history.some(e => e.stage === 'merge' && e.outcome === 'merged' && e.head === run.head && e.reviewed)) return run.head;
      return;
    }
  }
  if (ticket.stage !== 'done' || ticket.status !== 'done') return;
  const scope = threadScope(project, ticket.id, ticket.source.repository);
  const result = db.prepare(`SELECT json_extract(m.body, '$.transition.integration.candidate') AS candidate
    FROM messages m JOIN local_contributions l ON m.scope = l.scope AND m.id = l.message
    WHERE m.scope = ? AND json_extract(m.body, '$.transition.outcome') = 'applied'
    AND json_extract(m.body, '$.transition.next_visit') = ? AND json_extract(m.body, '$.transition.integration.target') = ?
    ORDER BY m.sequence DESC LIMIT 1`).get(scope, ticket.visit_id ?? null, ticket.source.target_branch);
  return result?.candidate;
}

export function taskEntry(project: Project, record: RecordFile, owner: Owner, base?: string) {
  const { ticket } = record;
  const blockers: { id: string; title: string }[] = [];
  let direct = false;
  if (!ticket.depends_on.length && !(ticket.type === 'technical' && ticket.parent && ['backlog', 'design'].includes(ticket.stage))) {
    return { blockers, direct };
  }
  const file = workerPaths(owner.root).database;
  let db: DatabaseSync | undefined;
  try {
    if (exists(file, 'file')) {
      const sqlite = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
      db = new sqlite.DatabaseSync(file, { readOnly: true });
    }
    if (db) direct = approvedTechnical(db, project, record);
    for (const id of ticket.depends_on) {
      let title = id;
      try {
        const dependency = loadTicket(project, id);
        title = dependency.ticket.title;
        const commit = db && integrated(db, project, owner, dependency, ticket);
        const target = base ?? ticket.source.base_oid ?? localBranch(project.repo, ticket.source.target_branch);
        if (typeof commit === 'string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(commit) &&
            git(project.repo, ['merge-base', '--is-ancestor', commit, target]) === '') continue;
      } catch { /* Missing records or refs leave this prerequisite unresolved. */ }
      blockers.push({ id, title });
    }
    return { blockers, direct };
  } catch {
    return { direct: false, blockers: ticket.depends_on.map(id => ({ id, title: id })) };
  } finally { db?.close(); }
}
