import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { digest } from './board.js';
import { Problem } from './errors.js';
import { commonDir, git } from './git.js';
import { validPath, type MarkerKind } from './markers.js';
import { specifications } from './requirements.js';
import type { Project } from './tickets.js';

// Share reservations across a worker's worktrees, including canceled proposals.
// Git history also reserves retired numbers after a fresh clone or a rebuilt database.
export function markerBook(db: DatabaseSync, project: Project, extra: Iterable<string> = []) {
  const scope = digest(commonDir(project.repo));
  const high = { SPEC: 0, REQ: 0 };
  function scan(raw: string) {
    for (const match of raw.matchAll(/\b(SPEC|REQ)-(\d{4,})(?=-|\b)/g)) {
      const kind = match[1] as MarkerKind;
      high[kind] = Math.max(high[kind], Number(match[2]));
    }
  }
  for (const repo of new Set([project.repo, ...(project.storage === 'external-git' ? [join(project.knowledge,'..')] : [])])) {
    const history = git(repo, ['log','--all','--no-ext-diff','--no-textconv','--format=', '-U0',
      '-G(SPEC|REQ)-[0-9]{4,}', '--', '.vibe/docs/specs'], {maxBuffer: 32 * 1024 * 1024});
    if (history === null) throw new Problem('inventoryRead');
    scan(history);
  }
  for (const doc of specifications(project.knowledge)) scan(doc.raw);
  for (const raw of extra) scan(raw);
  db.exec(`CREATE TABLE IF NOT EXISTS marker_numbers (
    scope TEXT, kind TEXT, identity TEXT, number INTEGER,
    PRIMARY KEY (scope,kind,identity), UNIQUE (scope,kind,number))`);
  const reserve = db.prepare(`INSERT INTO marker_numbers(scope,kind,identity,number)
    VALUES (?,?,?,max(?,coalesce((SELECT max(number) FROM marker_numbers WHERE scope=? AND kind=?),0))+1)
    ON CONFLICT(scope,kind,identity) DO UPDATE SET identity=excluded.identity RETURNING number`);
  return (kind: MarkerKind, path: string, identity: string) => {
    if (!validPath(kind, path) || !identity || !Number.isSafeInteger(high[kind] + 1)) throw new Problem('invalidChange');
    const n = reserve.get(scope, kind, digest(identity), high[kind], scope, kind)!.number;
    if (!Number.isSafeInteger(n)) throw new Problem('invalidChange');
    return kind + '-' + String(n).padStart(4,'0') + '-' + path;
  };
}
export type MarkerBook = ReturnType<typeof markerBook>;
