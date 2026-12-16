import { configHome } from './paths.js';
import { hash, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual } from 'node:util';
import { sharedOrder, type Backlog } from './backlog.js';
import { sensitive } from './codex.js';
import { lastTakeover, reservations } from './reservations.js';
import { Problem } from './errors.js';
import { fingerprint } from './fingerprint.js';
import { preparedWorkspace, refreshTarget } from './preparation.js';
import { git } from './git.js';
import { readPins } from './requirements.js';
import { actionFile, checkCommand, isolatedCheck, requireIsolation } from './isolation.js';
import { taskEntry } from './task-entry.js';
import { type Project, loadTicket, readTicket, type Ticket, validId } from './tickets.js';
import { decode, loadWorkflow, pinnedWorkflow, readKnowledge } from './workflow.js';
import { verifiedWorkflow } from './verified-workflow.js';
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

export function checkScope(project: Project, worker: string, id: string) {
  return digest([project.repo, project.knowledge, worker, id]);
}

export function checkKnowledge(project: Project, ticket: Ticket, body: string, workflow: string) {
  const pins = readPins(project.knowledge, ticket);
  return digest([readKnowledge(project.knowledge, 'project.yaml'), ticket.id, ticket.title, body,
    ticket.source, workflow, pins.documents, pins.references, ticket.tests, ...(ticket.agentic_tests ? [ticket.agentic_tests] : [])]);
}

export type ProjectCheck = {
  test: 'project.checks'; test_revision: string; command: string[]; inputs: { path: string; sha256: string }[];
  source_repository: string; target_version: string | null; source_commit: string; knowledge_revision: string;
  workspace_digest: string; visit_id: string; run_id: string; worker: string;
  environment: { os: string; arch: string; node: string; isolation: string };
  started_at: string; finished_at: string; exit_code: number | null; result: 'PASS' | 'FAIL' | 'BLOCKED';
};

// Only the worker receipt can substantiate an action. Show historical outcomes without granting them current authority.
export function latestCheck(db: DatabaseSync, project: Project, worker: string, ticket: Ticket, body: string,
  workspace: Workspace, state: ReturnType<typeof fingerprint>, workflow: string,
  visit?: { worktree: string; raw: string; action_digest?: string }) {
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
    if (visit) current &&= plan.action_digest === visit.action_digest && plan.worktree === visit.worktree && plan.visit_id === ticket.visit_id
      && plan.stage === ticket.stage && plan.workflow_revision === ticket.workflow_revision
      && plan.workflow_digest === workflow && plan.knowledge_digest === digest([visit.raw, manifest, workflow, plan.checked_knowledge]);
    const files = inputs(manifest, workspace.path);
    if (visit) current &&= isDeepStrictEqual(plan.command, checkCommand(files[0]!.path));
    current &&= isDeepStrictEqual(files.map(({ path, sha256 }) => ({ path, sha256 })), plan.files);
  } catch { current = false; }
  const verdict = status === 'completed' && exit_code === 0 ? 'PASS' : status === 'failed' ? 'FAIL' : 'BLOCKED';
  // Detailed receipts belong to the transition journal. Provider checkpoints receive only the compact summary.
  const receipt: ProjectCheck | undefined = visit && plan.command ? {
    test: 'project.checks', test_revision: plan.files[0].sha256, command: plan.command, inputs: plan.files,
    source_repository: plan.source_repository, target_version: plan.target_version,
    source_commit: plan.candidate, knowledge_revision: plan.knowledge_digest, workspace_digest: digest(plan.checked_workspace),
    visit_id: plan.visit_id, run_id: plan.run_id, worker, started_at: plan.started_at, finished_at, result: verdict, exit_code,
    environment: { os: plan.os, arch: plan.arch, node: plan.node, isolation: plan.isolation }
  } : undefined;
  return [{
    ...(receipt && { receipt }), test: 'project.checks', run: String(plan.run_id), worker, candidate_revision: String(plan.candidate),
    knowledge_revision: String(plan.knowledge_digest), finished_at: String(finished_at),
    exit_code: typeof exit_code === 'number' ? exit_code : null, verdict, current
  }];
}

export type CheckResult = ReturnType<typeof latestCheck>[number];

// The daemon owns the only writer lease. Prepare the invocation and reserve a slot before yielding.
export function localActions(db: DatabaseSync, home: string, worker: Worker, offline: boolean) {
  const settings = () => digest(readKnowledge(configHome(home), 'worker.yaml'));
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
    const candidateCheck = task.workflow === 'prototype' && task.stage === 'prepare' && task.status === 'manual';
    if ((!candidateCheck && (task.stage !== 'test' || task.status !== 'queued' || task.workflow !== 'standard-sdd'))
        || task.pending_question) throw new Problem('actionStage');
    const target = candidateCheck ? await refreshTarget(project, task, offline) : undefined;

    const proposal = withWorkspace(project, id, home, 'inspect', (workspace, record, _, worktree) => {
      const { ticket } = record;
      if (!worktree || !isDeepStrictEqual(ticket, task)) throw new Problem('reviewChanged');
      const flow = candidateCheck ? pinnedWorkflow(project, ticket) : verifiedWorkflow(db, project, ticket);
      const actionFlow = candidateCheck ? loadWorkflow(project) : flow;
      const prepared = candidateCheck ? preparedWorkspace(project, home, ticket, target) : undefined;
      if (prepared) {
        workspace = prepared.workspace;
        worktree = prepared.worktree;
        if (actionFlow.id !== 'standard-sdd') throw new Problem('workflowSnapshot');
      } else if (candidateCheck) throw new Problem('workflowSnapshot');
      const stage = actionFlow.stages.find(s => s.id === 'test');
      if (stage?.mode !== 'action' || stage.action !== 'project.checks'
          || stage.gates.some(g => g.type !== 'required_test_results')) throw new Problem('actionStage');
      const required = [...new Set(['node', ...stage.requires])];
      const available = new Set([...worker.detected, ...worker.declared]);
      const missing = required.filter(name => !available.has(name));
      const assignment = { ticket: id, worker: worker.id, stage: ticket.stage, action: stage.action, required };
      if (missing.length) {
        if (grant) throw new Problem('missingCapability');
        return { waiting: { ...assignment, status: 'waiting', reason: 'missing_capability', missing } };
      }
      const outstanding = reservations(db);
      if (outstanding.slots >= worker.max_concurrent_runs || outstanding.holds(worktree)) {
        throw new Problem('runReserved');
      }
      requireIsolation();
      const manifest = readKnowledge(project.knowledge, 'project.yaml');
      const files = inputs(manifest, workspace.path);
      if (ticket.target_version != null && (typeof ticket.target_version !== 'string' || !validId(ticket.target_version))) {
        throw new Problem('invalidTicket');
      }
      if ([ticket.source.repository, ticket.target_version ?? '', ...files.map(f => f.path)].some(sensitive)) {
        throw new Problem('privateInput');
      }
      const checked_workspace = fingerprint(workspace);
      const checked_knowledge = checkKnowledge(project, ticket, record.body, flow.digest);
      const { candidate } = checked_workspace;
      if (prepared && (candidate !== prepared.candidate || files.some(f => {
        const blob = git(workspace.path, ['rev-parse', '--verify', candidate + ':' + f.path]);
        return !blob || blob !== git(workspace.path, ['hash-object', '--no-filters', '--', f.path]);
      }))) throw new Problem('preparationRequired');
      const plan = {
        ...(prepared && { action_revision: actionFlow.revision, action_digest: actionFlow.digest }),
        ...assignment, visit_id: prepared?.worktree ?? ticket.visit_id, worktree, branch: workspace.branch, base: workspace.base, candidate,
        workflow_revision: flow.revision, workflow_digest: flow.digest,
        knowledge_digest: digest([record.raw, manifest, flow.digest, checked_knowledge]), checked_workspace, checked_knowledge,
        source_repository: ticket.source.repository, target_version: ticket.target_version ?? null,
        isolation: 'linux-bwrap-read-only', node: process.versions.node, os: process.platform, arch: process.arch,
        command: checkCommand(files[0]!.path),
        files: files.map(({ path, sha256 }) => ({ path, sha256 }))
      };
      const count = db.prepare('SELECT COUNT(*) AS n FROM action_runs WHERE scope = ?').get(scope)!.n;
      const revision = digest([scope, plan, count, lastTakeover(db, worktree)]);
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
export async function nextCheck(project: Project, worker: Worker & { root: string }, plan: Backlog, run: ReturnType<typeof localActions>) {
  const skipped: Skip[] = [];
  for (const task of sharedOrder(plan)) {
    if (task.closed) continue;
    const ticket = task.id;
    if (task.kind !== 'task') skipped.push({ ticket, reason: 'tracking' });
    else if (task.workflow === 'prototype' || task.status === 'manual') skipped.push({ ticket, reason: 'manual' });
    else if (task.depends_on.length && taskEntry(project, loadTicket(project, ticket), worker).blockers.length) skipped.push({ ticket, reason: 'dependency', depends_on: task.depends_on });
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
