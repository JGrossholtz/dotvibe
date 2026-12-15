import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { viewerAuthor, type Message } from './thread.js';
import { checkpoint, mergeExit } from './graph-routes.js';
import { reviewPolicy } from './candidate.js';
import { Problem } from './errors.js';
import type { preparationView } from './preparation.js';
import type { loadTicket, Project, Ticket, TrialOrigin } from './tickets.js';
import { loadWorkflow, pinnedWorkflow, pinWorkflow, type Workflow } from './workflow.js';
import { registerHandoff } from './worktrees.js';

export const rechecks = ['requirements', 'changes', 'tests', 'independent_review', 'human_approval', 'branch_checks'];

export function originalPin(origin: TrialOrigin) {
  const { workflow, workflow_revision, workflow_snapshot, workflow_digest, agent_registry_revision } = origin;
  return { workflow, workflow_revision, workflow_snapshot, workflow_digest, agent_registry_revision };
}

// A portable origin must agree with the confirmed switch that opened this exact trial.
export function originalWorkflow(project: Project, ticket: Ticket, messages: Message[]) {
  const origin = ticket.prototype_origin;
  const start = messages.find(m => m.transition?.next_visit === ticket.visit_id);
  if (!origin || start?.author !== viewerAuthor || start.transition?.result !== 'switch'
      || !isDeepStrictEqual(start.transition.migration?.origin, origin)
      || !start.transition.evidence.some(e => e.id === ticket.workflow_revision && e.sha256 === ticket.workflow_snapshot)) {
    throw new Problem('workflowSnapshot');
  }
  return pinnedWorkflow(project, { ...ticket, ...originalPin(origin) });
}

// A handoff can start a new specification visit only along the verified standard path.
export function previewHandoff(project: Project, source: Workflow, original?: Workflow) {
  const prepare = source.stages.find(s => s.id === 'prepare');
  const end = source.stages.find(s => s.id === 'handoff');
  if (prepare?.transitions.confirm !== 'handoff' || end?.migrate_to !== 'standard-sdd'
      || end.transitions.cancel !== 'trial' || end.requires.length || end.gates.length || end.action
      || !end.recheck || !rechecks.slice(0, -1).every(key => end.recheck!.includes(key))) return null;
  let flow;
  try { flow = original ?? loadWorkflow(project); }
  catch { return null; }
  const stage = (id: string) => flow.stages.find(s => s.id === id);
  const spec = stage('spec'), design = stage('design'), dev = stage('dev'), test = stage('test');
  const define = design?.transitions.completed === 'test_definition' && checkpoint(stage('test_definition'), 'dev');
  if (flow.id !== end.migrate_to || flow.start !== 'backlog' || stage('backlog')?.transitions.start !== 'spec'
      || spec?.transitions.approved !== 'design' || spec.gates.length !== 1 || spec.gates[0]?.type !== 'human_approval'
      || spec.gates[0].scope !== 'specification' || design?.mode !== 'manual' || (!define && design.transitions.completed !== 'dev')
      || dev?.mode !== 'assisted' || dev.transitions.completed !== 'test' || test?.mode !== 'action'
      || test.action !== 'project.checks' || test.transitions.passed !== 'review' || !reviewPolicy(flow)
      || !mergeExit(stage(stage('merge')?.transitions.merged ?? '')) || stage('done')?.resolution !== 'completed'
      || !flow.retry_policy) return null;
  return { workflow: flow.id, revision: flow.revision, digest: flow.digest,
    stages: ['spec', 'design', ...(define ? ['test_definition'] : []), 'dev', 'test', 'review',
      ...(stage('review')?.transitions.ready === 'global_test' ? ['global_test'] : []), 'validation', 'merge',
      ...(stage('merge')?.transitions.merged === 'global_test' ? ['global_test', 'deploy']
        : stage('merge')?.transitions.merged === 'deploy' ? ['deploy'] : [])],
    recheck: [...new Set([...end.recheck, 'branch_checks'])] };
}

export function startStandard(project: Project, home: string, record: ReturnType<typeof loadTicket>,
  p: NonNullable<ReturnType<typeof preparationView>>, plan: NonNullable<ReturnType<typeof previewHandoff>>, actor: string) {
  const { ticket } = record;
  const pin = ticket.prototype_origin ? originalPin(ticket.prototype_origin) : pinWorkflow(project, false);
  if (!pin || pin.workflow_digest !== plan.digest || !ticket.workflow_snapshot || !p.candidate
      || ticket.pending_question || ticket.source.pull_request !== null) throw new Problem('workflowSnapshot');
  const prototype_handoff = {
    preparation: p.id, selection: p.selection, candidate: p.candidate, source: ticket.source,
    from: ticket.workflow_revision, snapshot: ticket.workflow_snapshot, to: plan.revision, recheck: plan.recheck,
    actor, at: new Date().toISOString()
  };
  registerHandoff(project, home, ticket, prototype_handoff, p.base);
  record.update({
    prototype_handoff, ...(ticket.prototype_origin && { prototype_origin: null }),
    workflow: plan.workflow, ...pin, stage: 'spec', status: 'awaiting_review',
    visit_id: 'visit-' + randomUUID(), context_id: 'ctx-' + randomUUID()
  }, { work_branch: p.branch, base_oid: p.base });
  return { id: p.selection, candidate: p.candidate, stage: 'spec' };
}
