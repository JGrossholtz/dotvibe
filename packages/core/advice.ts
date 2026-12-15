import type { DatabaseSync } from 'node:sqlite';
import { assignedStage } from './agent-options.js';
import { digest } from './board.js';
import { specInstructions } from './clarification.js';
import { Problem } from './errors.js';
import { git } from './git.js';
import type { Binding } from './sessions.js';
import type { Project, Ticket } from './tickets.js';
import type { Turn } from './turns.js';
import { agentWorkflow } from './verified-workflow.js';
import type { Workflow } from './workflow.js';

export type Advice = {
  visit: string; group: string; mode: 'resume' | 'fresh'; candidate: string;
  source: string; binding: string; session_visit: string;
};

// Only the provider thread comes from the earlier visit. The current candidate, tools,
// stage prompt and human authorization are verified again for every read-only request.
export function adviceSession(db: DatabaseSync, project: Project, ticket: Ticket, route: Workflow,
  prior: Turn[], current: Binding, folder: string, context: (turn: Turn) => string) {
  const group = current.session_group;
  const start = { visit: ticket.visit_id!, group, candidate: current.workspace.candidate };
  const last = prior.find(t => t.workflow_digest === route.digest && t.profile === current.agent_id &&
    (t.discussion || t.advice?.group === group));
  const origin = last?.advice ? prior.find(t => t.workflow_digest === route.digest && t.profile === current.agent_id &&
    (t.discussion?.binding === last.advice!.binding || (t.advice?.mode === 'fresh' && t.advice.binding === last.advice!.binding))) : last;
  if (last && !origin) throw new Problem('sessionConflict');
  const history = origin && agentWorkflow(project, ticket, route, origin);
  const spec = history?.stages.map(assignedStage).find(s => s.id === 'spec');
  const fromSpec = origin?.discussion && spec?.agent_id === current.agent_id && (spec.session_group ?? 'default') === group;
  const key = JSON.stringify([current.agent_id, group]);
  if (!last || !origin || !history || (!fromSpec && !origin.advice)) {
    const binding = { ...current, session_group: key };
    const advice: Advice = { ...start, mode: 'fresh', source: ticket.stage, session_visit: start.visit,
      binding: digest(JSON.stringify(binding)) };
    return { advice, binding };
  }
  const source = origin.advice?.source ?? 'spec';
  const visit = origin.advice?.session_visit ?? origin.discussion!.visit;
  const role = fromSpec ? 'analysis' : 'advice';
  const scope = JSON.stringify([current.project, ticket.id, role, fromSpec ? spec?.session_group ?? 'spec' : key]);
  const row = db.prepare('SELECT binding, visit FROM native_sessions WHERE scope = ?').get(scope);
  const expected = last.advice?.binding ?? last.discussion!.binding;
  const profile = history.profiles.find(p => p.id === current.agent_id);
  if (!row || row.visit !== visit || last.status !== 'completed' || !profile ||
      digest(String(row.binding)) !== expected || (origin.discussion && !origin.discussion.checkpoint)) {
    throw new Problem('sessionConflict');
  }
  const binding: Binding = JSON.parse(String(row.binding));
  const same = ['project', 'ticket', 'worker', 'worktree', 'repository', 'profile_revision',
    'workflow_revision', 'agent_id', 'runner', 'provider', 'model'] as const;
  if (same.some(key => binding[key] !== current[key]) || binding.role !== role ||
      binding.instruction_digest !== digest(specInstructions(project, profile, role !== 'analysis').instructions) ||
      binding.allowed_context !== context(origin) || binding.workspace.base !== current.workspace.base ||
      git(folder, ['merge-base', '--is-ancestor', binding.workspace.candidate, start.candidate]) === null) {
    throw new Problem('sessionConflict');
  }
  const advice: Advice = { ...start, mode: 'resume', source, session_visit: visit, binding: expected };
  return { advice, binding };
}
