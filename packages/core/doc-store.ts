import { randomUUID } from 'node:crypto';
import { linkSync, mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { stringify } from 'yaml';
import { digest } from './board.js';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import { exists, type Project, readTicket } from './tickets.js';
import { decode, readKnowledge } from './workflow.js';

export function changeStore(db: DatabaseSync, project: Project, ticket: string) {
  readTicket(project, ticket);
  const scope = digest(JSON.stringify([project.repo, project.knowledge, ticket]));
  const prefix = 'tickets/' + ticket + '/changes';
  const dir = join(project.knowledge, prefix);
  db.exec(`CREATE TABLE IF NOT EXISTS document_exports(
    scope TEXT, name TEXT, checksum TEXT NOT NULL, pending TEXT, PRIMARY KEY(scope, name))`);

  // A retry can complete a pending export, but cannot overwrite an intervening edit.
  function flush() {
    const rows = db.prepare('SELECT * FROM document_exports WHERE scope = ? AND pending IS NOT NULL').all(scope);
    for (const row of rows) {
      if (!exists(dir, 'directory')) mkdirSync(dir);
      const name = String(row.name);
      const file = join(dir, name);
      if (!exists(file, 'file')) {
        const tmp = join(dir, '.' + randomUUID() + '.tmp');
        writeFileSync(tmp, String(row.pending), { flag: 'wx', mode: 0o600, flush: true });
        try { linkSync(tmp, file); } finally { unlinkSync(tmp); }
      }
      if (digest(readKnowledge(project.knowledge, prefix + '/' + name)) !== row.checksum) {
        throw new Problem('changedProposal');
      }
      db.prepare('UPDATE document_exports SET pending = NULL WHERE scope = ? AND name = ?').run(scope, name);
    }
  }

  flush();
  function retired(id: string, retire = false) {
    db.exec('CREATE TABLE IF NOT EXISTS retired_document_changes(scope TEXT, id TEXT, PRIMARY KEY(scope, id))');
    if (retire) db.prepare('INSERT OR IGNORE INTO retired_document_changes VALUES(?, ?)').run(scope, id);
    return !!db.prepare('SELECT 1 FROM retired_document_changes WHERE scope = ? AND id = ?').get(scope, id);
  }

  function files() {
    const local = new Map(db.prepare('SELECT name, checksum FROM document_exports WHERE scope = ?')
      .all(scope).map(row => [String(row.name), String(row.checksum)]));
    const names = exists(dir, 'directory') ? readdirSync(dir).filter(name => /^doc-[a-f0-9-]+(?:\.decision)?\.yaml$/.test(name)) : [];
    const result = names.sort().map(name => {
      const raw = readKnowledge(project.knowledge, prefix + '/' + name);
      const expected = local.get(name);
      if (expected && digest(raw) !== expected) throw new Problem('changedProposal');
      local.delete(name);
      return { name, verified: !!expected, data: decode(raw) };
    });
    if (local.size) throw new Problem('changedProposal');
    return result;
  }

  function save(key: string, fingerprint: string, name: string, data: object, receipt: object) {
    const bytes = stringify(data, { aliasDuplicateObjects: false, lineWidth: 0 });
    if (sensitive(bytes)) throw new Problem('privateInput');
    if (exists(dir, 'directory') && exists(join(dir, name), 'file')) throw new Problem('changedProposal');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('INSERT INTO document_exports VALUES(?, ?, ?, ?)').run(scope, name, digest(bytes), bytes);
      db.prepare('INSERT INTO commands VALUES(?, ?, ?)').run(key, fingerprint, JSON.stringify(receipt));
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    flush();
    return receipt;
  }
  return { files, save, scope, retired };
}
