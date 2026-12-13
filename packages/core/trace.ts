import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { digest } from './board.js';
import { Problem } from './errors.js';
import { git } from './git.js';
import { criteria, specifications } from './requirements.js';
import { fullId, history, revision, type Revision } from './revisions.js';
import { exists, type Project, repository, ticketRecords, validId } from './tickets.js';
import { worker } from './worker.js';
import { decode, readKnowledge } from './workflow.js';

type Kind = 'ticket' | 'spec' | 'requirement';
type RecordInfo = { id: string; kind: Kind; title: string; parent: string | null; revision?: number; missing?: boolean };
type Source = { repository: string; path: string };
type Snapshot = { head: string | null; read_at: string; shallow: boolean; rows: Revision[] };
type Provenance = 'git_trailers' | 'manual_confirmation' | 'pr_suggestion';
type Link = RecordInfo & { provenance: Provenance[] };
type Note = { author: string; reason: string };
type Commit = Omit<Revision, 'tickets' | 'specs' | 'requirements'> & {
  repository: string; links: Link[]; suggestions: Link[]; pull_request: number | null; confirmation: Note | null;
};
export type TraceQuery = { kind: 'index' } | { kind: 'links'; id: string; subtree: boolean }
  | { kind: 'commit'; repository: string; oid: string };

function identifier(value: unknown) {
  if (typeof value !== 'string' || !validId(value)) throw new Problem('invalidTrace');
  return value;
}

function readRecords(project: Project) {
  const records = new Map<string, RecordInfo>();
  function add(record: RecordInfo) {
    if (records.has(record.id)) throw new Problem('invalidTrace');
    records.set(record.id, record);
  }
  for (const { ticket: { id, title, parent } } of ticketRecords(project)) {
    add({ id, title, parent: parent ?? null, kind: 'ticket' });
  }
  for (const { header, body } of specifications(project.knowledge)) {
    const id = identifier(header.id);
    const parent = header.parent == null ? null : identifier(header.parent);
    if (typeof header.title !== 'string' || typeof header.revision !== 'number'
        || !Number.isSafeInteger(header.revision) || header.revision < 1) throw new Problem('invalidTrace');
    const revision = header.revision;
    add({ id, parent, kind: 'spec', title: header.title, revision });
    for (const rule of criteria(body)) {
      const first = rule.text.split('\n', 1)[0]!;
      const title = first.startsWith('|') ? first.split('|')[2]!.trim() : first.slice(first.indexOf(' — ') + 3);
      add({ id: rule.id, kind: 'requirement', parent: id, title, revision });
    }
  }
  for (let record of records.values()) {
    const seen = new Set([record.id]);
    while (record.parent !== null) {
      const parent = records.get(record.parent);
      if (!parent || seen.has(parent.id) || parent.kind !== (record.kind === 'ticket' ? 'ticket' : 'spec')) {
        throw new Problem('invalidTrace');
      }
      seen.add(parent.id);
      record = parent;
    }
  }
  return records;
}

function sources(project: Project) {
  const source = repository(project);
  const list = [{ repository: source, path: project.repo }];
  if (project.storage === 'external-git') {
    const manifest = decode(readKnowledge(project.knowledge, 'project.yaml'));
    const settings = manifest.knowledge as { id?: string };
    const id = identifier(settings.id ?? source + '-knowledge');
    if (id === source) throw new Problem('invalidTrace');
    list.push({ repository: id, path: dirname(project.knowledge) });
  }
  return list;
}

// Only the Git projection is cached. Re-read editable knowledge, including annotations, for every query.
function snapshot(db: DatabaseSync, scope: string, { repository, path }: Source) {
  const cached = db.prepare('SELECT data FROM histories WHERE scope = ? AND repository = ?').get(scope, repository);
  const previous: Snapshot | undefined = cached && JSON.parse(String(cached.data));
  try {
    const head = git(path, ['rev-parse', '--verify', 'HEAD^{commit}']);
    const shallow = git(path, ['rev-parse', '--is-shallow-repository']);
    if (shallow === null || (head === null && (previous?.head || !git(path, ['symbolic-ref', '-q', 'HEAD'])
        || git(path, ['rev-list', '--all', '--max-count=1']) !== ''))) throw new Problem('traceUnavailable');
    if (previous && head === previous.head && shallow === 'false' && !previous.shallow) {
      return { ...previous, stale: false };
    }
    const extend = head && previous?.head && !previous.shallow && shallow === 'false'
      && git(path, ['merge-base', '--is-ancestor', previous.head, head]) !== null;
    const changes = head ? history(path, head, extend ? previous.head! : undefined) : [];
    const rows = extend ? changes.concat(previous.rows) : changes;
    const next: Snapshot = { rows, head, shallow: shallow === 'true', read_at: new Date().toISOString() };
    db.prepare('INSERT OR REPLACE INTO histories VALUES (?, ?, ?)').run(scope, repository, JSON.stringify(next));
    return { ...next, stale: false };
  } catch (error) {
    if (!(error instanceof Problem) || !previous) throw error;
    return { ...previous, stale: true };
  }
}

function annotate(project: Project, records: Map<string, RecordInfo>, source: Source, rows: Revision[]) {
  const commits = new Map<string, Commit>();
  const warnings: { repository: string; oid: string; code: 'outsideHistory' | 'wrongKind'; id?: string }[] = [];
  function attach(commit: Commit, fields: { tickets?: unknown; specs?: unknown; requirements?: unknown }, via: Provenance) {
    const links = via === 'pr_suggestion' ? commit.suggestions : commit.links;
    for (const [kind, ids] of [['ticket', fields.tickets], ['spec', fields.specs], ['requirement', fields.requirements]] as const) {
      if (ids === undefined) continue;
      if (!Array.isArray(ids)) throw new Problem('invalidTrace');
      for (const value of ids) {
        const id = identifier(value);
        const record = records.get(id) ?? { id, kind, title: '', parent: null, missing: true };
        if (record.kind !== kind) {
          if (via !== 'git_trailers') throw new Problem('invalidTrace');
          warnings.push({ repository, oid: commit.oid, code: 'wrongKind', id });
          continue;
        }
        records.set(id, record);
        const current = links.find(l => l.id === id);
        if (!current) links.push({ ...record, provenance: [via] });
        else if (!current.provenance.includes(via)) current.provenance.push(via);
      }
    }
  }
  const { repository } = source;
  for (const { tickets, specs, requirements, ...row } of rows) {
    const commit: Commit = { repository, ...row, links: [], suggestions: [], pull_request: null, confirmation: null };
    attach(commit, { tickets, specs, requirements }, 'git_trailers');
    commits.set(row.oid, commit);
  }
  const dir = 'trace/commits/' + repository;
  if (['trace', 'trace/commits', dir].every(p => exists(join(project.knowledge, p), 'directory'))) {
    for (const file of readdirSync(join(project.knowledge, dir))) {
      if (!file.endsWith('.yaml')) continue;
      const oid = file.slice(0, -5);
      const note = decode(readKnowledge(project.knowledge, dir + '/' + file));
      if (!fullId(oid) || note.repository !== repository || note.commit !== oid) throw new Problem('invalidTrace');
      const commit = commits.get(oid);
      if (!commit) {
        warnings.push({ repository, oid, code: 'outsideHistory' });
        continue;
      }
      const { author, reason, provenance, pull_request } = note;
      if (provenance === 'git_trailers') continue;
      if ((provenance !== 'manual_confirmation' && provenance !== 'pr_suggestion')
          || typeof author !== 'string' || !author.trim() || typeof reason !== 'string' || !reason.trim()
          || (pull_request != null && (typeof pull_request !== 'number' || !Number.isSafeInteger(pull_request)
            || pull_request < 1))) throw new Problem('invalidTrace');
      attach(commit, note, provenance);
      if (provenance === 'manual_confirmation') {
        commit.confirmation = { author, reason };
        commit.pull_request = pull_request ?? null;
      }
    }
  }
  return { commits: [...commits.values()], warnings };
}

export function indexHistory(project: Project, home: string) {
  const records = readRecords(project);
  const sourcesList = sources(project);
  const root = worker(project, home).root;
  const file = join(root, 'trace.sqlite');
  exists(file, 'file');
  const scope = digest(JSON.stringify([project.repo, project.knowledge]));
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA busy_timeout = 30000; CREATE TABLE IF NOT EXISTS histories ' +
      '(scope TEXT, repository TEXT, data TEXT NOT NULL, PRIMARY KEY(scope, repository)); BEGIN IMMEDIATE');
    const results = sourcesList.map(source => {
      const { rows, ...status } = snapshot(db, scope, source);
      return { status: { repository: source.repository, ...status, commits: rows.length },
        ...annotate(project, records, source, rows) };
    });
    db.exec('COMMIT');
    const context = { repositories: results.map(r => r.status), warnings: results.flatMap(r => r.warnings) };
    const commits = results.flatMap(r => r.commits).sort((a, b) => b.date.localeCompare(a.date));
    return { context, records, commits, sourcesList };
  } finally {
    db.close();
  }
}

export function trace(project: Project, home: string, query: TraceQuery) {
  const { records, commits, context, sourcesList } = indexHistory(project, home);
  if (query.kind === 'index') {
    return { kind: query.kind, ...context, records: [...records.values()].filter(r => !r.missing).length,
      links: commits.reduce((n, c) => n + c.links.length, 0) };
  }
  if (query.kind === 'commit') {
    const commit = commits.find(c => c.repository === query.repository && c.oid === query.oid);
    if (!commit) throw new Problem('invalidRevision');
    const source = sourcesList.find(s => s.repository === commit.repository)!;
    return { kind: query.kind, ...context, commit, ...revision(source.path, commit) };
  }
  const record = records.get(query.id);
  if (!record) throw new Problem('missingTrace');
  const targets = new Set([record.id]);
  if (query.subtree) {
    for (const id of targets) {
      for (const child of records.values()) if (child.parent === id) targets.add(child.id);
    }
  }
  function reverse(field: 'links' | 'suggestions') {
    return commits.flatMap(c => {
      const selected = c[field].filter(l => targets.has(l.id));
      if (!selected.length) return [];
      return [{ repository: c.repository, oid: c.oid, summary: c.summary, author: c.author, date: c.date,
        matched: selected.map(l => l.id), provenance: selected.map(({ id, provenance }) => ({ id, provenance })) }];
    });
  }
  return { kind: query.kind, ...context, record, subtree: query.subtree, commits: reverse('links'),
    suggestions: reverse('suggestions') };
}
