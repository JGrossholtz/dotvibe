import { hash, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual } from 'node:util';
import { Problem } from './errors.js';
import { git } from './git.js';
import { actionFile, isolatedCheck, requireIsolation } from './isolation.js';
import { type Project, readTicket } from './tickets.js';
import { decode, loadWorkflow, pinnedWorkflow, readKnowledge } from './workflow.js';
import { withWorkspace } from './worktrees.js';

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

// The daemon owns the only writer lease. Prepare the invocation and reserve a slot before yielding.
export function localActions(db: DatabaseSync, home: string, worker: Worker) {
  const settings = () => digest(readKnowledge(home, 'worker.yaml'));
  const initial = settings();
  db.exec(`CREATE TABLE IF NOT EXISTS action_runs (
    revision TEXT PRIMARY KEY, scope TEXT NOT NULL, worktree TEXT NOT NULL, request TEXT NOT NULL, result TEXT
  ) STRICT`);

  return async (project: Project, id: string, grant?: string) => {
    const scope = digest([project.repo, project.knowledge, worker.id, id]);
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
      const candidate = git(workspace.path, ['rev-parse', '--verify', 'HEAD^{commit}']);
      if (!candidate) throw new Problem('unverifiedFiles');
      const plan = {
        ...assignment, worktree, branch: workspace.branch, base: workspace.base, candidate,
        workflow_revision: flow.revision, workflow_digest: flow.digest,
        knowledge_digest: digest([record.raw, manifest, flow.digest]),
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
