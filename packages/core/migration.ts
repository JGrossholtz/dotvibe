import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual } from 'node:util';
import text from '../../locales/en-US.json' with { type: 'json' };
import { digest } from './board.js';
import { Problem } from './errors.js';
import { fingerprint } from './fingerprint.js';
import { previewHandoff } from './prototype-handoff.js';
import type { takeovers } from './takeover.js';
import { viewerAuthor, type thread } from './thread.js';
import type { Project, TrialOrigin } from './tickets.js';
import { checkEntry, loadWorkflow, pinnedWorkflow, pinWorkflow, sources, type Workflow } from './workflow.js';
import { withinLimits } from './transitions.js';
import { withWorkspace } from './worktrees.js';

type Control = ReturnType<typeof takeovers>;
type Context = ReturnType<Control['inspect']>;
type Timeline = ReturnType<typeof thread>;

function destination(flow: Workflow, stage: string) {
  const step = flow.stages.find(s => s.id === stage);
  if (!step) throw new Problem('workflowSnapshot');
  return { workflow: flow.id, revision: flow.revision, digest: flow.digest, registry: flow.registry_revision,
    stage, agent: step.agent_id, session_policy: step.session_policy };
}

function originalPin(origin: TrialOrigin) {
  const { workflow, workflow_revision, workflow_snapshot, workflow_digest, agent_registry_revision } = origin;
  return { workflow, workflow_revision, workflow_snapshot, workflow_digest, agent_registry_revision };
}

// A portable origin must agree with the confirmed switch that opened this exact trial.
function original(project: Project, state: Context) {
  const { ticket } = state.record;
  const origin = ticket.prototype_origin;
  const start = state.timeline.confirmed().find(m => m.transition?.next_visit === ticket.visit_id);
  if (!origin || start?.author !== viewerAuthor || start.transition?.result !== 'switch'
      || !isDeepStrictEqual(start.transition.migration?.origin, origin)
      || !start.transition.evidence.some(e => e.id === ticket.workflow_revision && e.sha256 === ticket.workflow_snapshot)) {
    throw new Problem('workflowSnapshot');
  }
  return pinnedWorkflow(project, { ...ticket, ...originalPin(origin) });
}

// This read must work during a turn. Closing the preview cannot cancel a run or pin a workflow.
function plan(project: Project, state: Context) {
  const { record, view, timeline } = state;
  const { ticket } = record;
  if (ticket.prototype_handoff) throw new Problem('migrationUnavailable');
  const restore = ticket.workflow === 'prototype';
  if (!restore && ticket.prototype_origin) throw new Problem('workflowSnapshot');
  const pinned = pinnedWorkflow(project, ticket);
  const standard = restore ? original(project, state) : pinned;
  const prototype = restore ? pinned : loadWorkflow(project, sources(project, true));
  checkEntry(prototype, true);
  const route = previewHandoff(project, prototype, standard);
  if (!route || prototype.revision !== 'prototype@1') throw new Problem('workflowSnapshot');
  const blocker = !withinLimits(standard, timeline.confirmed(), ticket.stage, 'spec', restore ? 1 : 2)
    ? 'transitionLimit' : ticket.status === 'blocked' ? 'interventionPending'
    : timeline.snapshot.pending_exports ? 'pendingExports' : null;
  const ready = restore ? view.phase === 'automatic' : ['paused', 'review'].includes(view.phase);
  const preview = {
    ticket: ticket.id, type: ticket.type, action: restore ? 'restore' as const : 'switch' as const,
    from: destination(pinned, ticket.stage), to: restore ? destination(standard, 'spec') : destination(prototype, 'trial'),
    visit_id: view.visit_id, status: view.status, worker: view.worker, branch: view.branch,
    original_stage: ticket.prototype_origin?.stage ?? ticket.stage,
    candidate: view.candidate, changed_files: view.changed_files, workspace_state: view.workspace_state,
    stages: route.stages, recheck: route.recheck, phase: restore && ready ? 'manual' : view.phase,
    automation_run: view.automation_run, pending_question: ticket.pending_question?.id ?? null, queued: timeline.snapshot.queued,
    control_revision: view.revision, blocker, ready: ready && !blocker
  };
  return { ...preview, revision: digest(JSON.stringify(preview)) };
}

export function migrationView(project: Project, id: string, control: Control) {
  return plan(project, control.inspect(project, id, true));
}

export function migrate(db: DatabaseSync, project: Project, home: string, id: string, control: Control,
  timeline: Timeline, key: string, expected: string, input: Record<string, unknown>) {
  const { action } = input;
  if (Object.keys(input).length !== 1 || (action !== 'switch' && action !== 'restore')) throw new Problem('invalidRequest');
  const request = { migration: action, expected };
  // Replay the original receipt even after the stage changes or the workspace becomes unavailable.
  if (db.prepare('SELECT 1 FROM commands WHERE id = ?').get(key)) {
    return timeline.recordAttempt(viewerAuthor, key, request, () => { throw new Problem('requestConflict'); });
  }
  const state = control.inspect(project, id, true);
  const preview = plan(project, state);
  if (preview.revision !== expected || preview.action !== action) throw new Problem('migrationChanged');
  if (!preview.ready) throw new Problem('migrationUnavailable');

  return withWorkspace(project, id, home, 'inspect', (workspace, record, _, worktree) => {
    const { ticket, raw } = record;
    if (worktree !== state.worktree || digest(raw) !== timeline.snapshot.revision || raw !== state.record.raw
        || digest(JSON.stringify(fingerprint(workspace))) !== state.checkpoint.workspace_digest) throw new Problem('migrationChanged');
    const restore = action === 'restore';
    const origin: TrialOrigin = ticket.prototype_origin ?? {
      type: ticket.type, workflow: ticket.workflow, workflow_revision: ticket.workflow_revision,
      workflow_snapshot: ticket.workflow_snapshot!, workflow_digest: ticket.workflow_digest!,
      agent_registry_revision: ticket.agent_registry_revision!, stage: ticket.stage, visit_id: preview.visit_id,
      automation_run: state.held?.events[0]?.automation_run ?? null
    };
    const pin = restore ? originalPin(origin) : pinWorkflow(project, true);
    if (!pin || pin.workflow_digest !== preview.to.digest) throw new Problem('workflowSnapshot');
    const visit = 'visit-' + randomUUID();
    const fields = { ...pin, workflow: preview.to.workflow, prototype_origin: restore ? null : origin,
      stage: preview.to.stage, status: restore ? 'awaiting_review' : 'manual',
      visit_id: visit, context_id: 'ctx-' + randomUUID(), pending_question: null };
    return timeline.recordAttempt(viewerAuthor, key, request, () => ({
      run: 'run-' + randomUUID(), fields,
      text: text[restore ? 'migration.restore' : 'migration.switch'] + ' · ' + preview.from.revision + ' → ' + preview.to.revision,
      transition: {
        operation: 'migrate', previous_status: ticket.status, outcome: 'applied', result: action,
        from: ticket.stage, to: fields.stage, next_visit: visit, worker: preview.worker,
        workflow_revision: ticket.workflow_revision, workflow_digest: preview.from.digest, candidate_revision: preview.candidate,
        knowledge_revision: state.checkpoint.knowledge_digest, workspace_digest: state.checkpoint.workspace_digest,
        evidence: [{ kind: 'workflow', id: ticket.workflow_revision, sha256: ticket.workflow_snapshot! },
          { kind: 'workflow', id: pin.workflow_revision, sha256: pin.workflow_snapshot }],
        migration: { origin, recheck: preview.recheck, pending_question: preview.pending_question, queued: preview.queued }
      },
      commit() {
        if (restore) return;
        state.releaseForTrial();
        const result = db.prepare(`UPDATE continuations SET state = 'superseded'
          WHERE scope = ? AND visit = ? AND context = ? AND (state IN ('queued','ready') OR state LIKE 'blocked:%')`)
          .run(timeline.scope, preview.visit_id, ticket.context_id!);
        if (result.changes !== preview.queued.length) throw new Problem('migrationChanged');
      }
    }));
  });
}
