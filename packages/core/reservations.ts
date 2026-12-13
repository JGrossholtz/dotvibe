import type { DatabaseSync } from 'node:sqlite';

// A paused workspace remains exclusive while the worker can still serve another ticket.
export function reservations(db: DatabaseSync) {
  const active = db.prepare(`SELECT worktree, scope, request FROM action_runs WHERE result IS NULL`).all();
  const slots = active.filter(row => row.scope !== 'takeover:' + row.worktree
    || JSON.parse(String(row.request)).native).length;
  return { slots, holds: (worktree: string) => active.some(row => row.worktree === worktree) };
}

export function lastTakeover(db: DatabaseSync, worktree: string) {
  return db.prepare('SELECT revision FROM action_runs WHERE scope = ? ORDER BY rowid DESC LIMIT 1')
    .get('takeover:' + worktree)?.revision ?? null;
}
