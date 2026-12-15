import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import text from '../../locales/en-US.json' with { type: 'json' };
import { latestCheck, type ProjectCheck } from './actions.js';
import { digest } from './board.js';
import { candidateApproval, localCandidate, recommendation, type Approval, type Recommendation } from './candidate.js';
import { knowledgeDigest } from './clarification.js';
import { sensitive } from './codex.js';
import { lastTakeover } from './reservations.js';
import { Problem } from './errors.js';
import { fingerprint } from './fingerprint.js';
import { git } from './git.js';
import { canComplete, checkpoint, mergeExit, routeLimit } from './graph-routes.js';
import type { Integration } from './integration.js';
import { specification } from './specification.js';
import type { Turn } from './turns.js';
import { cliAuthor, viewerAuthor, type Message, type thread } from './thread.js';
import { type Project, validId } from './tickets.js';
import { pinnedWorkflow, type Workflow } from './workflow.js';
import { withWorkspace } from './worktrees.js';

type Owner = { root: string; id: string };
type Timeline = ReturnType<typeof thread>;
type ListTurns = (project: Project, ticket: string) => Turn[];
type Reason = 'reasonRequired' | 'humanRequired' | 'checkRequired' | 'checkMismatch' | 'checkStale' | 'exitUnavailable'
  | 'interventionPending' | 'transitionChanged' | 'transitionBusy' | 'transitionLimit' | 'gatePending';
type Evidence = { id: string; sha256: string; kind?: 'workflow'; exit_code?: number | null };
export type Attempt = {
  operation: 'advance' | 'pause' | 'resume' | 'migrate'; previous_status: string; reason?: string;
  outcome: 'applied' | 'blocked' | 'duplicate'; code?: Reason; original?: string;
  worker: string; from: string; result: string; to: string | null; next_visit: string | null;
  workflow_revision: string; workflow_digest: string; candidate_revision: string; knowledge_revision: string;
  workspace_digest: string; evidence: Evidence[]; check?: ProjectCheck;
  workflow_change?: import('./workflow-migration.js').WorkflowChange;
  migration?: { origin: import('./tickets.js').TrialOrigin; recheck: string[]; pending_question: string | null; queued: string[] };
  review?: Recommendation; approval?: Approval; integration?: Integration;
};

// Intake already opened one visit. A diversion needs a transition into Trial and another back into Spec.
export function withinLimits(flow: Workflow, messages: Message[], current: string, target: string, steps = 1) {
  const moves = messages.flatMap(m => m.kind === 'transition' && m.transition?.outcome === 'applied'
    && ['advance', 'migrate'].includes(m.transition.operation) ? [m.transition] : []);
  const visits = moves.filter(m => m.from === target).length + Number(current === target);
  return !routeLimit(flow.retry_policy, visits, 1 + moves.length + steps);
}

function inspect(db: DatabaseSync, project: Project, owner: Owner, id: string, timeline: Timeline, list: ListTurns) {
  const local = timeline.confirmed();
  const decided = local.some(m => m.kind === 'decision' && m.visit_id === timeline.snapshot.visit_id
    && m.decision?.scope === 'specification');
  const decision = decided ? specification(db, project, id, owner, timeline, list(project, id)).approval : null;
  const approval = decision?.current ? { id: decision.id, revision: decision.revision } : null;
  return withWorkspace(project, id, owner.root, 'history', (workspace, record, _, worktree) => {
    const { ticket, body, raw } = record;
    if (ticket.workflow !== 'standard-sdd' || !ticket.visit_id || !ticket.context_id
        || ticket.selected_worker !== owner.id || digest(raw) !== timeline.snapshot.revision) {
      throw new Problem('reviewChanged');
    }
    const flow = pinnedWorkflow(project, ticket);
    const stage = flow.stages.find(s => s.id === ticket.stage);
    if (!stage || !ticket.workflow_snapshot) throw new Problem('workflowSnapshot');
    const policy: Evidence = { kind: 'workflow', id: flow.revision, sha256: ticket.workflow_snapshot };
    const state = fingerprint(workspace);
    const busy = !!(ticket.epic_architecture || ticket.pending_question || timeline.snapshot.pending_exports || timeline.snapshot.queued.length
      || ticket.status === 'working' || db.prepare('SELECT 1 FROM action_runs WHERE worktree = ? AND result IS NULL').get(worktree));
    const check = !busy && stage.action === 'project.checks'
      ? latestCheck(db, project, owner.id, ticket, body, workspace, state, flow.digest, { worktree, raw })[0] ?? null : null;
    const inputs = {
      worker: owner.id, workflow_revision: flow.revision, workflow_digest: flow.digest,
      candidate_revision: state.candidate, knowledge_revision: knowledgeDigest(project, ticket, body),
      workspace_digest: digest(JSON.stringify(state))
    };
    const attempts = local.filter((m): m is Message & { transition: Attempt } =>
      m.kind === 'transition' && !!m.transition);
    const latest = [...attempts].reverse().find(m => m.transition.outcome === 'applied');
    const intervention = latest?.transition.operation === 'pause' && latest.visit_id === ticket.visit_id ? latest : null;
    const moves = attempts.filter(m => m.transition.outcome === 'applied' && m.transition.operation === 'advance');
    const integration = !busy && ['review', 'validation', 'merge'].includes(stage.id)
      ? localCandidate(db, project, owner.root, ticket, body, workspace, state, flow, moves, timeline.scope) : null;
    const revision = digest(JSON.stringify([timeline.scope, raw, worktree, lastTakeover(db, worktree), inputs, busy, check, approval, latest?.id,
      integration?.digest, integration?.blockers]));
    const view = { ticket: id, stage: stage.id, status: ticket.status, visit_id: ticket.visit_id,
      revision, ...inputs, mode: stage.mode, transitions: stage.transitions, check, approval, busy, intervention, attempts, integration };
    // A selected return is stored on the ticket. Direct returns already have a transition message.
    const selectedReturn = !!ticket.prototype_handoff && ticket.type !== 'prototype';
    return { view, inputs, stage, flow, policy, selectedReturn };
  });
}

export function transitionView(db: DatabaseSync, project: Project, owner: Owner, id: string, timeline: Timeline, list: ListTurns) {
  return inspect(db, project, owner, id, timeline, list).view;
}

export function proposeTransition(db: DatabaseSync, project: Project, owner: Owner, id: string, timeline: Timeline,
  list: ListTurns, author: string, key: string, expected: string, data: Record<string, unknown>) {
  const { action, run_id, reason, candidate, decision } = data;
  if (action !== undefined && action !== 'pause' && action !== 'resume') throw new Problem('invalidRequest');
  const operation: Attempt['operation'] = action ?? 'advance';
  const result = action ?? data.result;
  if ((action || reason !== undefined) && (typeof reason !== 'string' || !reason.trim() || reason.length > 1000 || /[\x00-\x1f]/.test(reason) || sensitive(reason))) {
    throw new Problem('invalidRequest');
  }
  if (typeof result !== 'string' || !validId(result) || result.length > 80 || sensitive(result)
      || (run_id !== undefined && (typeof run_id !== 'string' || !/^run-[\w-]{1,100}$/.test(run_id) || sensitive(run_id)))
      || (candidate !== undefined && (typeof candidate !== 'string' || !/^[a-f0-9]{64}$/.test(candidate)
        || run_id !== undefined || !['ready', 'approved', 'merged'].includes(result)))
      || (decision !== undefined && (result !== 'merged' || typeof decision !== 'string' || !/^[a-f0-9]{64}$/.test(decision)))
      || Object.keys(data).some(k => !(action ? ['action', 'reason'] : ['result', 'run_id', 'reason', 'candidate', 'decision']).includes(k))) {
    throw new Problem('invalidRequest');
  }
  return timeline.recordAttempt(author, key, { operation, result, run_id, reason, candidate, decision }, () => {
    const { view, inputs, stage, flow, policy, selectedReturn } = inspect(db, project, owner, id, timeline, list);
    const { attempts, check } = view;
    const run = run_id ?? (!action ? check?.run : undefined) ?? 'run-' + randomUUID();
    const previous = attempts.find(m => m.run_id === run && m.transition.outcome === 'applied');
    // A refusal or a pause can be justified by the pinned rules even without a completed check.
    const evidence: Evidence[] = [policy];
    if (check?.run === run) evidence.unshift({
      id: run, sha256: digest(JSON.stringify(check.receipt ?? check)), exit_code: check.exit_code
    });
    const attempt = { ...inputs, operation, from: stage.id, previous_status: view.status, result, evidence,
      ...(typeof reason === 'string' ? { reason } : {}) };
    function block(code: Reason) {
      const transition: Attempt = { ...attempt, outcome: 'blocked', code, to: null, next_visit: null };
      const fields = code === 'transitionLimit' ? { stage: stage.id, status: 'blocked' } : undefined;
      return { run, transition, fields, text: text['transition.blocked'] + ' · ' + result + ' · ' + text[`transition.${code}`] };
    }
    if (previous && previous.author !== author && !previous.transition.evidence.some(e => e.id === run && 'exit_code' in e)) {
      return block('humanRequired');
    }
    if (previous && previous.transition.operation === operation && previous.transition.result === result) {
      const transition: Attempt = { ...previous.transition, outcome: 'duplicate', original: previous.id };
      return { run, transition, text: text['transition.duplicate'] + ' · ' + previous.id };
    }
    if (previous) return block('checkMismatch');
    if (expected !== view.revision) return block('transitionChanged');
    if (view.busy) return block('transitionBusy');
    if (stage.mode === 'terminal') return block('exitUnavailable');
    if (action && typeof reason === 'string') {
      const { intervention } = view;
      if (action === 'resume' && author === cliAuthor) return block('humanRequired');
      if (action === 'pause' ? view.status === 'blocked' : view.status !== 'blocked' || !intervention) {
        return block('interventionPending');
      }
      if (intervention) evidence.unshift({ id: intervention.id, sha256: digest(JSON.stringify(intervention.transition)) });
      const status = action === 'pause' ? 'blocked' : intervention!.transition.previous_status;
      const transition: Attempt = { ...attempt, outcome: 'applied', reason, to: stage.id, next_visit: view.visit_id };
      return { run, transition, fields: { stage: stage.id, status },
        text: text[action === 'pause' ? 'transition.paused' : 'transition.resumed'] + ' · ' + reason };
    }
    if (view.status === 'blocked' || view.intervention) return block('interventionPending');
    if (author === cliAuthor && (stage.mode === 'gate' || stage.mode === 'manual' || stage.gates.some(g => g.type === 'human_approval'))) {
      return block('humanRequired');
    }
    const target = Object.hasOwn(stage.transitions, result) && flow.stages.find(s => s.id === stage.transitions[result]);
    if (!target || target.id === flow.start) return block('exitUnavailable');
    const { integration } = view;
    let review: Recommendation | undefined;
    let approval: Approval | undefined;
    let receipt: Integration | undefined;
    const abandon = result === 'abandon' && ['fix', 'validation'].includes(stage.id);
    if (abandon) {
      if (author !== viewerAuthor) return block('humanRequired');
      if (run_id || target.id !== 'abandoned' || target.mode !== 'terminal' || target.resolution !== 'abandoned'
          || target.gates.length || target.requires.length || target.action
          || !['manual', 'awaiting_review'].includes(view.status)) return block('gatePending');
      if (!reason) return block('reasonRequired');
      evidence.unshift({ id: view.visit_id, sha256: inputs.workspace_digest });
    } else if (stage.id === 'global_test' || stage.id === 'deploy') {
      if (author !== viewerAuthor) return block('humanRequired');
      if (!reason) return block('reasonRequired');
      const prior = [...attempts].reverse().find(m => m.transition.outcome === 'applied' && m.transition.operation === 'advance');
      if (view.status !== 'manual' || run_id || candidate || decision || !prior || prior.author !== viewerAuthor
          || prior.transition.next_visit !== view.visit_id || prior.transition.to !== stage.id) return block('gatePending');
      if (stage.id === 'global_test' && checkpoint(stage, 'deploy')) {
        const merged = prior.transition.integration;
        if (result !== 'completed' || target.id !== 'deploy' || prior.transition.from !== 'merge' || !merged
            || git(project.repo, ['show-ref', '--verify', '--hash', 'refs/heads/' + merged.target]) !== merged.candidate) {
          return block('gatePending');
        }
      } else if (stage.id === 'global_test') {
        if (!checkpoint(stage, 'validation') || prior.transition.from !== 'review' || !prior.transition.review
            || !(result === 'failed' && target.id === 'dev' || result === 'completed' && target.id === 'validation'
              && prior.transition.candidate_revision === inputs.candidate_revision)) return block('gatePending');
      } else {
        const from = prior.transition.from;
        if (!checkpoint(stage, 'done') || result !== 'completed' || target.mode !== 'terminal'
            || target.resolution !== 'completed' || !(from === 'merge' && prior.transition.integration
              || from === 'global_test' && prior.transition.result === 'completed'
                && flow.stages.some(s => s.id === 'merge' && s.transitions.merged === 'global_test')
                && flow.stages.some(s => s.id === 'global_test' && checkpoint(s, 'deploy')))) return block('gatePending');
      }
      evidence.unshift({ id: prior.id, sha256: digest(JSON.stringify(prior.transition)) });
    } else if (stage.id === 'merge' && result === 'merged') {
      if (author !== viewerAuthor) return block('humanRequired');
      if (view.status !== 'manual' || !mergeExit(target) || (target.id === 'done' && target.mode !== 'terminal')
          || target.gates.length || target.requires.length || target.action
          || integration?.state !== 'merge' || !integration.decision || candidate !== integration.digest
          || decision !== integration.decision.digest) return block('gatePending');
      if (typeof reason !== 'string') return block('reasonRequired');
      evidence.unshift({ id: integration.decision.id, sha256: decision });
      receipt = { operation: randomUUID(), decision: integration.decision.id, decision_digest: decision,
        target: integration.target, base: integration.base, candidate: integration.candidate,
        patch_digest: integration.patch_digest, test_run: integration.check.run_id };
    } else if ((stage.id === 'review' && result === 'ready') || (stage.id === 'validation' && result === 'approved')) {
      if (author !== viewerAuthor) return block('humanRequired');
      if (!integration || integration.state === 'blocked' || integration.state !== stage.id
          || candidate !== integration.digest || view.status !== 'awaiting_review') return block('gatePending');
      if (typeof reason !== 'string') return block('reasonRequired');
      evidence.unshift({ id: integration.check.run_id, sha256: digest(JSON.stringify(integration.check)) },
        ...integration.tests.map(test => ({ id: test.run, sha256: test.sha256 })));
      if (stage.id === 'review') {
        review = recommendation(integration);
      } else {
        if (!integration.review) return block('gatePending');
        evidence.unshift({ id: integration.review.id, sha256: integration.review.revision });
        approval = candidateApproval(integration, integration.review.id, view.visit_id, reason, run);
      }
    } else if (target.mode === 'terminal' || ['merge', 'validation', 'deploy'].includes(target.id) || candidate || decision) {
      return block('gatePending');
    } else if (stage.mode === 'action' && stage.action === 'project.checks') {
      if (stage.gates.some(g => g.type !== 'required_test_results')) return block('gatePending');
      if (!check || check.run !== run) return block('checkRequired');
      if (!check.current || !check.receipt || view.status !== 'queued') return block('checkStale');
      if (check.verdict !== (result === 'passed' ? 'PASS' : result === 'failed' ? 'FAIL' : '')) return block('checkMismatch');
    } else if (stage.id === 'spec' && result === 'approved') {
      if (run_id || !view.approval || !stage.gates.length || stage.gates.some(g =>
        g.type !== 'human_approval' || g.scope !== 'specification')) return block('gatePending');
      evidence.unshift({ id: view.approval.id, sha256: view.approval.revision });
    } else {
      const revise = (stage.id === 'validation' && stage.mode === 'gate'
        && (result === 'rejected' || result === 'revise_spec') && ['dev', 'fix', 'spec'].includes(target.id))
        || (stage.id === 'review' && stage.role === 'reviewer' && result === 'changes_requested'
          && author === viewerAuthor && target.id === 'fix');
      if (run_id || (!revise && (stage.gates.length || result !== 'completed' || !canComplete(stage, target)))) {
        return block('gatePending');
      }
      if (!reason) return block('reasonRequired');
      evidence.unshift({ id: view.visit_id, sha256: inputs.workspace_digest });
    }

    if (!withinLimits(flow, attempts, stage.id, target.id, selectedReturn ? 2 : 1)) return block('transitionLimit');
    const next_visit = 'visit-' + randomUUID();
    const transition: Attempt = { ...attempt, outcome: 'applied', to: target.id, next_visit,
      ...(review && { review }), ...(approval && { approval }), ...(receipt && { integration: receipt }),
      ...(check?.run === run && check.receipt && { check: check.receipt }) };
    const fields = {
      stage: target.id, status: abandon ? 'abandoned' : target.mode === 'terminal' ? 'done'
        : target.mode === 'action' ? 'queued' : target.mode === 'manual' ? 'manual' : 'awaiting_review',
      visit_id: next_visit, context_id: 'ctx-' + randomUUID(), pending_question: null
    };
    return { run, transition, fields, text: text['transition.applied'] + ' · ' + stage.id + ' → ' + target.id + ' · '
      + result + (reason ? ' · ' + reason : '') };
  });
}
