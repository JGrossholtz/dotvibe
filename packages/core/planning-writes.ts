import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { digest } from './board.js';
import { Problem } from './errors.js';
import { exists, type Project, validId, writeAtomic } from './tickets.js';

export type Change = {
  kind: 'version' | 'backlog' | 'ticket'; id: string; before: string | null; after: string;
};

function location(project: Project, change: Change) {
  if (!validId(change.id)) throw new Problem('invalidId');
  const folder = change.kind === 'version' ? 'releases' : change.kind === 'ticket' ? 'tickets' : 'planning';
  const base = join(project.knowledge, folder);
  if (!exists(base, 'directory')) {
    if (change.kind === 'ticket') throw new Problem('missingTicket');
    mkdirSync(base);
  }
  if (change.kind === 'ticket') {
    const dir = join(base, change.id);
    if (!exists(dir, 'directory') && change.before !== null) throw new Problem('missingTicket');
    return join(dir, 'ticket.md');
  }
  return join(base, change.kind === 'version' ? change.id + '.yaml' : 'backlog.yaml');
}

const scope = (project: Project) => digest(JSON.stringify([project.repo, project.knowledge]));

// A process can die between two renames. Only replay this worker's prepared bytes
// and only while every path still matches its expected old or new contents.
export function recoverPlan(db: DatabaseSync, project: Project) {
  db.exec('CREATE TABLE IF NOT EXISTS planning_intent(scope TEXT PRIMARY KEY, id TEXT UNIQUE, fingerprint TEXT, files TEXT, receipt TEXT)');
  const pending = db.prepare('SELECT * FROM planning_intent WHERE scope = ?').get(scope(project));
  if (!pending) return;
  const changes: Change[] = JSON.parse(String(pending.files));
  const writes = changes.map(change => {
    const file = location(project, change);
    const current = exists(file, 'file') ? readFileSync(file, 'utf8') : null;
    if (current === change.after) return;
    if (current !== change.before) throw new Problem('uncertainCommand');
    return { file, change };
  });
  for (const write of writes) {
    if (!write) continue;
    const { file, change } = write;
    if ((exists(file, 'file') ? readFileSync(file, 'utf8') : null) !== change.before) {
      throw new Problem('uncertainCommand');
    }
    if (change.kind === 'ticket' && change.before === null && !exists(dirname(file), 'directory')) mkdirSync(dirname(file));
    writeAtomic(file, change.after);
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('INSERT INTO commands(id, fingerprint, result) VALUES(?, ?, ?)')
      .run(pending.id!, pending.fingerprint!, pending.receipt!);
    db.prepare('DELETE FROM planning_intent WHERE scope = ?').run(scope(project));
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function savePlan(db: DatabaseSync, project: Project, key: string, fingerprint: string,
  changes: Change[], receipt: object) {
  db.prepare('INSERT INTO planning_intent(scope, id, fingerprint, files, receipt) VALUES(?, ?, ?, ?, ?)')
    .run(scope(project), key, fingerprint, JSON.stringify(changes), JSON.stringify(receipt));
  recoverPlan(db, project);
  return receipt;
}
