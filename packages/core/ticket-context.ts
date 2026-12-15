import { advisory, assignedStage } from './agent-options.js';
import type { Turn } from './turns.js';
import { agentWorkflow } from './verified-workflow.js';
import { architecture } from './record-links.js';
import { taskEntry } from './task-entry.js';
import { type Project, type Ticket, loadTicket, releaseRecord, validId } from './tickets.js';
import { loadWorkflow, pinnedWorkflow, sources, type Workflow } from './workflow.js';

type Fields = Record<string, string>;
export type Definition = { id: string; title: string; fields: Fields; via?: string[] };

const attributes = ['role', 'description', 'responsibility', 'code', 'operation', 'source', 'target',
  'from', 'to', 'mechanism', 'protocol', 'data', 'policy', 'error', 'version'];

// Read only documented fields. A relationship through a requirement is distinct from an explicit change.
export function definitions(model: Record<string, unknown>, ticket?: Ticket) {
  const explicit = new Set([...(ticket?.blocks ?? []), ...(ticket?.interfaces ?? [])]);
  const rows = new Map<string, Definition>();
  for (const list of [model.blocks, model.interfaces, model.classes]) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (typeof item?.id !== 'string' || !validId(item.id)) continue;
      const via = ticket?.requirements?.filter(id => Array.isArray(item.requirements) && item.requirements.includes(id));
      const direct = explicit.has(item.id);
      if (ticket && !direct && !via?.length) continue;
      if (rows.has(item.id)) throw new Error('Duplicate architecture identifier');
      const fields: Fields = {};
      for (const key of attributes) {
        const value = item[key];
        if (typeof value === 'string' || typeof value === 'number') fields[key] = String(value);
      }
      if (!ticket && typeof model.source === 'string') fields.code = model.source;
      const title = typeof item.name === 'string' ? item.name :
        fields.from && fields.to ? fields.from + ' → ' + fields.to : item.id;
      rows.set(item.id, { id: item.id, title, fields, ...(!direct && via?.length && { via }) });
    }
  }
  return [...rows.values()];
}

export function targetName(project: Project, ticket: Ticket): string | undefined {
  if (!ticket.target_version) return;
  try { return releaseRecord(project, ticket.target_version)?.data.name; }
  catch { return; }
}

export function stageAgent(workflow: Pick<Workflow, 'stages' | 'profiles'>, id: string) {
  const stage = workflow.stages.map(assignedStage).find(step => step.id === id);
  const profile = stage && workflow.profiles.find(agent => agent.id === stage.agent_id);
  if (!stage || !profile) return;
  return { name: profile.name, runner: profile.runner, model: profile.model, effort: stage.effort ?? profile.effort,
    ...(advisory(stage) && stage.assigned_agent && { advisor: true }),
    session: advisory(stage) && stage.assigned_agent ? 'resume_if_compatible' : stage.session_policy };
}

function routeFor(project: Project, ticket: Ticket) {
  try {
    const route = ticket.workflow_snapshot ? pinnedWorkflow(project, ticket)
      : loadWorkflow(project, sources(project, ticket.workflow === 'prototype'));
    if (route.id === ticket.workflow && route.revision === ticket.workflow_revision) return route;
  } catch { /* Leave the position unavailable if the pin cannot be verified. */ }
}

export function ticketContext(project: Project, id: string, owner: { root: string; id: string }, runs: Turn[] = []) {
  const record = loadTicket(project, id);
  const { ticket } = record;
  const route = routeFor(project, ticket);
  const previous = runs.find(r => (r.discussion ?? r.implementation)?.visit === ticket.visit_id && ticket.visit_id);
  let agent;
  try { agent = route && stageAgent(agentWorkflow(project, ticket, route, previous), ticket.stage); }
  catch { /* Leave the agent unavailable if its snapshot is missing. */ }
  const context = { entry: taskEntry(project, record, owner), stages: route?.stages.map(s => s.id), agent,
    version: targetName(project, ticket) };
  try {
    const model = architecture(project.knowledge);
    return { ...context, file: model?.file, definitions: model ? definitions(model.data, ticket) : [] };
  } catch {
    return { ...context, definitions: null };
  }
}
