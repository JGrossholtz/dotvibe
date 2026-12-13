import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { digest } from './board.js';
import { Problem } from './errors.js';
import { exists, type Project, ticketRecords, validId } from './tickets.js';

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

function readVersion(root: string, id: string) {
  const file = join(root, id + '.yaml');
  if (!validId(id) || !exists(file, 'file')) throw new Problem('invalidVersion');
  const raw = readFileSync(file, 'utf8');
  const data = decode(raw);
  if (data?.schema_version !== 1 || data.id !== id || typeof data.name !== 'string'
      || typeof data.state !== 'string') throw new Problem('invalidBacklog');
  const dir = join(root, id);
  const shipped = !!data.manifest || (exists(dir, 'directory') && exists(join(dir, 'manifest.yaml'), 'file'));
  const field = (name: string): string | null => typeof data[name] === 'string' ? data[name] : null;
  const version = {
    id, name: String(data.name), state: String(data.state), description: field('description') ?? field('objective') ?? '',
    target_date: field('target_date'), owner: field('owner'), suggested_branch: field('suggested_branch'),
    milestone: field('milestone'), frozen: shipped || !['planned', 'preparing', 'exploratory'].includes(data.state)
  };
  return { file, version, raw };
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
      if (name.endsWith('.yaml')) versions.set(name.slice(0, -5), readVersion(releases, name.slice(0, -5)));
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
      return { ...ticket, rank: last, split, later_dependencies };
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
