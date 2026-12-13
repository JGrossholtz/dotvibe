import type { DatabaseSync } from 'node:sqlite';
import type { Backlog } from './backlog.js';
import { digest } from './board.js';
import { Problem } from './errors.js';
import { assignmentRepo, fetchAssignees } from './github-assignments.js';
import { readTicket, type Project, type Ticket } from './tickets.js';

const projectKey = (project: Project) => digest(JSON.stringify([project.repo, project.knowledge]));

function identity(db: DatabaseSync, project: Project) {
  db.exec('CREATE TABLE IF NOT EXISTS project_identity(project TEXT PRIMARY KEY, local TEXT, version INTEGER)');
  const key = projectKey(project);
  const row = db.prepare('SELECT local, version FROM project_identity WHERE project = ?').get(key);
  const local = row?.local == null ? null : String(row.local);
  db.exec(`CREATE TABLE IF NOT EXISTS github_assignments(
    project TEXT, binding TEXT, account TEXT, people TEXT, checked_at TEXT, failed INTEGER, PRIMARY KEY(project, binding))`);
  const last = db.prepare('SELECT account FROM github_assignments WHERE project = ? ORDER BY rowid DESC LIMIT 1').get(key);
  const github = last ? String(last.account) : null;
  const revision = digest(JSON.stringify([key, local, row?.version ?? 0, github]));
  return { local, github, revision };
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

export function assignments(db: DatabaseSync, project: Project, offline: boolean) {
  const who = identity(db, project);
  const scope = projectKey(project);
  const repositories = new Map<string | null, string | undefined>();

  function linked(ticket: Ticket) {
    const source = ticket.assignment_source;
    if (!source) return;
    const remote = ticket.source.remote;
    if (!repositories.has(remote)) repositories.set(remote, assignmentRepo(project.repo, remote));
    const repository = repositories.get(remote);
    const binding = digest(JSON.stringify([ticket.id, remote, repository, source.kind, source.number]));
    const row = repository ? db.prepare('SELECT * FROM github_assignments WHERE project = ? AND binding = ?')
      .get(scope, binding) : undefined;
    const revision = digest(JSON.stringify([who.revision, binding, row]));
    const assignees: string[] = row ? JSON.parse(String(row.people)) : [];
    const checked_at = row ? String(row.checked_at) : null;
    const stale_at = checked_at ? new Date(Date.parse(checked_at) + 300000).toISOString() : undefined;
    const stale = offline || !stale_at || !!row?.failed || who.github !== row?.account || Date.now() >= Date.parse(stale_at);
    return { binding, repository, revision, assignees, checked_at, stale_at, stale };
  }

  function projectTicket<T extends Ticket>(ticket: T) {
    const source = ticket.assignment_source?.kind ?? 'local';
    const link = linked(ticket);
    const known = !link || !!link.checked_at;
    const assignees = link ? link.assignees : ticket.assignees;
    const owner = link ? who.github : who.local;
    const mine = owner !== null && assignees.includes(owner);
    return { ...ticket, assignees, assignment: {
      source, known, stale: link?.stale ?? false, mine, checked_at: link?.checked_at, stale_at: link?.stale_at,
      repository: link?.repository, revision: link?.revision
    } };
  }

  function filter(plan: Backlog, selected: string) {
    if (selected === 'me' && !who.local && !who.github) throw new Problem('missingIdentity');
    const visible = (tasks: Backlog['urgent']) => tasks.map(projectTicket).filter(t =>
      selected === 'me' ? t.assignment.mine : t.assignment.known && !t.assignees.length);
    const urgent = visible(plan.urgent);
    const groups = plan.groups.map(group => ({ ...group, tickets: visible(group.tickets) }));
    return { revision: plan.revision, groups, urgent, immediate: urgent.map(t => t.id) };
  }
  return { identity: who, projectTicket, filter, linked };
}

export type Assignment = ReturnType<ReturnType<typeof assignments>['projectTicket']>['assignment'];
export type Identity = ReturnType<typeof identity>;

export async function refreshAssignments(db: DatabaseSync, project: Project, offline: boolean, id: string,
  key: string, revision: string) {
  const scope = projectKey(project);
  const fingerprint = digest(JSON.stringify(['refresh_assignments', scope, id, revision]));
  const saved = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(key);
  if (saved) {
    if (saved.fingerprint !== fingerprint) throw new Problem('requestConflict');
    return JSON.parse(String(saved.result));
  }
  const ticket = readTicket(project, id);
  const link = assignments(db, project, offline).linked(ticket);
  if (!link || link.revision !== revision) throw new Problem('concurrentEdit');
  if (offline || !link.repository) throw new Problem('assignmentUnavailable');
  const source = ticket.assignment_source!;
  const update = await fetchAssignees(link.repository, source.number, source.kind === 'github_pull_request')
    .catch(() => undefined);
  // A user may have changed accounts or edited the destination while gh was running.
  const current = readTicket(project, id);
  if (assignments(db, project, offline).linked(current)?.revision !== revision) throw new Problem('concurrentEdit');
  if (!update) {
    db.prepare('UPDATE github_assignments SET failed = 1 WHERE project = ? AND binding = ?').run(scope, link.binding);
    throw new Problem('assignmentUnavailable');
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('INSERT OR REPLACE INTO github_assignments VALUES (?, ?, ?, ?, ?, 0)')
      .run(scope, link.binding, update.account, JSON.stringify(update.assignees), update.checked_at);
    const { assignees, assignment } = assignments(db, project, offline).projectTicket(current);
    const result = { assignees, assignment };
    db.prepare('INSERT INTO commands VALUES (?, ?, ?)').run(key, fingerprint, JSON.stringify(result));
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
