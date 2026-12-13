import { hash, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual } from 'node:util';
import { sharedOrder, type Backlog } from './backlog.js';
import { Problem } from './errors.js';
import { fingerprint } from './fingerprint.js';
import { readPins } from './requirements.js';
import { actionFile, isolatedCheck, requireIsolation } from './isolation.js';
import { type Project, readTicket, type Ticket } from './tickets.js';
import { decode, loadWorkflow, pinnedWorkflow, readKnowledge } from './workflow.js';
import { withWorkspace, type Workspace } from './worktrees.js';

type Worker = { id: string; declared: string[]; detected: string[]; max_concurrent_runs: number };
const digest = (value: unknown) => hash('sha256', JSON.stringify(value));

function inputs(manifest: string, root: string) {
  const actions = decode(manifest).actions as Record<string, unknown> | undefined;
  const check = actions?.['project.checks'] as Record<string, unknown> | undefined;
  if (!check || typeof check.script !== 'string' || !check.script.endsWith('.mjs')
      || Object.keys(check).some(key => key !== 'script' && key !== 'inputs')
      || (check.inputs !== undefined && !Array.isArray(check.inputs))) throw new Problem('actionInputs');
  const names = [check.script, ...(check.inputs ?? [])];
  if (names.length > 16 || new Set(names).size !== names.length) throw new Problem('actionInputs');
  return names.map(name => actionFile(root, name));
}

function checkScope(project: Project, worker: string, id: string) {
  return digest([project.repo, project.knowledge, worker, id]);
}

function checkKnowledge(project: Project, ticket: Ticket, body: string, workflow: string) {
  const pins = readPins(project.knowledge, ticket);
  return digest([readKnowledge(project.knowledge, 'project.yaml'), ticket.id, ticket.title, body,
    ticket.source, workflow, pins.documents, pins.references, ticket.tests]);
}

// Only the worker receipt can substantiate an action. Show historical outcomes without granting them current authority.
export function latestCheck(db: DatabaseSync, project: Project, worker: string, ticket: Ticket, body: string,
  workspace: Workspace, state: ReturnType<typeof fingerprint>, workflow: string,
  visit?: { worktree: string; raw: string }) {
  const row = db.prepare(`SELECT revision, request, result FROM action_runs WHERE scope = ?
    ORDER BY rowid DESC LIMIT 1`).get(checkScope(project, worker, ticket.id));
  if (!row) return [];
  if (!row.result) throw new Problem('runReserved');
  const request = JSON.parse(String(row.request));
  const { status, exit_code, finished_at, ...plan } = JSON.parse(String(row.result));
  if (!isDeepStrictEqual(plan, request) || plan.revision !== row.revision || plan.ticket !== ticket.id
      || plan.worker !== worker || plan.action !== 'project.checks') throw new Problem('checkpointPending');
  let current = plan.checked_knowledge === checkKnowledge(project, ticket, body, workflow)
    && isDeepStrictEqual(plan.checked_workspace, state) && plan.candidate === state.candidate;
  try {
    const manifest = readKnowledge(project.knowledge, 'project.yaml');
    if (visit) current &&= plan.worktree === visit.worktree && plan.visit_id === ticket.visit_id
      && plan.stage === ticket.stage && plan.workflow_revision === ticket.workflow_revision
      && plan.workflow_digest === workflow && plan.knowledge_digest === digest([visit.raw, manifest, workflow, plan.checked_knowledge]);
    const files = inputs(manifest, workspace.path);
    current &&= isDeepStrictEqual(files.map(({ path, sha256 }) => ({ path, sha256 })), plan.files);
  } catch { current = false; }
  const verdict = status === 'completed' && exit_code === 0 ? 'PASS' : status === 'failed' ? 'FAIL' : 'BLOCKED';
  return [{
    test: 'project.checks', run: String(plan.run_id), worker, candidate_revision: String(plan.candidate),
    knowledge_revision: String(plan.knowledge_digest), finished_at: String(finished_at),
    exit_code: typeof exit_code === 'number' ? exit_code : null, verdict, current
  }];
}

export type CheckResult = ReturnType<typeof latestCheck>[number];

// The daemon owns the only writer lease. Prepare the invocation and reserve a slot before yielding.
export function localActions(db: DatabaseSync, home: string, worker: Worker) {
  const settings = () => digest(readKnowledge(home, 'worker.yaml'));
  const initial = settings();
  db.exec(`CREATE TABLE IF NOT EXISTS action_runs (
    revision TEXT PRIMARY KEY, scope TEXT NOT NULL, worktree TEXT NOT NULL, request TEXT NOT NULL, result TEXT
  ) STRICT`);

  return async (project: Project, id: string, grant?: string) => {
    const scope = checkScope(project, worker.id, id);
    if (grant) {
      const row = db.prepare('SELECT * FROM action_runs WHERE revision = ?').get(grant);
      if (row) {
        if (row.scope !== scope) throw new Problem('reviewChanged');
        if (!row.result) throw new Problem('runReserved');
        return JSON.parse(String(row.result));
      }
    }
    if (settings() !== initial) throw new Problem('workerChanged');
    const task = readTicket(project, id);
    if (task.selected_worker !== worker.id) throw new Problem('workerSelection');
    if (task.stage !== 'test' || task.status !== 'queued' || task.pending_question) throw new Problem('actionStage');

    const proposal = withWorkspace(project, id, home, 'inspect', (workspace, record, _, worktree) => {
      const { ticket } = record;
      if (!worktree || !isDeepStrictEqual(ticket, task)) throw new Problem('reviewChanged');
      const flow = pinnedWorkflow(project, ticket);
      if (!isDeepStrictEqual(flow, loadWorkflow(project))) throw new Problem('workflowSnapshot');
      const stage = flow.stages.find(s => s.id === ticket.stage);
      if (stage?.mode !== 'action' || stage.action !== 'project.checks'
          || stage.gates.some(g => g.type !== 'required_test_results')) throw new Problem('actionStage');
      const required = [...new Set(['node', ...stage.requires])];
      const available = new Set([...worker.detected, ...worker.declared]);
      const missing = required.filter(name => !available.has(name));
      const assignment = { ticket: id, worker: worker.id, stage: stage.id, action: stage.action, required };
      if (missing.length) {
        if (grant) throw new Problem('missingCapability');
        return { waiting: { ...assignment, status: 'waiting', reason: 'missing_capability', missing } };
      }
      const outstanding = db.prepare('SELECT worktree FROM action_runs WHERE result IS NULL').all();
      if (outstanding.length >= worker.max_concurrent_runs || outstanding.some(row => row.worktree === worktree)) {
        throw new Problem('runReserved');
      }
      requireIsolation();
      const manifest = readKnowledge(project.knowledge, 'project.yaml');
      const files = inputs(manifest, workspace.path);
      const checked_workspace = fingerprint(workspace);
      const checked_knowledge = checkKnowledge(project, ticket, record.body, flow.digest);
      const { candidate } = checked_workspace;
      const plan = {
        ...assignment, visit_id: ticket.visit_id, worktree, branch: workspace.branch, base: workspace.base, candidate,
        workflow_revision: flow.revision, workflow_digest: flow.digest,
        knowledge_digest: digest([record.raw, manifest, flow.digest, checked_knowledge]), checked_workspace, checked_knowledge,
        isolation: 'linux-bwrap-read-only', node: process.versions.node,
        files: files.map(({ path, sha256 }) => ({ path, sha256 }))
      };
      const count = db.prepare('SELECT COUNT(*) AS n FROM action_runs WHERE scope = ?').get(scope)!.n;
      const revision = digest([scope, plan, count]);
      if (!grant) return { waiting: { ...plan, revision, status: 'waiting', reason: 'review_required' } };
      if (grant !== revision || settings() !== initial) throw new Problem('reviewChanged');
      const request = { ...plan, revision, run_id: 'run-' + randomUUID(), started_at: new Date().toISOString() };
      db.prepare('INSERT INTO action_runs VALUES (?, ?, ?, ?, NULL)').run(revision, scope, worktree, JSON.stringify(request));
      return { request, files };
    });

    if (proposal.waiting) return proposal.waiting;
    const exit_code = await isolatedCheck(proposal.files);
    const result = {
      ...proposal.request, exit_code, status: exit_code === null ? 'interrupted' : exit_code === 0 ? 'completed' : 'failed',
      finished_at: new Date().toISOString()
    };
    db.prepare('UPDATE action_runs SET result = ? WHERE revision = ?').run(JSON.stringify(result), result.revision);
    return result;
  };
}

type Skip = {
  ticket: string; reason: 'tracking' | 'dependency' | 'manual' | 'stage' | 'worker' | 'missing_capability' | Problem['code'];
  depends_on?: string[]; missing?: string[];
};

// A recommendation can reuse the normal preflight. It cannot accept a grant or return file or launch details.
export async function nextCheck(project: Project, worker: Worker, plan: Backlog, run: ReturnType<typeof localActions>) {
  const skipped: Skip[] = [];
  for (const task of sharedOrder(plan)) {
    if (task.closed) continue;
    const ticket = task.id;
    if (task.kind !== 'task') skipped.push({ ticket, reason: 'tracking' });
    else if (task.workflow === 'prototype' || task.status === 'manual') skipped.push({ ticket, reason: 'manual' });
    else if (task.depends_on.length) skipped.push({ ticket, reason: 'dependency', depends_on: task.depends_on });
    else if (task.stage !== 'test' || task.status !== 'queued' || task.pending_question) skipped.push({ ticket, reason: 'stage' });
    else if (task.selected_worker !== worker.id) skipped.push({ ticket, reason: 'worker' });
    else {
      try {
        const check = await run(project, ticket);
        if (check.reason === 'review_required') {
          return { revision: plan.revision, next: { ticket, action: 'project.checks', reason: check.reason }, skipped };
        }
        skipped.push({ ticket, reason: 'missing_capability', missing: check.missing });
      } catch (error) {
        skipped.push({ ticket, reason: error instanceof Problem ? error.code : 'storage' });
      }
    }
  }
  return { revision: plan.revision, next: null, skipped };
}

export type Selection = Awaited<ReturnType<typeof nextCheck>>;
