import { digest } from './board.js';
import { Problem } from './errors.js';
import { previewHandoff } from './prototype-handoff.js';
import type { takeovers } from './takeover.js';
import type { Project } from './tickets.js';
import { checkEntry, loadWorkflow, pinnedWorkflow, sources, type Workflow } from './workflow.js';

type Control = ReturnType<typeof takeovers>;

function destination(flow: Workflow, stage: string) {
  const step = flow.stages.find(s => s.id === stage);
  if (!step) throw new Problem('workflowSnapshot');
  return { workflow: flow.id, revision: flow.revision, digest: flow.digest, registry: flow.registry_revision,
    stage, agent: step.agent_id, session_policy: step.session_policy };
}

// This read must work during a turn. Closing the preview cannot cancel a run or pin a workflow.
export function migrationView(project: Project, id: string, control: Control) {
  const { record, view, timeline } = control.inspect(project, id);
  const { ticket } = record;
  if (ticket.prototype_handoff) throw new Problem('migrationUnavailable');
  const standard = pinnedWorkflow(project, ticket);
  const prototype = loadWorkflow(project, sources(project, true));
  checkEntry(prototype, true);
  const route = previewHandoff(project, prototype, standard);
  if (!route || prototype.revision !== 'prototype@1') throw new Problem('workflowSnapshot');
  const preview = {
    ticket: id, type: ticket.type, action: 'switch' as const,
    from: destination(standard, ticket.stage), to: destination(prototype, 'trial'),
    visit_id: view.visit_id, status: view.status, worker: view.worker, branch: view.branch,
    candidate: view.candidate, changed_files: view.changed_files, workspace_state: view.workspace_state,
    stages: route.stages, recheck: route.recheck, phase: view.phase, automation_run: view.automation_run,
    pending_question: ticket.pending_question?.id ?? null, queued: timeline.snapshot.queued,
    control_revision: view.revision, ready: ['paused', 'review'].includes(view.phase)
      && !timeline.snapshot.pending_exports && ticket.status !== 'blocked'
  };
  return { ...preview, revision: digest(JSON.stringify(preview)) };
}
