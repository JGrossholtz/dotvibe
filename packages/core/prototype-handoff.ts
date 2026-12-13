import { randomUUID } from 'node:crypto';
import { reviewPolicy } from './candidate.js';
import { Problem } from './errors.js';
import type { preparationView } from './preparation.js';
import type { loadTicket, Project } from './tickets.js';
import { loadWorkflow, pinWorkflow, type Workflow } from './workflow.js';
import { registerHandoff } from './worktrees.js';

export const rechecks = ['requirements', 'changes', 'tests', 'independent_review', 'human_approval', 'branch_checks'];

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
  if (flow.id !== end.migrate_to || flow.start !== 'backlog' || stage('backlog')?.transitions.start !== 'spec'
      || spec?.transitions.approved !== 'design' || spec.gates.length !== 1 || spec.gates[0]?.type !== 'human_approval'
      || spec.gates[0].scope !== 'specification' || design?.mode !== 'manual' || design.transitions.completed !== 'dev'
      || dev?.mode !== 'assisted' || dev.transitions.completed !== 'test' || test?.mode !== 'action'
      || test.action !== 'project.checks' || test.transitions.passed !== 'review' || !reviewPolicy(flow)
      || stage('merge')?.transitions.merged !== 'done' || stage('done')?.resolution !== 'completed'
      || !flow.retry_policy) return null;
  return { workflow: flow.id, revision: flow.revision, digest: flow.digest,
    stages: ['spec', 'design', 'dev', 'test', 'review', 'validation', 'merge'],
    recheck: [...new Set([...end.recheck, 'branch_checks'])] };
}

export function startStandard(project: Project, home: string, record: ReturnType<typeof loadTicket>,
  p: NonNullable<ReturnType<typeof preparationView>>, plan: NonNullable<ReturnType<typeof previewHandoff>>, actor: string) {
  const { ticket } = record;
  const pin = pinWorkflow(project, false);
  if (!pin || pin.workflow_digest !== plan.digest || !ticket.workflow_snapshot || !p.candidate
      || ticket.pending_question || ticket.source.pull_request !== null) throw new Problem('workflowSnapshot');
  const prototype_handoff = {
    preparation: p.id, selection: p.selection, candidate: p.candidate, source: ticket.source,
    from: ticket.workflow_revision, snapshot: ticket.workflow_snapshot, to: plan.revision, recheck: plan.recheck,
    actor, at: new Date().toISOString()
  };
  registerHandoff(project, home, ticket, prototype_handoff, p.base);
  record.update({
    prototype_handoff, workflow: plan.workflow, ...pin, stage: 'spec', status: 'awaiting_review',
    visit_id: 'visit-' + randomUUID(), context_id: 'ctx-' + randomUUID()
  }, { work_branch: p.branch, base_oid: p.base });
  return { id: p.selection, candidate: p.candidate, stage: 'spec' };
}
