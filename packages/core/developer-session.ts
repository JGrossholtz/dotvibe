import type { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual } from 'node:util';
import type { CheckResult } from './actions.js';
import { digest } from './board.js';
import { Problem } from './errors.js';
import type { Binding } from './sessions.js';
import type { Message } from './thread.js';
import type { Ticket } from './tickets.js';
import type { Turn } from './turns.js';

export type Implementation = {
  visit: string; context: string; group: string; mode: 'fresh' | 'resume'; policy: string;
  previous_run: string | null; request_digest: string; binding: string;
  check: Pick<CheckResult, 'run' | 'test' | 'exit_code' | 'candidate_revision' | 'verdict'> | null;
};

// A pasted failure, terminal output or imported message cannot authorize cross-visit reuse.
export function developerInput(db: DatabaseSync, ticket: Ticket, binding: Binding, policy: string,
  request: string, local: Message[], results: CheckResult[], prior: Turn[]) {
  const visit = ticket.visit_id!, group = binding.session_group;
  const entry = local.find(m => m.transition?.outcome === 'applied' && m.transition.next_visit === visit
    && m.transition.operation === 'advance')?.transition;
  let check: Implementation['check'] = null;
  if (ticket.stage === 'fix' || entry?.result === 'failed') {
    const evidence = entry?.check, latest = results[0];
    if (!latest || !evidence || entry?.from !== 'test' || entry.to !== ticket.stage || entry.result !== 'failed'
        || evidence.result !== 'FAIL' || evidence.exit_code === null || evidence.exit_code === 0) throw new Problem('checkRequired');
    if (!latest.current || latest.run !== evidence.run_id || latest.verdict !== evidence.result
        || latest.candidate_revision !== evidence.source_commit || latest.exit_code !== evidence.exit_code
        || entry.workflow_digest !== binding.profile_revision) throw new Problem('checkStale');
    const { run, test, exit_code, candidate_revision, verdict } = latest;
    check = { run, test, exit_code, candidate_revision, verdict };
  }
  const scope = JSON.stringify([binding.project, binding.ticket, binding.role, group]);
  const previous = db.prepare('SELECT binding, visit FROM native_sessions WHERE scope = ?').get(scope);
  const last = prior.find(turn => turn.implementation?.group === group && turn.workflow_digest === binding.profile_revision);
  const priorVisit = last?.implementation?.visit;
  const resume = !!previous && (previous.visit === visit || policy === 'resume_if_compatible');
  if (resume) {
    if (previous.visit !== visit && !check) throw new Problem('sessionConflict');
    const old: Binding = JSON.parse(String(previous.binding));
    binding.context_id = old.context_id;
    if (previous.visit !== priorVisit || last?.status !== 'completed' || !isDeepStrictEqual(binding, old)
        || last.implementation?.binding !== digest(JSON.stringify(old))) throw new Problem('sessionConflict');
  } else if (!previous && last && (priorVisit === visit || policy === 'resume_if_compatible')) {
    throw new Problem('sessionConflict');
  }
  const implementation: Implementation = {
    visit, context: binding.context_id, group, policy, mode: resume ? 'resume' : 'fresh',
    previous_run: resume ? last!.run_id : null, request_digest: digest(request), binding: digest(JSON.stringify(binding)), check
  };
  return { implementation, input: JSON.stringify({ ticket: ticket.id, stage: ticket.stage, request, check }) };
}
