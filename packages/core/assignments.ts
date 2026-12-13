import type { DatabaseSync } from 'node:sqlite';
import type { Backlog } from './backlog.js';
import { digest } from './board.js';
import { Problem } from './errors.js';
import type { Project, Ticket } from './tickets.js';

const projectKey = (project: Project) => digest(JSON.stringify([project.repo, project.knowledge]));

function identity(db: DatabaseSync, project: Project) {
  db.exec('CREATE TABLE IF NOT EXISTS project_identity(project TEXT PRIMARY KEY, local TEXT, version INTEGER)');
  const key = projectKey(project);
  const row = db.prepare('SELECT local, version FROM project_identity WHERE project = ?').get(key);
  const local = row?.local == null ? null : String(row.local);
  const revision = digest(JSON.stringify([key, local, row?.version ?? 0]));
  return { local, revision };
}

export function selectIdentity(db: DatabaseSync, project: Project, key: string, revision: string, data: Record<string, unknown>) {
  const local = data.local;
  if (Object.keys(data).length !== 1 || (local !== null &&
    (typeof local !== 'string' || !/^local:[\p{L}\p{N}_.-]{1,128}$/u.test(local)))) throw new Problem('invalidRequest');
  const scope = projectKey(project);
  const fingerprint = digest(JSON.stringify(['project_identity', scope, revision, local]));
  const saved = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(key);
  if (saved) {
    if (saved.fingerprint !== fingerprint) throw new Problem('requestConflict');
    return JSON.parse(String(saved.result));
  }
  if (identity(db, project).revision !== revision) throw new Problem('concurrentEdit');
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`INSERT INTO project_identity VALUES (?, ?, 1)
      ON CONFLICT(project) DO UPDATE SET local = excluded.local, version = version + 1`).run(scope, local);
    const chosen = identity(db, project);
    db.prepare('INSERT INTO commands VALUES (?, ?, ?)').run(key, fingerprint, JSON.stringify(chosen));
    db.exec('COMMIT');
    return chosen;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function assignments(db: DatabaseSync, project: Project) {
  const who = identity(db, project);

  function projectTicket<T extends Ticket>(ticket: T) {
    const source = ticket.assignment_source?.kind ?? 'local';
    const known = source === 'local';
    const assignees = known ? ticket.assignees : [];
    const mine = who.local !== null && assignees.includes(who.local);
    return { ...ticket, assignees, assignment: { source, known, stale: !known, mine } };
  }

  function filter(plan: Backlog, selected: string) {
    if (selected === 'me' && !who.local) throw new Problem('missingIdentity');
    const visible = (tasks: Backlog['urgent']) => tasks.map(projectTicket).filter(t =>
      selected === 'me' ? t.assignment.mine : t.assignment.known && !t.assignees.length);
    const urgent = visible(plan.urgent);
    const groups = plan.groups.map(group => ({ ...group, tickets: visible(group.tickets) }));
    return { revision: plan.revision, groups, urgent, immediate: urgent.map(t => t.id) };
  }
  return { identity: who, projectTicket, filter };
}

export type Assignment = ReturnType<ReturnType<typeof assignments>['projectTicket']>['assignment'];
export type Identity = ReturnType<typeof identity>;
