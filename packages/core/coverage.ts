import { isDeepStrictEqual } from 'node:util';
import { priorReports } from './archive.js';
import { digest } from './board.js';
import { Problem } from './errors.js';
import { availableEvidence, results, type TestResult } from './results.js';
import { type Definition, testCatalog } from './test-catalog.js';
import { evidenceContext, type EvidenceContext } from './test-inputs.js';
import { type Project, validId } from './tickets.js';
import { indexHistory } from './trace.js';
import { worker } from './worker.js';
import { loadWorkflow } from './workflow.js';

export type CoverageQuery = { release?: string; requirement?: string };
type Decision = { id: string; actor: 'local:owner'; kind: 'approve' | 'exempt'; revision: string; reason: string };
type CheckState = 'not_run' | 'rerun_required' | 'fail' | 'blocked' | 'missing_evidence' | 'pass';
type Reason = 'contract_changed' | 'requirement_changed' | 'test_changed' | 'code_changed' | 'knowledge_changed'
  | 'prior_record' | 'incomplete_inputs' | 'expired' | 'unavailable' | 'conflicting_results';

export function checkStatus(test: Definition, reports: TestResult[], prior: ReturnType<typeof priorReports>,
  context: EvidenceContext, root: string, now: number) {
  const { candidate } = context;
  const { inputs, complete, revision } = context.bind(test);
  const reasons = new Set<Reason>();
  const last = reports[0];
  let status: CheckState = 'not_run';
  if (!complete) reasons.add('incomplete_inputs');
  if (last) {
    if (last.source_repository !== candidate.source_repository || last.source_commit !== candidate.source_commit
        || last.inputs.workspace !== inputs.workspace) reasons.add('code_changed');
    if (last.knowledge_revision !== candidate.knowledge_revision) reasons.add('knowledge_changed');
    if (last.inputs.test !== test.digest || last.case_revision !== test.revision) reasons.add('test_changed');
    if (!isDeepStrictEqual(last.inputs.contracts, inputs.contracts)) reasons.add('contract_changed');
    for (const prior of last.inputs.requirements) {
      const current = inputs.requirements.find(r => r.id === prior.id);
      if (!current || current.spec !== prior.spec || current.revision !== prior.revision
          || current.requirement !== prior.requirement) reasons.add('requirement_changed');
      if (current && current.contract !== prior.contract) reasons.add('contract_changed');
    }
    if (!reasons.size && last.input_digest !== revision) reasons.add('incomplete_inputs');
    if (reports.slice(1).some(r => Date.parse(r.finished_at_utc) === Date.parse(last.finished_at_utc)
        && r.result !== last.result)) reasons.add('conflicting_results');
    if (reasons.size) status = 'rerun_required';
    else {
      if (last.evidence.some(e => Date.parse(e.expires_at) <= now)) reasons.add('expired');
      else if (!availableEvidence(root, last, now)) reasons.add('unavailable');
      status = last.result === 'FAIL' ? 'fail' : last.result === 'BLOCKED' ? 'blocked' :
        reasons.size ? 'missing_evidence' : 'pass';
    }
  }
  if (!last && prior.length) {
    status = 'rerun_required';
    reasons.add('prior_record');
  }
  const history = reports.map(({ run_id, case_revision, finished_at_utc, source_repository, source_commit,
    knowledge_revision, release, result, actor, evidence }) => ({ run_id, case_revision, finished_at_utc,
    source_repository, source_commit, knowledge_revision, release, result, actor, evidence }));
  return { id: test.id, title: test.title, kind: test.kind, scope: test.scope, revision: test.revision,
    requirements: test.requirements, mandatory: test.mandatory, status, reasons: [...reasons], history: [...history, ...prior] };
}

type RowState = 'no_tests' | 'pending' | 'awaiting_approval' | 'validated' | 'exempt';
function summary(rows: { commits: unknown[]; tests: string[]; status: RowState }[]) {
  return { total: rows.length, linked: rows.filter(r => r.commits.length).length, covered: rows.filter(r => r.tests.length).length,
    validated: rows.filter(r => r.status === 'validated').length, exempt: rows.filter(r => r.status === 'exempt').length };
}

// Only the workflow engine supplies verified decisions. Read requests cannot provide approvals or exemptions.
export function evidenceFor(project: Project, home: string, query: CoverageQuery = {},
  decisions: readonly Decision[] = [], now = Date.now()) {
  const { release, requirement } = query;
  if (release !== undefined && !validId(release)) throw new Problem('invalidVersion');
  const current = evidenceContext(project);
  const { candidate, rules } = current;
  const selected = [...rules.values()].filter(r => r.active && (requirement === undefined || r.id === requirement));
  if (requirement !== undefined && !selected.length) throw new Problem('missingRequirements');
  const ids = new Set(selected.map(r => r.id));
  const root = worker(project, home).root;
  const flow = loadWorkflow(project);
  const approvals = flow.stages.some(s => s.gates.some(g => g.type === 'human_approval'));
  const { records, commits, context } = indexHistory(project, home);
  const incomplete = context.repositories.some(r => r.stale || r.shallow)
    || context.repositories[0]!.head !== candidate.source_commit;
  const runs = results(project).filter(r => !release || r.release === release);
  const receipts = new Map(runs.map(r => [r.run_id, r]));
  const prior = priorReports(project).filter(entry => {
    if (release && entry.release !== release) return false;
    // A Git note can point to the same run as a verified receipt. Keep independent attempts and disagreements.
    const run = receipts.get(entry.run_id);
    return !run || run.case !== entry.case || run.source_repository !== entry.source_repository
      || run.source_commit !== entry.source_commit || run.knowledge_revision !== entry.knowledge_revision
      || run.result !== entry.result || (entry.release !== null && entry.release !== run.release);
  });
  const tests = [...testCatalog(project).values()].filter(t => t.scope === 'task' && (!release || !t.release || t.release === release)
    && t.requirements.some(r => ids.has(r))).map(t =>
    checkStatus(t, runs.filter(r => r.case === t.id), prior.filter(r => r.case === t.id), current, root, now));

  const requirements = selected.map(rule => {
    const linked = commits.filter(c => c.links.some(l => l.id === rule.id))
      .map(c => ({ repository: c.repository, oid: c.oid }));
    const checks = tests.filter(t => t.requirements.includes(rule.id));
    const mandatory = checks.filter(t => t.mandatory);
    const blockers = new Set<string>();
    for (const check of mandatory) if (check.status !== 'pass') blockers.add(check.status);
    if (incomplete) blockers.add('incomplete_history');
    const review_revision = digest(JSON.stringify([candidate, current.workspace, release ?? null, rule, flow.digest,
      checks.map(c => [c.id, c.mandatory, c.status, c.history[0]])]));
    const decision = decisions.find(d => d.actor === 'local:owner' && d.revision === review_revision && d.reason.trim());
    let status: RowState;
    if (!checks.length) {
      status = !incomplete && decision?.kind === 'exempt' ? 'exempt' : 'no_tests';
      if (status === 'no_tests') blockers.add('no_tests');
    } else {
      if (!mandatory.length && !checks.some(c => c.status === 'pass')) blockers.add('no_pass');
      if (blockers.size) status = 'pending';
      else if (approvals && decision?.kind !== 'approve') {
        status = 'awaiting_approval';
        blockers.add(status);
      } else status = 'validated';
    }
    return { id: rule.id, spec: rule.spec, revision: rule.revision, title: records.get(rule.id)!.title,
      commits: linked, tests: checks.map(c => c.id), status, blockers: [...blockers], review_revision,
      decision: status === 'exempt' || status === 'validated' ? decision ?? null : null };
  });
  const specs = [...records.values()].filter(r => r.kind === 'spec' && !r.missing).flatMap(spec => {
    const rows = requirements.filter(r => {
      let parent: string | null = r.spec;
      while (parent && parent !== spec.id) parent = records.get(parent)?.parent ?? null;
      return !!parent;
    });
    return rows.length ? [{ id: spec.id, title: spec.title, summary: summary(rows), requirements: rows.map(r => r.id) }] : [];
  });
  return { candidate, release: release ?? null, ...context, summary: summary(requirements), specs, requirements, tests };
}
