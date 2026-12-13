import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import text from '../../locales/en-US.json' with { type: 'json' };
import { checkActivation } from './activation.js';
import { digest } from './board.js';
import { draftScope } from './drafts.js';
import { Problem } from './errors.js';
import { fingerprint } from './fingerprint.js';
import { rechecks } from './prototype-handoff.js';
import { workflowChanges } from './publication.js';
import type { Binding } from './sessions.js';
import type { takeovers } from './takeover.js';
import { viewerAuthor, type Message, type thread } from './thread.js';
import type { Project } from './tickets.js';
import { withinLimits } from './transitions.js';
import { verifiedWorkflow } from './verified-workflow.js';
import { loadWorkflow, pinWorkflow, type Workflow } from './workflow.js';
import { withWorkspace } from './worktrees.js';

type Control = ReturnType<typeof takeovers>;
type Context = ReturnType<Control['inspect']>;
type Timeline = ReturnType<typeof thread>;
type BindingRef = { visit: string; role: string; group: string; profile: string; binding_digest: string };
export type WorkflowChange = {
  revision: string; from_registry: number; to_registry: number; stages: string[]; profiles: string[];
  visits: { id: string; stage: string }[]; sessions: BindingRef[]; decisions: string[]; checks: string[];
  queued: string[]; pending_question: string | null; recheck: string[];
};

function affected(messages: Message[], state: Context) {
  const visits = new Map<string, string>();
  const decisions: string[] = [], checks: string[] = [];
  for (const m of messages) {
    if (m.transition?.workflow_change && m.transition.outcome === 'applied') {
      visits.clear();
      decisions.length = checks.length = 0;
      continue;
    }
    if (m.visit_id) visits.set(m.visit_id, m.stage);
    if (m.decision || (m.transition?.outcome === 'applied' && (m.transition.review || m.transition.approval))) decisions.push(m.id);
    if (m.transition?.outcome === 'applied' && m.transition.check) checks.push(m.transition.check.run_id);
  }
  visits.set(state.view.visit_id, state.view.stage);
  return { visits: [...visits].map(([id, stage]) => ({ id, stage })), decisions, checks };
}

function selection(flow: Workflow, id: string) {
  const step = flow.stages.find(s => s.id === id);
  return step ? { mode: step.mode, agent: step.agent_id, policy: step.session_policy, group: step.session_group } : null;
}

function bindings(db: DatabaseSync, project: Project, ticket: string) {
  const rows = db.prepare(`SELECT scope, visit, binding FROM native_sessions
    WHERE json_extract(scope, '$[0]') = ? AND json_extract(scope, '$[1]') = ? ORDER BY scope`)
    .all(draftScope(project), ticket);
  return rows.map(row => {
    const binding = String(row.binding);
    const { role, session_group, agent_id }: Binding = JSON.parse(binding);
    const ref: BindingRef = { visit: String(row.visit), role, group: session_group, profile: agent_id,
      binding_digest: digest(binding) };
    return { scope: String(row.scope), binding, ref };
  });
}

function plan(db: DatabaseSync, project: Project, state: Context) {
  const { timeline, record, view, worktree } = state;
  const { ticket } = record;
  const from = verifiedWorkflow(db, project, ticket), to = loadWorkflow(project);
  const changes = workflowChanges(from, to);
  const local = timeline.confirmed();
  const extra = ticket.prototype_handoff && ticket.type !== 'prototype' ? 2 : 1;
  const claim = db.prepare(`SELECT 1 FROM session_claims WHERE worktree = ?
    OR (json_extract(scope, '$[0]') = ? AND json_extract(scope, '$[1]') = ?)`).get(worktree, draftScope(project), ticket.id);
  if (from.digest !== to.digest) checkActivation(to);
  const blocker = from.digest === to.digest ? 'workflowCurrent'
    : view.phase !== 'automatic' || claim ? 'transitionBusy'
    : ticket.status === 'blocked' ? 'interventionPending'
    : timeline.snapshot.pending_exports ? 'pendingExports'
    : ![from, to].every(flow => withinLimits(flow, local, ticket.stage, 'spec', extra)) ? 'transitionLimit' : null;
  const preview = {
    ...changes, ...affected(local, state), ticket: ticket.id, stage: ticket.stage, destination: 'spec',
    branch: view.branch, worker: view.worker, candidate: view.candidate, visit_id: view.visit_id,
    workspace_state: view.workspace_state, changed_files: view.changed_files,
    policies: changes.stages.map(id => ({ id, before: selection(from, id), after: selection(to, id) })),
    sessions: bindings(db, project, ticket.id).map(item => item.ref),
    queued: timeline.snapshot.queued, pending_question: ticket.pending_question?.id ?? null,
    recheck: rechecks, blocker, ready: !blocker
  };
  return { ...preview, revision: digest(JSON.stringify([view.revision, preview])) };
}

export function migrationPlan(db: DatabaseSync, project: Project, id: string, control: Control) {
  return plan(db, project, control.inspect(project, id));
}

// Executed in the same transaction as the immutable transition, receipt and ticket update.
function retire(db: DatabaseSync, project: Project, id: string, timeline: Timeline, change: WorkflowChange) {
  const now = new Date().toISOString();
  for (const message of timeline.confirmed()) {
    if (!change.decisions.includes(message.id)) continue;
    const table = message.decision ? 'expired_spec_decisions' : 'expired_candidate_decisions';
    db.prepare('INSERT OR IGNORE INTO ' + table + ' VALUES (?, ?, ?, ?)').run(timeline.scope, message.id, 'superseded', now);
  }
  db.exec(`CREATE TABLE IF NOT EXISTS retired_sessions (
    scope TEXT, migration TEXT, visit TEXT, binding TEXT, PRIMARY KEY(scope, migration)
  ) STRICT`);
  const previous = bindings(db, project, id);
  if (JSON.stringify(previous.map(item => item.ref)) !== JSON.stringify(change.sessions)) throw new Problem('migrationChanged');
  for (const { scope, binding, ref } of previous) {
    db.prepare('INSERT INTO retired_sessions VALUES (?, ?, ?, ?)').run(scope, change.revision, ref.visit, binding);
    db.prepare('DELETE FROM native_sessions WHERE scope = ?').run(scope);
  }
  const result = db.prepare(`UPDATE continuations SET state = 'superseded' WHERE scope = ? AND visit = ? AND context = ?
    AND (state IN ('queued','ready') OR state LIKE 'blocked:%')`)
    .run(timeline.scope, timeline.snapshot.visit_id!, timeline.snapshot.context_id!);
  if (result.changes !== change.queued.length) throw new Problem('migrationChanged');
}

export function migrateWorkflow(db: DatabaseSync, project: Project, home: string, id: string, control: Control,
  timeline: Timeline, key: string, expected: string, input: Record<string, unknown>) {
  if (Object.keys(input).length !== 1 || input.action !== 'migrate') throw new Problem('invalidRequest');
  const request = { workflow_migration: expected };
  if (db.prepare('SELECT 1 FROM commands WHERE id = ?').get(key)) {
    return timeline.recordAttempt(viewerAuthor, key, request, () => { throw new Problem('requestConflict'); });
  }
  const state = control.inspect(project, id);
  const preview = plan(db, project, state);
  if (preview.revision !== expected) throw new Problem('migrationChanged');
  if (!preview.ready) throw new Problem('migrationUnavailable');

  return withWorkspace(project, id, home, 'inspect', (workspace, record, _, worktree) => {
    const { ticket, raw } = record;
    if (worktree !== state.worktree || digest(raw) !== timeline.snapshot.revision || raw !== state.record.raw
        || digest(JSON.stringify(fingerprint(workspace))) !== state.checkpoint.workspace_digest
        || verifiedWorkflow(db, project, ticket).digest !== preview.from.digest) throw new Problem('migrationChanged');
    const pin = pinWorkflow(project, false);
    if (!pin || pin.workflow_snapshot !== preview.to.snapshot) throw new Problem('migrationChanged');
    const visit = 'visit-' + randomUUID();
    const { revision, from, to, profiles, stages, visits, sessions, decisions, checks, queued, pending_question, recheck } = preview;
    const change: WorkflowChange = { revision, from_registry: from.registry, to_registry: to.registry,
      stages, profiles: profiles.map(row => row.id), visits, sessions, decisions, checks, queued, pending_question, recheck };
    return timeline.recordAttempt(viewerAuthor, key, request, () => ({
      run: 'run-' + randomUUID(),
      fields: { ...pin, stage: 'spec', status: 'awaiting_review', pending_question: null,
        visit_id: visit, context_id: 'ctx-' + randomUUID() },
      text: text['version.migrate'] + ' · ' + from.revision + ' → ' + to.revision,
      transition: {
        operation: 'migrate', previous_status: ticket.status, outcome: 'applied', result: 'workflow_revision',
        from: ticket.stage, to: 'spec', next_visit: visit, worker: preview.worker,
        workflow_revision: from.revision, workflow_digest: from.digest, candidate_revision: preview.candidate,
        knowledge_revision: state.checkpoint.knowledge_digest, workspace_digest: state.checkpoint.workspace_digest,
        evidence: [from, to].map(ref => ({ kind: 'workflow', id: ref.revision, sha256: ref.snapshot })),
        workflow_change: change
      },
      commit: () => retire(db, project, id, timeline, change)
    }));
  });
}
