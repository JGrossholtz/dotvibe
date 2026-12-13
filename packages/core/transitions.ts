import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import text from '../../locales/en-US.json' with { type: 'json' };
import { latestCheck } from './actions.js';
import { digest } from './board.js';
import { knowledgeDigest } from './clarification.js';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import { fingerprint } from './fingerprint.js';
import { cliAuthor, type Message, type thread } from './thread.js';
import { type Project, validId } from './tickets.js';
import { pinnedWorkflow } from './workflow.js';
import { withWorkspace } from './worktrees.js';

type Owner = { root: string; id: string };
type Timeline = ReturnType<typeof thread>;
type Reason = 'humanRequired' | 'checkRequired' | 'checkMismatch' | 'checkStale' | 'exitUnavailable'
  | 'transitionChanged' | 'transitionBusy' | 'transitionLimit' | 'gatePending';
type Evidence = { id: string; sha256: string; exit_code?: number | null };
export type Attempt = {
  outcome: 'applied' | 'blocked' | 'duplicate'; code?: Reason; original?: string;
  worker: string; from: string; result: string; to: string | null; next_visit: string | null;
  workflow_revision: string; workflow_digest: string; candidate_revision: string; knowledge_revision: string;
  workspace_digest: string; evidence: Evidence[];
};

function inspect(db: DatabaseSync, project: Project, owner: Owner, id: string, timeline: Timeline) {
  return withWorkspace(project, id, owner.root, 'inspect', (workspace, record, _, worktree) => {
    const { ticket, body, raw } = record;
    if (ticket.workflow !== 'standard-sdd' || !ticket.visit_id || !ticket.context_id
        || ticket.selected_worker !== owner.id || digest(raw) !== timeline.snapshot.revision) {
      throw new Problem('reviewChanged');
    }
    const flow = pinnedWorkflow(project, ticket);
    const stage = flow.stages.find(s => s.id === ticket.stage);
    if (!stage) throw new Problem('workflowSnapshot');
    const state = fingerprint(workspace);
    const busy = !!(ticket.pending_question || timeline.snapshot.pending_exports || timeline.snapshot.queued.length
      || ticket.status === 'working' || db.prepare('SELECT 1 FROM action_runs WHERE worktree = ? AND result IS NULL').get(worktree));
    const check = !busy && stage.action === 'project.checks'
      ? latestCheck(db, project, owner.id, ticket, body, workspace, state, flow.digest, { worktree, raw })[0] ?? null : null;
    const inputs = {
      worker: owner.id, workflow_revision: flow.revision, workflow_digest: flow.digest,
      candidate_revision: state.candidate, knowledge_revision: knowledgeDigest(project, ticket, body),
      workspace_digest: digest(JSON.stringify(state))
    };
    const attempts = timeline.confirmed().filter((m): m is Message & { transition: Attempt } =>
      m.kind === 'transition' && !!m.transition);
    const revision = digest(JSON.stringify([timeline.scope, raw, worktree, inputs, busy, check]));
    const view = { ticket: id, stage: stage.id, status: ticket.status, visit_id: ticket.visit_id,
      revision, ...inputs, transitions: stage.transitions, check, busy, attempts };
    return { view, inputs, stage, flow };
  });
}

export function transitionView(db: DatabaseSync, project: Project, owner: Owner, id: string, timeline: Timeline) {
  return inspect(db, project, owner, id, timeline).view;
}

export function proposeTransition(db: DatabaseSync, project: Project, owner: Owner, id: string, timeline: Timeline,
  author: string, key: string, expected: string, data: Record<string, unknown>) {
  const { result, run_id } = data;
  if (typeof result !== 'string' || !validId(result) || result.length > 80 || sensitive(result)
      || (run_id !== undefined && (typeof run_id !== 'string' || !/^run-[\w-]{1,100}$/.test(run_id) || sensitive(run_id)))
      || Object.keys(data).some(k => k !== 'run_id' && k !== 'result')) throw new Problem('invalidRequest');
  return timeline.recordAttempt(author, key, { result, run_id }, () => {
    const { view, inputs, stage, flow } = inspect(db, project, owner, id, timeline);
    const { attempts, check } = view;
    const run = run_id ?? check?.run ?? 'run-' + randomUUID();
    const previous = attempts.find(m => m.run_id === run && m.transition.outcome === 'applied');
    if (previous && previous.transition.result === result) {
      const transition: Attempt = { ...previous.transition, outcome: 'duplicate', original: previous.id };
      return { run, transition, text: text['transition.duplicate'] + ' · ' + previous.id };
    }
    const evidence: Evidence[] = check && check.run === run
      ? [{ id: run, sha256: digest(JSON.stringify(check)), exit_code: check.exit_code }] : [];
    const attempt = { ...inputs, from: stage.id, result, evidence };
    function block(code: Reason) {
      const transition: Attempt = { ...attempt, outcome: 'blocked', code, to: null, next_visit: null };
      return { run, transition, text: text['transition.blocked'] + ' · ' + result + ' · ' + text[`transition.${code}`] };
    }
    if (previous) return block('checkMismatch');
    if (expected !== view.revision) return block('transitionChanged');
    if (view.busy) return block('transitionBusy');
    if (author === cliAuthor && (stage.mode === 'gate' || stage.gates.some(g => g.type === 'human_approval'))) {
      return block('humanRequired');
    }
    const target = Object.hasOwn(stage.transitions, result) && flow.stages.find(s => s.id === stage.transitions[result]);
    if (!target) return block('exitUnavailable');
    if (stage.mode !== 'action' || stage.action !== 'project.checks'
        || stage.gates.some(g => g.type !== 'required_test_results')) return block('gatePending');
    if (!check || check.run !== run) return block('checkRequired');
    if (!check.current || view.status !== 'queued') return block('checkStale');
    if (check.verdict !== (result === 'passed' ? 'PASS' : result === 'failed' ? 'FAIL' : '')) return block('checkMismatch');
    if (target.mode === 'terminal' || ['merge', 'validation', 'deploy'].includes(target.id)) return block('gatePending');

    // The intake-to-Spec move opened the first visit before any completion was submitted.
    const moves = attempts.filter(m => m.transition.outcome === 'applied');
    const priorVisits = moves.filter(m => m.transition.from === target.id).length + Number(stage.id === target.id);
    const limits = flow.retry_policy;
    if (priorVisits >= (limits?.max_attempts_per_stage ?? 1)
        || (limits && moves.length + 1 >= limits.max_total_transitions)) return block('transitionLimit');
    const next_visit = 'visit-' + randomUUID();
    const transition: Attempt = { ...attempt, outcome: 'applied', to: target.id, next_visit };
    const fields = {
      stage: target.id, status: target.mode === 'action' ? 'queued' : target.mode === 'manual' ? 'manual' : 'awaiting_review',
      visit_id: next_visit, context_id: 'ctx-' + randomUUID(), pending_question: null
    };
    return { run, transition, fields, text: text['transition.applied'] + ' · ' + stage.id + ' → ' + target.id + ' · ' + result };
  });
}
