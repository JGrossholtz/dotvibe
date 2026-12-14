import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { parse } from 'yaml';
import { priority, ranking, regularOrder } from './priority.js';
import { epicColor } from './epic-colors.js';
import { Problem } from './errors.js';
import { abandonPrototype, accessWorkspace } from './experiments.js';
import { git } from './git.js';
import { createTask, exists, loadTicket, type Project, releaseRecord, repository, type TaskInput, ticketRecords } from './tickets.js';

export const digest = (data: string) => createHash('sha256').update(data).digest('hex');

function targets(repo: string) {
  const remotes = git(repo, ['remote'])?.split('\n').filter(Boolean) ?? [];
  const refs = git(repo, ['for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads', 'refs/remotes']);
  if (refs === null) throw new Problem('invalidRepo');
  const choices: { remote?: string; branch: string; oid: string }[] = [];
  for (const row of refs.split('\n')) {
    const [name, oid] = row.split(' ');
    if (!name || !oid) continue;
    if (name.startsWith('refs/heads/')) choices.push({ branch: name.slice(11), oid });
    else {
      const remote = remotes.find(r => name.startsWith('refs/remotes/' + r + '/'));
      if (remote && !name.endsWith('/HEAD')) choices.push({ remote, branch: name.slice(14 + remote.length), oid });
    }
  }
  return choices;
}

function readYaml(path: string) {
  if (exists(path, 'file')) return parse(readFileSync(path, 'utf8'), { maxAliasCount: 0 });
}

export function board(project: Project) {
  const source = repository(project);
  const manifest = readYaml(join(project.knowledge, 'project.yaml'));
  const workflow = readYaml(join(project.knowledge, 'workflow.yaml'));
  const { data: plan } = ranking(project);
  const records = ticketRecords(project);
  const epics = new Map(records.filter(record => record.ticket.kind === 'epic')
    .map(({ ticket }) => [ticket.id, { id: ticket.id, title: ticket.title, color: epicColor(ticket.id, ticket.epic_color) }]));
  const tickets = records.map(({ ticket, body, raw }) => ({
    ...ticket, epic: ticket.parent ? epics.get(ticket.parent) : undefined, ...priority(plan, ticket), description: body.replace(/^\s*# Description\r?\n+/, '').trimEnd(), revision: digest(raw)
  }));
  const version_order = [...plan.version_order];
  for (const id of [...new Set(tickets.map(t => t.target_version))].sort()) {
    if (!version_order.includes(id)) {
      const index = version_order.indexOf(null);
      version_order.splice(index === -1 ? version_order.length : index, 0, id);
    }
  }
  const urgentRank = (card: typeof tickets[number]) => card.immediate ? plan.immediate.indexOf(card.id) : Infinity;
  tickets.sort((a, b) => urgentRank(a) - urgentRank(b) || version_order.indexOf(a.target_version) - version_order.indexOf(b.target_version)
    || regularOrder(plan, a, b));
  const order = Array.isArray(workflow?.stages) ? workflow.stages.map((s: { id: string }) => s.id)
    : ['backlog', 'spec', 'design', 'dev', 'test', 'fix', 'review', 'validation', 'merge', 'done', 'abandoned'];
  const stages = [...new Set<string>([...order, ...tickets.map(t => t.stage)])];
  const snapshot = {
    project: {
      id: manifest?.id ?? source, name: manifest?.name ?? source, repository: source,
      storage: manifest?.storage ?? 'embedded', default_branch: manifest?.source?.default_branch
    },
    targets: targets(project.repo), version_order, stages, tickets
  };
  return { ...snapshot, revision: digest(JSON.stringify(snapshot)) };
}

export type Board = ReturnType<typeof board>;
export type Card = Board['tickets'][number];

export function boardCommand(db: DatabaseSync, project: Project, home: string, offline: boolean,
  route: string, key: string, revision: string, data: Record<string, unknown>) {
  const fingerprint = digest(JSON.stringify([project.repo, project.knowledge, route, revision, data]));
  const saved = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(key);
  if (saved) {
    if (saved.fingerprint !== fingerprint) throw new Problem('requestConflict');
    if (!saved.result) throw new Problem('uncertainCommand');
    return JSON.parse(String(saved.result));
  }
  const task = /^\/v1\/tickets\/([\w-]+)\/(open|abandon|reopen)$/.exec(route);
  const id = task?.[1];
  const action = task?.[2];
  let apply: () => unknown;
  if (route === '/v1/tickets') {
    const fields = ['type', 'title', 'description', 'priority', 'remote', 'branch', 'workflow', 'targetVersion', 'assignee', 'deadline'];
    if (Object.entries(data).some(([field, value]) => !fields.includes(field) || typeof value !== 'string')) {
      throw new Problem('invalidTask');
    }
    if (revision !== board(project).revision) throw new Problem('concurrentEdit');
    // A selected version may disappear on disk without changing the board revision.
    if (typeof data.targetVersion === 'string' && !releaseRecord(project, data.targetVersion)) {
      throw new Problem('invalidVersion');
    }
    apply = () => createTask(project, data as TaskInput);
  } else if (id && (action === 'open' || action === 'abandon' || action === 'reopen')) {
    const record = loadTicket(project, id);
    if (revision !== digest(record.raw)) throw new Problem('concurrentEdit');
    if (offline && action === 'open' && record.ticket.source.remote) throw new Problem('unverifiedTarget');
    if (action === 'abandon') {
      if (typeof data.reason !== 'string' || Object.keys(data).length !== 1) throw new Problem('missingReason');
      const reason = data.reason;
      apply = () => abandonPrototype(project, id, home, reason);
    } else {
      if (Object.keys(data).length) throw new Problem('invalidTask');
      apply = () => accessWorkspace(project, id, home, action);
    }
  } else throw new Problem('invalidTask');

  db.prepare('INSERT INTO commands(id, fingerprint) VALUES(?, ?)').run(key, fingerprint);
  let result;
  try {
    result = apply();
  } catch (error) {
    if (error instanceof Problem && !['storage', 'workspaceCreate'].includes(error.code)) {
      db.prepare('DELETE FROM commands WHERE id = ?').run(key);
    }
    throw error;
  }
  db.prepare('UPDATE commands SET result = ? WHERE id = ?').run(JSON.stringify(result), key);
  return result;
}
