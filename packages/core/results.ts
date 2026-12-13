import { randomUUID } from 'node:crypto';
import { linkSync, mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { stringify } from 'yaml';
import { priorReports, priorTest } from './archive.js';
import { digest } from './board.js';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import { fullId } from './revisions.js';
import { definition, type Definition, inputDigest } from './test-catalog.js';
import { evidenceContext, type Inputs } from './test-inputs.js';
import { exists, type Project, utcTime, validId } from './tickets.js';
import { decode, readKnowledge } from './workflow.js';
import { privateDirectory, worker } from './worker.js';

type Evidence = { id: string; size: number; sha256: string; expires_at: string };
export type TestResult = {
  schema_version: 1; run_id: string; case: string; case_revision: string | number; release: string | null;
  actor: string; environment: { os: string; arch: string; node: string }; started_at_utc: string; finished_at_utc: string;
  source_repository: string; source_commit: string; knowledge_revision: string; requirements: string[];
  spec_revisions: Record<string, number>; definition: Definition; inputs: Inputs; input_digest: string;
  result: 'PASS' | 'FAIL' | 'BLOCKED'; evidence: Evidence[]; report_digest: string;
};

const invalid = () => new Problem('invalidResult');
function safeId(id: unknown): id is string {
  return typeof id === 'string' && validId(id) && id.length <= 120 && !sensitive(id);
}

function resultsFolder(root: string, create = false) {
  let dir = root;
  for (const part of ['trace', 'results']) {
    dir = join(dir, part);
    if (!exists(dir, 'directory')) {
      if (!create) return;
      mkdirSync(dir);
    }
  }
  return dir;
}

export function prepareTest(project: Project, home: string, id: string, run: string, version?: string) {
  if (!safeId(run) || (version !== undefined && !safeId(version))) throw invalid();
  if (priorReports(project).some(r => r.run_id === run)) throw new Problem('resultConflict');
  const test = definition(project, id);
  const context = evidenceContext(project), binding = context.bind(test);
  if (!binding.complete || (version && test.release && version !== test.release)) throw invalid();
  const owner = worker(project, home);
  const prior = resultsFolder(project.knowledge);
  const folder = join(owner.root, 'runs');
  privateDirectory(folder);
  const dir = join(folder, run);
  if (exists(dir, 'directory') || (prior && exists(join(prior, run + '.yaml'), 'file'))) throw new Problem('resultConflict');
  const draft = {
    schema_version: 1, run_id: run, case: id, case_revision: test.revision, release: version ?? test.release,
    actor: owner.id, environment: { os: process.platform, arch: process.arch, node: process.versions.node },
    ...context.candidate, requirements: test.requirements, spec_revisions: binding.spec_revisions,
    input_digest: binding.revision, started_at_utc: new Date().toISOString(), finished_at_utc: null,
    observations: [{ expected: null, actual: null, evidence_ids: [] }], evidence: [], result: 'NOT RUN', blockers: []
  };
  mkdirSync(dir, { mode: 0o700 });
  writeFileSync(join(dir, 'result.yaml'), stringify(draft), { mode: 0o600, flag: 'wx', flush: true });
  return draft;
}

function readReport(root: string, run: string) {
  const raw = readKnowledge(root, 'runs/' + run + '/result.yaml');
  return { data: decode(raw), checksum: digest(raw) };
}

function proofs(root: string, run: string, report: Record<string, unknown>, now: number) {
  const { observations, evidence } = report;
  if (!Array.isArray(observations) || !observations.length || !Array.isArray(evidence)) throw invalid();
  const ids = new Set<string>();
  for (const row of observations) {
    if (typeof row?.expected !== 'string' || !row.expected.trim() || typeof row.actual !== 'string' || !row.actual.trim()
        || !Array.isArray(row.evidence_ids) || !row.evidence_ids.length) throw invalid();
    for (const id of row.evidence_ids) ids.add(id);
  }
  const verified: Evidence[] = [];
  for (const proof of evidence) {
    const { id, file, size, sha256, expires_at } = proof ?? {};
    if (!safeId(id) || !ids.delete(id) || typeof file !== 'string' || !/^[\w-][\w.-]*$/.test(file)
        || file === 'result.yaml' || !Number.isSafeInteger(size) || size < 1 || !utcTime(expires_at)
        || Date.parse(expires_at) <= now || typeof sha256 !== 'string'
        || inputDigest(root, 'runs/' + run + '/' + file, size) !== sha256) throw invalid();
    verified.push({ id, size, sha256, expires_at });
  }
  if (ids.size || !verified.length) throw invalid();
  return verified;
}

export function availableEvidence(root: string, row: TestResult, now: number) {
  try {
    const { data, checksum } = readReport(root, row.run_id);
    return checksum === row.report_digest && data.result === row.result && data.actor === row.actor
      && data.case === row.case && data.run_id === row.run_id && data.input_digest === row.input_digest
      && data.finished_at_utc === row.finished_at_utc && data.release === row.release
      && isDeepStrictEqual(proofs(root, row.run_id, data, now), row.evidence);
  } catch {
    return false;
  }
}

function readResult(root: string, run: string) {
  const row = decode(readKnowledge(root, 'trace/results/' + run + '.yaml'));
  const { receipt_digest, ...record } = row;
  if (receipt_digest !== digest(JSON.stringify(record)) || record.schema_version !== 1 || record.run_id !== run
      || !safeId(record.case) || !utcTime(record.finished_at_utc) || !Array.isArray(record.requirements)
      || !Array.isArray(record.evidence) || !record.inputs || !record.definition) throw invalid();
  return row as unknown as TestResult & { receipt_digest: string };
}

export function results(project: Project) {
  const dir = resultsFolder(project.knowledge);
  if (!dir) return [];
  return readdirSync(dir).filter(name => name.endsWith('.yaml')).map(name => {
    const run = name.slice(0, -5);
    if (!safeId(run)) throw invalid();
    return readResult(project.knowledge, run);
  }).sort((a, b) => Date.parse(b.finished_at_utc) - Date.parse(a.finished_at_utc));
}

export function historicalTest(project: Project, id: string, run: string) {
  const dir = resultsFolder(project.knowledge);
  if (!safeId(run)) throw new Problem('missingResult');
  if (!dir || !exists(join(dir, run + '.yaml'), 'file')) return priorTest(project, id, run);
  const saved = readResult(project.knowledge, run);
  if (saved.case !== id) throw new Problem('missingResult');
  return saved;
}

export function recordTest(project: Project, home: string, id: string, run: string) {
  if (!safeId(run)) throw invalid();
  const owner = worker(project, home);
  const { data, checksum } = readReport(owner.root, run);
  const previous = resultsFolder(project.knowledge);
  if (previous && exists(join(previous, run + '.yaml'), 'file')) {
    const prior = readResult(project.knowledge, run);
    if (prior.case !== id || prior.report_digest !== checksum) throw new Problem('resultConflict');
    return prior;
  }
  const { result, started_at_utc, finished_at_utc, release } = data;
  if (data.schema_version !== 1 || data.actor !== owner.id || data.run_id !== run || data.case !== id
      || typeof data.source_commit !== 'string' || !fullId(data.source_commit)
      || (result !== 'PASS' && result !== 'FAIL' && result !== 'BLOCKED')
      || !utcTime(started_at_utc) || !utcTime(finished_at_utc) || Date.parse(finished_at_utc) < Date.parse(started_at_utc)
      || Date.parse(finished_at_utc) > Date.now() || (release !== null && !safeId(release))) throw invalid();
  const test = definition(project, id);
  const context = evidenceContext(project), binding = context.bind(test);
  if (!binding.complete || (test.release && release !== test.release) || data.case_revision !== test.revision
      || data.input_digest !== binding.revision || !isDeepStrictEqual(data.requirements, test.requirements)
      || !isDeepStrictEqual(data.spec_revisions, { ...binding.spec_revisions })
      || Object.entries(context.candidate).some(([k, v]) => data[k] !== v)) throw new Problem('staleResult');
  const environment = { os: process.platform, arch: process.arch, node: process.versions.node };
  if (!isDeepStrictEqual(data.environment, environment)) throw new Problem('staleResult');
  const record: TestResult = {
    schema_version: 1, run_id: run, case: id, case_revision: test.revision, release,
    actor: owner.id, environment, started_at_utc, finished_at_utc, ...context.candidate,
    requirements: test.requirements, spec_revisions: binding.spec_revisions, definition: test,
    inputs: binding.inputs, input_digest: binding.revision, result, report_digest: checksum,
    evidence: proofs(owner.root, run, data, Date.now())
  };
  const saved = { ...record, receipt_digest: digest(JSON.stringify(record)) };
  const raw = stringify(saved, { aliasDuplicateObjects: false });
  if (sensitive(raw)) throw invalid();
  const dir = resultsFolder(project.knowledge, true)!;
  const temp = join(dir, '.' + randomUUID() + '.tmp');
  writeFileSync(temp, raw, { flag: 'wx', mode: 0o600, flush: true });
  try {
    linkSync(temp, join(dir, run + '.yaml'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new Problem('resultConflict');
    throw error;
  } finally { unlinkSync(temp); }
  return saved;
}
