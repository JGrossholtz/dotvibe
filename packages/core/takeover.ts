import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { digest } from './board.js';
import { changes } from './checkpoint.js';
import { knowledgeDigest } from './clarification.js';
import { Problem } from './errors.js';
import { fingerprint } from './fingerprint.js';
import { thread, viewerAuthor } from './thread.js';
import type { Project } from './tickets.js';
import type { localTurns } from './turns.js';
import { pinnedWorkflow } from './workflow.js';
import { withWorkspace } from './worktrees.js';

type Owner = { root: string; id: string };
type Turns = ReturnType<typeof localTurns>;
type Event = {
  run_id: string; action: 'pause' | 'resume'; at: string; actor: string;
  ticket: string; stage: string; visit_id: string; workflow_revision: string;
  candidate: string; workspace_digest: string; knowledge_digest: string; automation_run: string | null;
};
type Claim = { run_id: string; revision: string; events: Event[] };
const hash = (value: unknown) => digest(JSON.stringify(value));

export function takeovers(db: DatabaseSync, owner: Owner, turns: Turns) {
  function inspect(project: Project, id: string) {
    const timeline = thread(db, project, id, owner.id);
    return withWorkspace(project, id, owner.root, 'inspect', (workspace, record, _, worktree) => {
      const { ticket, body, raw } = record;
      if (ticket.workflow !== 'standard-sdd' || !ticket.visit_id || !ticket.context_id
          || !worktree || ticket.selected_worker !== owner.id || digest(raw) !== timeline.snapshot.revision) {
        throw new Problem('takeoverUnavailable');
      }
      const flow = pinnedWorkflow(project, ticket);
      const stage = flow.stages.find(s => s.id === ticket.stage);
      if (!stage || stage.mode === 'terminal') throw new Problem('takeoverUnavailable');
      const scope = 'takeover:' + worktree;
      const rows = db.prepare('SELECT request, result FROM action_runs WHERE scope = ? ORDER BY rowid').all(scope);
      const claims: Claim[] = rows.map(row => JSON.parse(String(row.result ?? row.request)));
      const held = !rows.at(-1)?.result ? claims.at(-1) : undefined;
      const outstanding = db.prepare('SELECT revision FROM action_runs WHERE worktree = ? AND result IS NULL AND scope <> ?')
        .all(worktree, scope);
      const active = outstanding.length === 1 ? turns.list(project, id).find(r => r.revision === outstanding[0]!.revision) : undefined;
      const verified = !outstanding.length || (active && ['running', 'cancelling'].includes(active.status));
      const sameVisit = !held || (held.events[0]?.ticket === id && held.events[0].visit_id === ticket.visit_id
        && held.events[0].stage === ticket.stage && held.events[0].workflow_revision === flow.revision);
      const phase = !verified || !sameVisit || (!active && ticket.status === 'working') ? 'uncertain'
        : active ? held ? 'stopping' : 'busy' : held ? 'paused' : 'automatic';
      const state = fingerprint(workspace);
      const checkpoint = {
        ticket: id, stage: stage.id, visit_id: ticket.visit_id, workflow_revision: flow.revision,
        candidate: state.candidate, workspace_digest: hash(state), knowledge_digest: knowledgeDigest(project, ticket, body),
        automation_run: active?.run_id ?? null
      };
      const edits = changes(workspace, state.candidate);
      if (hash(fingerprint(workspace)) !== checkpoint.workspace_digest) throw new Problem('takeoverChanged');
      const history = claims.flatMap(item => item.events);
      const view = {
        ...checkpoint, ...edits, phase, worker: owner.id, branch: workspace.branch, status: ticket.status,
        run_id: held?.run_id ?? null, history
      };
      const revision = hash([timeline.scope, worktree, raw, view, timeline.snapshot.messages.at(-1)?.id]);
      return { view: { ...view, revision }, active, scope, worktree, held, checkpoint };
    });
  }

  function command(project: Project, id: string, key: string, expected: string, input: Record<string, unknown>) {
    const { action } = input;
    if (Object.keys(input).length !== 1 || (action !== 'pause' && action !== 'resume')) throw new Problem('invalidRequest');
    const fingerprint = hash([project.repo, project.knowledge, id, 'takeover', action, expected]);
    const prior = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(key);
    if (prior) {
      if (prior.fingerprint !== fingerprint) throw new Problem('requestConflict');
      return JSON.parse(String(prior.result)) as Event;
    }
    const { view, active, scope, worktree, held, checkpoint } = inspect(project, id);
    if (view.revision !== expected) throw new Problem('takeoverChanged');
    if (action === 'pause' ? !['automatic', 'busy'].includes(view.phase) : view.phase !== 'paused') {
      throw new Problem('takeoverUnavailable');
    }
    const claim: Claim = held ?? { run_id: 'run-' + randomUUID(), revision: expected, events: [] };
    const event: Event = { ...checkpoint, action, actor: viewerAuthor, run_id: claim.run_id, at: new Date().toISOString() };
    claim.events.push(event);

    // Fence this workspace before asking the supervisor to stop. Its independent run stays reserved until close.
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!held) db.prepare('INSERT INTO action_runs VALUES (?, ?, ?, ?, NULL)').run(expected, scope, worktree, JSON.stringify(claim));
      else db.prepare('UPDATE action_runs SET result = ? WHERE revision = ?').run(JSON.stringify(claim), claim.revision);
      db.prepare('INSERT INTO commands VALUES (?, ?, ?)').run(key, fingerprint, JSON.stringify(event));
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    if (active) turns.cancel(project, id, active.run_id, active.revision);
    return event;
  }
  return { view: (project: Project, id: string) => inspect(project, id).view, command };
}
