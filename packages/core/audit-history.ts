import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { Problem } from './errors.js';
import { git } from './git.js';
import type { Asset } from './inventory.js';

export type HistoryStatus = { repository: string; total: number; touched: number; attributed: number; partial: boolean };
export type Change = { commit: number; added?: number; deleted?: number; lines: [number, number][] };
const limit = { maxBuffer: 64 * 1024 * 1024 };
const oid = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;

// Keep the mapping local. The analyst receives one-based commit numbers scoped
// to this repository, counts and inclusive ranges in the reviewed source only.
export function auditHistory(root: string, module: string, revision: string) {
  const dir = join(root, module);
  if (realpathSync(dir) !== dir || !oid.test(revision)) throw new Problem('unsafePath');
  const shallow = git(dir, ['rev-parse', '--is-shallow-repository'], {});
  const log = git(dir, ['log', '--topo-order', '--diff-merges=first-parent', '--no-ext-diff', '--no-textconv',
    '--no-notes', '--no-show-signature', '--no-renames', '--format=%H', '--numstat', '-z', revision, '--'], limit);
  const commits: string[] = [];
  const numbers = new Map<string, number>();
  const byPath = new Map<string, Change[]>();
  let incomplete = !log || shallow === null;
  for (const row of (log ?? '').split('\0')) {
    if (!row) continue;
    if (oid.test(row)) {
      commits.push(row);
      numbers.set(row, commits.length);
      continue;
    }
    const match = /^\n?(\d+|-)\t(\d+|-)\t(.+)$/s.exec(row);
    if (!match || !commits.length) { incomplete = true; continue; }
    const path = match[3]!;
    const changes = byPath.get(path) ?? [];
    const counts = match[1] === '-' ? {} : { added: Number(match[1]), deleted: Number(match[2]) };
    changes.push({ commit: commits.length, ...counts, lines: [] });
    byPath.set(path, changes);
  }

  const touched = new Set<number>();
  const attributed = new Set<number>();
  const record = { repository: module || '.', revision, shallow: shallow?.trim() === 'true', commits };
  function status(): HistoryStatus {
    return { repository: record.repository, total: commits.length, touched: touched.size, attributed: attributed.size,
      partial: incomplete || record.shallow };
  }
  function inspect(file: Asset, text: string) {
    if (file.module !== module || file.excluded || !file.oid || realpathSync(dir) !== dir) throw new Problem('unsafePath');
    const path = file.path.slice(module ? module.length + 1 : 0);
    const changes = byPath.get(path) ?? [];
    const lookup = new Map(changes.map(change => [change.commit, change]));
    const lines = text ? text.split('\n').length - Number(text.endsWith('\n')) : 0;
    let counted = 0;
    if (lines && commits.length) {
      // Ignore author, filename and subject records, including names before renames.
      const blame = git(dir, ['blame', '--incremental', '--no-progress', '--no-textconv', revision, '--', path], limit);
      for (const row of (blame ?? '').split('\n')) {
        const match = /^([a-f0-9]+) \d+ (\d+) (\d+)$/.exec(row);
        if (!match) continue;
        const commit = numbers.get(match[1]!);
        if (!commit) continue;
        let change = lookup.get(commit);
        if (!change) {
          change = { commit, lines: [] };
          changes.push(change);
          lookup.set(commit, change);
        }
        const start = Number(match[2]), count = Number(match[3]);
        change.lines.push([start, start + count - 1]);
        counted += count;
        attributed.add(commit);
      }
    }
    for (const change of changes) touched.add(change.commit);
    const partial = counted !== lines || !changes.length;
    incomplete ||= partial;
    function span(firstLine: number, lastLine: number, first: boolean) {
      const current = changes.map(c => ({ ...c, lines: c.lines.filter(([a, b]) => a <= lastLine && b >= firstLine) }))
        .filter(c => first || c.lines.length);
      // Keep the full mapping locally even if one span would overwhelm a model request.
      const oversized = JSON.stringify(current).length > 32000;
      incomplete ||= oversized;
      return { repository: record.repository, firstLine, partial: status().partial, changes: oversized ? [] : current };
    }
    return { changes, partial, span };
  }
  return { record, status, inspect };
}
