import { Problem } from './errors.js';
import { validPath } from './markers.js';
type Observation = { id: number; observation: string };
type Draft = { id: number; area: string; outcome: string; path?: string };
type Outcome = Omit<Draft, 'id'> & { ids: number[] };
export type Consolidation = { done: number; total: number; requirements: number; rejected: number };

function groups<T>(rows: T[]) {
  const batches: T[][] = [];
  let size = 0;
  for (const row of rows) {
    const length = JSON.stringify(row).length;
    if (!batches.length || batches.at(-1)!.length >= 48 || size + length > 24000) {
      batches.push([]);
      size = 0;
    }
    batches.at(-1)!.push(row);
    size += length;
  }
  return batches;
}

// Provider IDs are scoped to one request. Only local code can expand them back to
// observations or assign a marker. Retain rejected lines as counts, never as claims.
export async function consolidate(input: Observation[], ask: (batch: (Observation | Draft)[]) => Promise<string>,
  update: (progress: Consolidation) => void) {
  const first = groups(input);
  const progress = { done: 0, total: first.length, requirements: 0, rejected: 0 };
  update(progress);
  async function pass(batches: (Observation | Draft)[][], drafts?: Outcome[]) {
    const merged = new Map<string, Outcome>();
    for (const batch of batches) {
      const known = new Set(batch.map(row => row.id));
      for (const line of (await ask(batch)).split(/\r?\n/)) {
        if (!line.trim()) continue;
        const [refs, area, outcome, path, extra] = line.split('|').map(v => v.trim());
        const ids = refs?.split(',').map(s => /^[1-9]\d*$/.test(s.trim()) ? Number(s) : 0);
        if (!area || !outcome || extra !== undefined || (path !== undefined && !validPath('REQ', path)) || !ids || ids.some(id => !known.has(id))
            || area.length > 100 || outcome.length > 1000 || /[\[\]<>\u0000-\u001f]/.test(area + outcome)) {
          progress.rejected++;
          continue;
        }
        const key = outcome.toLowerCase().replace(/\s+/g, ' ').replace(/[.]$/, '');
        const inherited = drafts && new Set(ids.map(id => drafts[id - 1]!.path));
        const name = path ?? (inherited?.size === 1 ? [...inherited][0] : undefined);
        const row: Outcome = merged.get(key) ?? { area, outcome, ids: [] };
        if (name && !row.path) row.path = name;
        const origins = drafts ? ids.flatMap(id => drafts[id - 1]!.ids) : ids;
        row.ids = [...new Set([...row.ids, ...origins])];
        merged.set(key, row);
      }
      progress.done++;
      progress.requirements = merged.size;
      update(progress);
    }
    return [...merged.values()].sort((a, b) => a.area.localeCompare(b.area, 'en') || a.outcome.localeCompare(b.outcome, 'en'));
  }
  const drafts = await pass(first);
  if (first.length <= 1 || drafts.length <= 1) return drafts;
  // Bring related outcomes from different reading batches together without
  // squeezing the entire project through a single response.
  const second = groups(drafts.map(({ area, outcome, path }, i) => ({ id: i + 1, area, outcome, ...(path && {path}) })));
  progress.total += second.length;
  update(progress);
  const results = await pass(second, drafts);
  if (!results.length) throw new Problem('outlineInvalid');
  return results;
}
