import { createHash, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Problem } from './errors.js';

export const reviewInputs = [
  'approved_criteria', 'approved_decisions', 'related_contracts', 'candidate_diff', 'permitted_source', 'test_evidence'
] as const;
const fields = ['project', 'ticket', 'context_id', 'worker', 'repository', 'worktree', 'runner', 'role',
  'agent_id', 'profile_revision', 'session_group', 'provider', 'model', 'workflow_revision', 'instruction_digest',
  'allowed_context', 'allowed_tools'] as const;
const stateFields = ['base', 'candidate', 'knowledge', 'tracked', 'untracked'] as const;
export type WorkspaceState = Record<typeof stateFields[number], string>;
export type Binding = Record<typeof fields[number], string> & { workspace: WorkspaceState };
type Checks = Partial<Record<'exclusive' | 'process_reconciled' | 'workspace_verified' | 'checkpoint_ready'
  | 'first_visit' | 'resume_available' | 'handoff_verified' | 'review_scope_enforced' | 'force_fresh', boolean>>;
export type SessionRequest = { policy: string; visit: string; binding: Binding; checks: Checks };
type Decision = {
  mode: 'none' | 'pause' | 'fresh' | 'resume' | 'fresh_independent';
  reason: string;
  inputs: string[];
};
type Plan = { decision: Decision; launch?: { run_id: string; resumeHandle(): string | undefined } };
type Previous = { binding: Binding; visit: string; handle: string };

function present(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function complete(state: WorkspaceState) {
  return stateFields.every(key => present(state?.[key]));
}

const pause = (reason: string): Decision => ({ mode: 'pause', reason, inputs: [] });

function choose({ policy, visit, binding, checks }: SessionRequest, previous?: Previous): Decision {
  if (policy === 'fresh_independent') {
    if (binding.role !== 'reviewer' || checks.review_scope_enforced !== true) return pause('review_scope_unavailable');
    return { mode: 'fresh_independent', reason: 'isolated_review', inputs: [...reviewInputs] };
  }
  if (binding.role === 'reviewer') return pause('independent_review_required');
  if ((!previous && checks.first_visit === true) || (policy === 'fresh' && previous && visit !== previous.visit)) {
    return { mode: 'fresh', reason: previous ? 'new_visit' : 'first_visit', inputs: ['current_role_context'] };
  }
  let reason = 'no_bound_session';
  if (checks.force_fresh === true) {
    reason = 'explicit_fresh';
  } else if (previous) {
    const changed = fields.find(key => binding[key] !== previous.binding[key]);
    if (changed) reason = 'changed_' + changed;
    else if (stateFields.some(key => binding.workspace[key] !== previous.binding.workspace[key])) reason = 'changed_workspace';
    else if (!present(previous.handle) || checks.resume_available !== true) reason = 'resume_unavailable';
    else return { mode: 'resume', reason: 'compatible', inputs: ['verified_updates'] };
  }
  if (checks.handoff_verified !== true) return pause(reason + '_handoff_required');
  return { mode: 'fresh', reason, inputs: ['current_role_context', 'verified_handoff'] };
}

// Internal worker API. The caller verifies the workspace, holds its writer lock and enforces the returned scope.
// A committed reservation outlives a crash. Only a reconciled outcome can release it.
export class Sessions {
  constructor(private readonly db: DatabaseSync) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS session_claims (
        run_id TEXT PRIMARY KEY, scope TEXT UNIQUE, worktree TEXT UNIQUE, visit TEXT, binding TEXT, mode TEXT
      ) STRICT;
      CREATE TABLE IF NOT EXISTS native_sessions (
        scope TEXT PRIMARY KEY, visit TEXT, binding TEXT, handle TEXT UNIQUE NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS seen_handles (digest TEXT PRIMARY KEY) STRICT;
      CREATE TABLE IF NOT EXISTS thread_leases (run TEXT PRIMARY KEY, handle TEXT UNIQUE NOT NULL) STRICT;
    `);
  }

  private atomic<T>(action: () => T): T {
    if (this.db.isTransaction) return action();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = action();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  reserve(request: SessionRequest): Plan {
    const { policy, binding, visit, checks } = request;
    if (policy === 'none') return { decision: { mode: 'none', reason: 'no_agent_stage', inputs: [] } };
    if (!['fresh', 'resume_if_compatible', 'fresh_independent'].includes(policy)) return { decision: pause('unknown_policy') };
    if (checks?.process_reconciled !== true) return { decision: pause('process_uncertain') };
    if (checks.exclusive !== true) return { decision: pause('access_not_exclusive') };
    if (checks.checkpoint_ready !== true) return { decision: pause('checkpoint_pending') };
    if (checks.workspace_verified !== true || !present(visit) || !fields.every(key => present(binding?.[key]))
        || !complete(binding.workspace)) return { decision: pause('unverified_state') };

    const scope = JSON.stringify([binding.project, binding.ticket, binding.role, binding.session_group]);
    return this.atomic(() => {
      const outstanding = this.db.prepare('SELECT 1 FROM session_claims WHERE scope = ? OR worktree = ?');
      if (outstanding.get(scope, binding.worktree)) return { decision: pause('process_uncertain') };
      const row = this.db.prepare('SELECT * FROM native_sessions WHERE scope = ?').get(scope);
      const previous = row && { visit: String(row.visit), binding: JSON.parse(String(row.binding)), handle: String(row.handle) };
      const decision = choose(request, previous);
      if (decision.mode === 'pause') return { decision };
      const run_id = 'run-' + randomUUID();
      this.db.prepare('INSERT INTO session_claims VALUES (?, ?, ?, ?, ?, ?)')
        .run(run_id, scope, binding.worktree, visit, JSON.stringify(binding), decision.mode);
      const handle = decision.mode === 'resume' ? previous?.handle : undefined;
      return { decision, launch: { run_id, resumeHandle: () => handle } };
    });
  }

  // Claim the native thread before sending input, including a runner's first reply to thread/start.
  verify(run: string, handle: string) {
    const row = this.db.prepare('SELECT * FROM session_claims WHERE run_id = ?').get(run);
    if (!row || !present(handle)) throw new Problem('sessionConflict');
    if (row.mode === 'resume') {
      const current = this.db.prepare('SELECT handle FROM native_sessions WHERE scope = ?').get(row.scope!);
      if (current?.handle !== handle) throw new Problem('sessionConflict');
    } else {
      const digest = createHash('sha256').update(handle).digest('hex');
      if (this.db.prepare('SELECT 1 FROM seen_handles WHERE digest = ?').get(digest)) throw new Problem('sessionConflict');
    }
    const result = this.db.prepare('INSERT OR IGNORE INTO thread_leases VALUES (?, ?)').run(run, handle);
    if (!result.changes) throw new Problem('sessionConflict');
  }

  finish(run: string, workspace: WorkspaceState, handle: string) {
    if (!complete(workspace) || !present(handle)) throw new Problem('sessionConflict');
    this.atomic(() => {
      const row = this.db.prepare('SELECT * FROM session_claims WHERE run_id = ?').get(run);
      if (!row) throw new Problem('sessionConflict');
      const lease = this.db.prepare('SELECT handle FROM thread_leases WHERE run = ?').get(run);
      if (lease && lease.handle !== handle) throw new Problem('sessionConflict');
      const binding = { ...JSON.parse(String(row.binding)), workspace };
      if (row.mode === 'resume') {
        const previous = this.db.prepare('SELECT handle FROM native_sessions WHERE scope = ?').get(row.scope!);
        if (previous?.handle !== handle) throw new Problem('sessionConflict');
      } else {
        const digest = createHash('sha256').update(handle).digest('hex');
        const result = this.db.prepare('INSERT OR IGNORE INTO seen_handles VALUES (?)').run(digest);
        if (!result.changes) throw new Problem('sessionConflict');
      }
      this.db.prepare(`INSERT INTO native_sessions VALUES (?, ?, ?, ?) ON CONFLICT(scope)
        DO UPDATE SET visit = excluded.visit, binding = excluded.binding, handle = excluded.handle`)
        .run(row.scope!, row.visit!, JSON.stringify(binding), handle);
      this.db.prepare('DELETE FROM thread_leases WHERE run = ?').run(run);
      this.db.prepare('DELETE FROM session_claims WHERE run_id = ?').run(run);
    });
  }

  // The adapter observed process exit. Never resume a thread with an uncertain input cursor.
  interrupted(run: string) {
    this.atomic(() => {
      const row = this.db.prepare('SELECT scope FROM session_claims WHERE run_id = ?').get(run);
      if (!row) throw new Problem('sessionConflict');
      const lease = this.db.prepare('SELECT handle FROM thread_leases WHERE run = ?').get(run);
      if (lease) {
        this.db.prepare('INSERT OR IGNORE INTO seen_handles VALUES (?)')
          .run(createHash('sha256').update(String(lease.handle)).digest('hex'));
      }
      this.db.prepare('DELETE FROM native_sessions WHERE scope = ?').run(row.scope!);
      this.db.prepare('DELETE FROM thread_leases WHERE run = ?').run(run);
      this.db.prepare('DELETE FROM session_claims WHERE run_id = ?').run(run);
    });
  }

  cancelBeforeLaunch(run: string) {
    const result = this.db.prepare(`DELETE FROM session_claims WHERE run_id = ?
      AND NOT EXISTS (SELECT 1 FROM thread_leases WHERE run = ?)`).run(run, run);
    if (!result.changes) throw new Problem('sessionConflict');
  }
}
