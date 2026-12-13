import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { Problem } from './errors.js';
import { exists, type Project, type Ticket, utcTime, validId, writeAtomic } from './tickets.js';

type PriorityEvent = {
  ticket: string; actor: string; at: string; action: 'make_immediate' | 'restore_priority' | 'closed';
};

export type Target = string | null;
type Plan = {
  immediate_history?: PriorityEvent[];
  schema_version: 1; revision: number; version_order: Target[]; ranks: Record<string, number>; immediate: string[];
};
export const valid = (value: unknown): value is string => typeof value === 'string' && validId(value);
export const target = (value: unknown): value is Target => value === null || valid(value);
const unique = (values: unknown[], check: (v: unknown) => boolean) =>
  Array.isArray(values) && values.every(check) && new Set(values).size === values.length;

export function decode(raw: string) {
  try {
    return parse(raw, { maxAliasCount: 0 });
  } catch {
    throw new Problem('invalidBacklog');
  }
}

function readPlan(raw: string | null): Plan {
  if (raw === null) return { schema_version: 1, revision: 0, version_order: [null], ranks: {}, immediate: [] };
  const data = decode(raw);
  if (data?.schema_version !== 1 || !Number.isSafeInteger(data.revision) || data.revision < 0
    || !unique(data.version_order, target) || !data.version_order.includes(null)
    || !unique(data.immediate, valid) || !data.ranks || typeof data.ranks !== 'object' || Array.isArray(data.ranks)
    || Object.entries(data.ranks).some(([id, rank]) => !validId(id) || !Number.isFinite(rank))) {
    throw new Problem('invalidBacklog');
  }
  const history = data.immediate_history;
  if (history !== undefined && (!Array.isArray(history) || history.some((event: PriorityEvent) =>
    !valid(event?.ticket) || !utcTime(event.at) || typeof event.actor !== 'string'
      || !['make_immediate', 'restore_priority', 'closed'].includes(event.action)))) throw new Problem('invalidBacklog');
  return data;
}

export function ranking(project: Project) {
  const planning = join(project.knowledge, 'planning');
  const file = join(planning, 'backlog.yaml');
  const raw = exists(planning, 'directory') && exists(file, 'file') ? readFileSync(file, 'utf8') : null;
  return { file, raw, data: readPlan(raw) };
}

export function rankOf(plan: Plan, id: string) {
  return Object.hasOwn(plan.ranks, id) ? plan.ranks[id]! : Infinity;
}

export function regularOrder(plan: Plan, a: Ticket, b: Ticket) {
  const left = rankOf(plan, a.id), right = rankOf(plan, b.id);
  if (left !== right) return left - right;
  if (left === Infinity && a.priority !== b.priority) return a.priority < b.priority ? -1 : 1;
  return a.id === b.id ? 0 : a.id < b.id ? -1 : 1;
}

export function closed(ticket: Ticket) {
  return ['done', 'abandoned'].includes(ticket.stage) || ['done', 'closed', 'abandoned', 'canceled'].includes(ticket.status);
}

export function priority(plan: Plan, ticket: Ticket) {
  return {
    closed: closed(ticket), immediate: !closed(ticket) && plan.immediate.includes(ticket.id),
    priority_history: (plan.immediate_history ?? []).filter(event => event.ticket === ticket.id)
  };
}

export function setPriority(plan: Plan, ticket: Ticket, action: PriorityEvent['action'], actor: string) {
  const id = ticket.id;
  const promote = action === 'make_immediate';
  if ((action !== 'closed' && closed(ticket)) || plan.immediate.includes(id) === promote) {
    throw new Problem('priorityChanged');
  }
  if (promote) plan.immediate.push(id);
  else plan.immediate.splice(plan.immediate.indexOf(id), 1);
  (plan.immediate_history ??= []).push({ ticket: id, actor, action, at: new Date().toISOString() });
}

// End an active override when the workflow closes the ticket. A retried close is harmless.
export function endPriority(project: Project, ticket: Ticket) {
  const { file, raw, data } = ranking(project);
  if (!data.immediate.includes(ticket.id)) return;
  setPriority(data, ticket, 'closed', 'system:workflow');
  data.revision++;
  if (readFileSync(file, 'utf8') !== raw) throw new Problem('stalePlan');
  writeAtomic(file, stringify(data, { compat: 'yaml-1.1' }));
}
