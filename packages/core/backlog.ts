import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { parse, stringify } from 'yaml';
import { type Change, recoverPlan, savePlan } from './planning-writes.js';
import { digest } from './board.js';
import { Problem } from './errors.js';
import { exists, type Project, releaseRecord, ticketRecords, utcTime, validId } from './tickets.js';

type Target = string | null;
type Plan = {
  schema_version: 1; revision: number; version_order: Target[]; ranks: Record<string, number>; immediate: string[];
};
const valid = (value: unknown): value is string => typeof value === 'string' && validId(value);
const target = (value: unknown): value is Target => value === null || valid(value);
const unique = (values: unknown[], check: (v: unknown) => boolean) =>
  Array.isArray(values) && values.every(check) && new Set(values).size === values.length;

function decode(raw: string) {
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
  return data;
}

function readVersion(project: Project, id: string) {
  const record = releaseRecord(project, id);
  if (!record) throw new Problem('invalidVersion');
  const { data, raw, frozen } = record;
  const field = (name: string): string | null => typeof data[name] === 'string' ? data[name] : null;
  const version = {
    id, name: String(data.name), state: String(data.state), description: field('description') ?? field('objective') ?? '',
    target_date: field('target_date'), owner: field('owner'), suggested_branch: field('suggested_branch'),
    milestone: field('milestone'), frozen
  };
  return { version, raw };
}

function readPlanning(project: Project) {
  const planning = join(project.knowledge, 'planning');
  const file = join(planning, 'backlog.yaml');
  const raw = exists(planning, 'directory') && exists(file, 'file') ? readFileSync(file, 'utf8') : null;
  const data = readPlan(raw);
  const releases = join(project.knowledge, 'releases');
  const versions = new Map<string, ReturnType<typeof readVersion>>();
  if (exists(releases, 'directory')) {
    for (const name of readdirSync(releases).sort()) {
      if (name.endsWith('.yaml')) versions.set(name.slice(0, -5), readVersion(project, name.slice(0, -5)));
    }
  }
  const records = ticketRecords(project);
  const cards = records.map(record => record.ticket);
  for (const ticket of cards) {
    if (!target(ticket.target_version) || !Array.isArray(ticket.depends_on) || !ticket.depends_on.every(valid)) {
      throw new Problem('invalidTicket');
    }
  }
  const byId = new Map(cards.map(ticket => [ticket.id, ticket]));
  const order = [...data.version_order];
  const discovered = new Set([...versions.keys(), ...cards.map(ticket => ticket.target_version)]);
  for (const id of [...discovered].sort()) if (!order.includes(id)) order.splice(order.indexOf(null), 0, id);
  const rank = (id: string) => Object.hasOwn(data.ranks, id) ? data.ranks[id]! : Infinity;
  const groups = order.map(id => {
    const version = id ? versions.get(id)?.version ?? null : null;
    const members = cards.filter(ticket => ticket.target_version === id)
      .sort((a, b) => rank(a.id) - rank(b.id) || (a.id < b.id ? -1 : 1));
    let last = 0;
    const tickets = members.map(ticket => {
      const current = rank(ticket.id);
      last = Number.isFinite(current) ? current : last + 100;
      const split = ticket.kind === 'epic' ? cards.filter(child => child.parent === ticket.id && child.target_version !== id)
        .map(child => ({ id: child.id, target_version: child.target_version })) : [];
      const later_dependencies = ticket.depends_on.filter(ref => {
        const dependency = byId.get(ref);
        return !dependency || order.indexOf(dependency.target_version) > order.indexOf(id);
      });
      const branch_warning = !!version?.suggested_branch && version.suggested_branch !== ticket.source.target_branch;
      return { ...ticket, rank: last, split, later_dependencies, branch_warning };
    });
    return { id, version, tickets };
  });
  const revision = digest(JSON.stringify([raw, [...versions.values()].map(item => [item.raw, item.version.frozen]),
    records.map(record => record.raw)]));
  return { file, raw, data, versions, records, view: { revision, groups, immediate: data.immediate } };
}

export function backlog(project: Project) {
  return readPlanning(project).view;
}

export type Backlog = ReturnType<typeof backlog>;

type Snapshot = ReturnType<typeof readPlanning>;
type Command = Record<string, unknown>;

function fields(input: Command, names: string[]) {
  if (Object.keys(input).some(key => !['action', 'id', ...names].includes(key))) throw new Problem('invalidRequest');
}

function editVersion(plan: Snapshot, id: string, input: Command): Change {
  const create = input.action === 'create_version';
  const properties = ['name', 'description', 'target_date', 'owner', 'suggested_branch', 'milestone'];
  fields(input, create ? properties : [...properties, 'state']);
  const existing = plan.versions.get(id);
  if (create && [...plan.versions.keys()].some(key => key.toLowerCase() === id.toLowerCase())) {
    throw new Problem('versionExists');
  }
  if (!create && !existing) throw new Problem('invalidVersion');
  if (existing?.version.frozen) throw new Problem('frozenVersion');
  const data = existing ? decode(existing.raw) : { schema_version: 1, id, state: 'planned' };
  for (const key of properties) {
    const value = input[key];
    if (value === undefined) continue;
    if (value !== null && (typeof value !== 'string' || !value.trim())) throw new Problem('invalidVersion');
    if (key === 'target_date' && value !== null && !utcTime(value + 'T00:00:00Z')) throw new Problem('invalidVersion');
    data[key === 'description' && !('description' in data) ? 'objective' : key] = value;
  }
  if (!data.name || !(data.description ?? data.objective)) throw new Problem('invalidVersion');
  if (input.state !== undefined) {
    if (typeof input.state !== 'string' || !['planned', 'preparing', 'canceled'].includes(input.state)) {
      throw new Problem('invalidVersion');
    }
    if (input.state === 'canceled' && plan.view.groups.find(group => group.id === id)?.tickets.length) {
      throw new Problem('frozenVersion');
    }
    data.state = input.state;
  }
  if (!plan.data.version_order.includes(id)) {
    plan.data.version_order.splice(plan.data.version_order.indexOf(null), 0, id);
  }
  return { kind: 'version', id, before: existing?.raw ?? null, after: stringify(data, { compat: 'yaml-1.1' }) };
}

function position(order: Target[], id: Target, input: Command) {
  const before = Object.hasOwn(input, 'before');
  if (before === Object.hasOwn(input, 'after')) throw new Problem('invalidRequest');
  const anchor = before ? input.before : input.after;
  if (!target(anchor) || anchor === id || !order.includes(anchor)) throw new Problem('invalidRequest');
  if (order.includes(id)) order.splice(order.indexOf(id), 1);
  order.splice(order.indexOf(anchor) + (before ? 0 : 1), 0, id);
}

function moveTicket(plan: Snapshot, id: string, input: Command, actor: string): Change[] {
  fields(input, ['before', 'after', 'target_version', 'reason']);
  const record = plan.records.find(item => item.ticket.id === id);
  if (!record) throw new Problem('missingTicket');
  const ticket = record.ticket;
  const from = ticket.target_version;
  const to = input.target_version;
  const destination = plan.view.groups.find(group => group.id === to);
  if (!target(to) || !destination || (to && !destination.version)) throw new Problem('invalidVersion');
  if ((from && plan.versions.get(from)?.version.frozen) || destination.version?.frozen) throw new Problem('frozenVersion');
  const order: Target[] = destination.tickets.map(task => task.id);
  if ('before' in input || 'after' in input) position(order, id, input);
  else if (from !== to) order.push(id);
  else throw new Problem('invalidRequest');
  order.forEach((key, index) => { plan.data.ranks[key!] = (index + 1) * 100; });
  if (from === to) return [];
  const { reason } = input;
  if (typeof reason !== 'string' || !reason.trim()) throw new Problem('targetReason');
  if (ticket.target_history !== undefined && !Array.isArray(ticket.target_history)) throw new Problem('invalidTicket');
  const event = { from, to, actor, reason, at: new Date().toISOString() };
  const after = record.render({ target_version: to, target_history: [...(ticket.target_history ?? []), event] });
  return [{ kind: 'ticket', id, before: record.raw, after }];
}

function orderVersion(plan: Snapshot, id: Target, input: Command) {
  fields(input, ['before', 'after']);
  const order = plan.data.version_order;
  if (!order.includes(id)) throw new Problem('invalidVersion');
  position(order, id, input);
  if (plan.view.groups.some((group, i) => group.version?.frozen && order[i] !== group.id)) {
    throw new Problem('frozenVersion');
  }
}

export function planCommand(db: DatabaseSync, project: Project, actor: string, key: string, revision: string, input: Command) {
  recoverPlan(db, project);
  const fingerprint = digest(JSON.stringify([project.repo, project.knowledge, '/v1/backlog', actor, revision, input]));
  const saved = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(key);
  if (saved) {
    if (saved.fingerprint !== fingerprint) throw new Problem('requestConflict');
    return JSON.parse(String(saved.result));
  }
  const plan = readPlanning(project);
  if (plan.view.revision !== revision) {
    const problem = new Problem('stalePlan');
    return { code: problem.code, message: problem.message, current: plan.view };
  }
  const { action, id } = input;
  const changes: Change[] = [];
  plan.data.version_order = plan.view.groups.map(group => group.id);
  for (const group of plan.view.groups) {
    for (const ticket of group.tickets) plan.data.ranks[ticket.id] = ticket.rank;
  }
  if (action === 'order_version' && target(id)) orderVersion(plan, id, input);
  else if (action === 'move_ticket' && valid(id)) changes.push(...moveTicket(plan, id, input, actor));
  else if (valid(id) && (action === 'create_version' || action === 'edit_version')) {
    if (action === 'create_version') releaseRecord(project, id);
    changes.push(editVersion(plan, id, input));
  } else throw new Problem('invalidRequest');
  plan.data.revision++;
  changes.push({ kind: 'backlog', id: 'backlog', before: plan.raw, after: stringify(plan.data, { compat: 'yaml-1.1' }) });
  return savePlan(db, project, key, fingerprint, changes, { id, action, plan_revision: plan.data.revision });
}
