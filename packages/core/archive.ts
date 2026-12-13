import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import { git } from './git.js';
import { fullId } from './revisions.js';
import { archivedDefinition } from './test-catalog.js';
import { exists, type Project, repository, utcTime, validId } from './tickets.js';
import { decode, readKnowledge } from './workflow.js';

type Archived = {
  prior_record: true; case: string; case_revision: number | string; run_id: string; result: 'PASS' | 'FAIL' | 'BLOCKED';
  actor: string; recorded_at: string; finished_at_utc: null; environment: Record<string, string>; release: string | null;
  source_repository: string; source_commit: string; knowledge_revision: string; evidence_ids: string[];
};

const id = (v: unknown): v is string => typeof v === 'string' && validId(v) && !sensitive(v);

// Earlier dotvibe builds saved a compact native record and independent case receipts beside a commit.
// Their inputs are incomplete for IF-05. Expose history only, even when the recorded outcome was PASS.
export function priorReports(project: Project) {
  const prior: Archived[] = [];
  const root = project.knowledge, repo = repository(project), folder = 'trace/commits/' + repo;
  if (!['trace', 'trace/commits', folder].every(f => exists(join(root, f), 'directory'))) return prior;
  for (const name of readdirSync(join(root, folder))) {
    const oid = name.slice(0, -5);
    if (!name.endsWith('.yaml') || !fullId(oid)) continue;
    const row = decode(readKnowledge(root, folder + '/' + name));
    if (row.repository !== repo || row.commit !== oid || row.code_revision !== oid
        || row.knowledge_revision !== oid || row.test_revision !== oid || !utcTime(row.recorded_at)) continue;
    const environment: Record<string, string> = {};
    for (const [k, v] of Object.entries(row.environment ?? {})) {
      if (['os', 'node', 'git', 'arch', 'npm', 'python'].includes(k) && typeof v === 'string'
          && /^[\w .-]{1,60}$/.test(v) && !sensitive(v)) environment[k] = v;
    }
    const shared = { source_repository: repo, source_commit: oid, knowledge_revision: oid,
      release: id(row.release) ? row.release : null, recorded_at: row.recorded_at, finished_at_utc: null, environment };
    const native = { case: row.test_id, case_revision: oid, run_id: row.run_id, actor: row.author,
      result: typeof row.result === 'string' ? row.result.split(' ')[0] : null, evidence_ids: [] };
    const reruns = Array.isArray(row.reruns) ? row.reruns : [];
    for (const entry of [...reruns.reverse(), row.agentic, native]) {
      if (!id(entry?.case) || !id(entry.run_id) || typeof entry.actor !== 'string'
          || !/^[\w][\w :.-]{0,119}$/.test(entry.actor) || sensitive(entry.actor)
          || (!Number.isSafeInteger(entry.case_revision) && entry.case_revision !== oid)
          || !['PASS', 'FAIL', 'BLOCKED'].includes(entry.result)) continue;
      prior.push({ ...shared, prior_record: true, case: entry.case, run_id: entry.run_id, result: entry.result,
        actor: entry.actor, case_revision: entry.case_revision,
        evidence_ids: Array.isArray(entry.evidence_ids) ? entry.evidence_ids.filter(id) : [] });
    }
  }
  return prior.sort((a, b) => Date.parse(b.recorded_at) - Date.parse(a.recorded_at));
}

export function priorTest(project: Project, test: string, run: string) {
  const entries = priorReports(project).filter(row => row.case === test && row.run_id === run);
  if (entries.length !== 1) throw new Problem('missingResult');
  const entry = entries[0]!;
  const embedded = project.knowledge === join(project.repo, '.vibe');
  const reachable = embedded && git(project.repo, ['merge-base', '--is-ancestor', entry.source_commit, 'HEAD']) !== null;
  const definition = reachable ? archivedDefinition(entry.knowledge_revision, project.repo, test) : null;
  return { ...entry, definition };
}
