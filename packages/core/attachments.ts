import { randomUUID } from 'node:crypto';
import { mkdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual } from 'node:util';
import { parseDocument } from 'yaml';
import { extension, formats, inspected, maxBytes, readBounded } from './attachment-format.js';
import { digest } from './board.js';
import { Problem } from './errors.js';
import { git, localBranch } from './git.js';
import { thread, type Message } from './thread.js';
import { exists, type Project, readTicket, repository, utcTime, validId, writeAtomic } from './tickets.js';
import { privateDirectory } from './worker.js';
import { decode, readKnowledge } from './workflow.js';

type Owner = { id: string; root: string };
type FileInput = ReturnType<typeof inspected>;
export type Attachment = {
  id: string; ticket_id: string; message_id: string; linked_by: string; name: string; worker_id: string;
  storage: 'worker_local'; purpose: 'attachment'; access: 'authorized_reviewers'; run_id: string; test_id: null;
  media_type: string; size_bytes: number; sha256: string; created_at: string; expires_at: string; source_revision: string;
};

const maxQuota = 256 * 1024 * 1024;

export function limits(project: Project) {
  function limit(value: unknown, fallback: number, max: number) {
    if (value === undefined) return fallback;
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0 || value > max) throw new Problem('artifactPolicy');
    return value;
  }
  const settings = decode(readKnowledge(project.knowledge, 'project.yaml')).artifacts;
  const policy = settings === undefined ? {} : settings;
  if (!policy || typeof policy !== 'object' || Array.isArray(policy)) throw new Problem('artifactPolicy');
  const { max_file_bytes, quota_bytes, retention_days } = policy as Record<string, unknown>;
  if (retention_days !== undefined && (!retention_days || typeof retention_days !== 'object'
      || Array.isArray(retention_days))) throw new Problem('artifactPolicy');
  return {
    max_file_bytes: limit(max_file_bytes, maxBytes, maxBytes),
    quota_bytes: limit(quota_bytes, maxQuota, maxQuota),
    days: limit((retention_days as { attachment?: number })?.attachment, 7, Math.floor((Date.UTC(10000, 0, 1) - 1 - Date.now()) / 86400000))
  };
}

function validReference(item: Attachment, link: Message) {
  return typeof item.message_id === 'string' && item.message_id === (link.reply_to ?? link.id) && validId(item.message_id)
    && typeof item.worker_id === 'string' && /^worker-[\w-]{1,128}$/.test(item.worker_id)
    && Number.isSafeInteger(item.size_bytes) && item.size_bytes > 0 && item.size_bytes <= maxBytes
    && utcTime(item.created_at) && utcTime(item.expires_at) && Date.parse(item.expires_at) > Date.parse(item.created_at)
    && typeof item.sha256 === 'string' && /^[a-f0-9]{64}$/.test(item.sha256)
    && typeof item.source_revision === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(item.source_revision)
    && Object.values<string>(formats).includes(item.media_type);
}

function manifest(root: string) {
  const dir = join(root, 'artifacts');
  const file = join(dir, 'manifest.yaml');
  function load() {
    return exists(dir, 'directory') && exists(file, 'file') ? readKnowledge(root, 'artifacts/manifest.yaml') : 'artifacts: []\n';
  }
  const raw = load();
  const items = decode(raw).artifacts;
  if (!Array.isArray(items)) throw new Problem('artifactCorrupt');
  const byId = new Map<string, Attachment>();
  for (const item of items) {
    if (typeof item?.id !== 'string' || byId.has(item.id)) throw new Problem('artifactCorrupt');
    byId.set(item.id, item);
  }
  function publish(item: Attachment) {
    const saved = byId.get(item.id);
    if (saved && !isDeepStrictEqual(saved, item)) throw new Problem('artifactCorrupt');
    if (saved) return;
    if (!exists(dir, 'directory')) mkdirSync(dir);
    const doc = parseDocument(raw);
    doc.addIn(['artifacts'], item);
    if (load() !== raw) throw new Problem('concurrentEdit');
    writeAtomic(file, doc.toString({ lineWidth: 0 }));
  }
  return { byId, publish };
}

// Never resolve paths from imported YAML. Only generated IDs from the local inventory reach disk.
function pathFor(owner: Owner, scope: string, item: Attachment, create = false) {
  let dir = owner.root;
  for (const part of ['artifacts', scope, item.run_id, item.id]) {
    if (!validId(part)) throw new Problem('unsafePath');
    dir = join(dir, part);
    if (create) privateDirectory(dir);
    else if (!exists(dir, 'directory')) throw new Problem('artifactMissing');
  }
  return join(dir, 'payload.' + extension(item.name.split('.').at(-1)!));
}

function publish(db: DatabaseSync, root: string, item: Attachment) {
  try {
    manifest(root).publish(item);
    db.prepare('UPDATE stored_artifacts SET published = 1 WHERE id = ?').run(item.id);
  } catch { throw new Problem('artifactPending'); }
}

function discard(db: DatabaseSync, owner: Owner, scope: string, item: Attachment) {
  try {
    const path = pathFor(owner, scope, item);
    for (const file of [path, path + '.tmp']) if (exists(file, 'file')) unlinkSync(file);
  } catch (error) {
    if (!(error instanceof Problem && error.code === 'artifactMissing')) throw error;
  }
  db.prepare('DELETE FROM stored_artifacts WHERE project = ? AND id = ? AND published = -1').run(scope, item.id);
}

// -1 reserves a private copy. The message transaction advances it to 0. Only an exported reference reaches 1.
export function recoverAttachments(db: DatabaseSync, project: Project, owner: Owner) {
  db.exec(`CREATE TABLE IF NOT EXISTS stored_artifacts(
    project TEXT NOT NULL, id TEXT PRIMARY KEY, reference TEXT NOT NULL, published INTEGER NOT NULL)`);
  if (!db.prepare('SELECT 1 FROM stored_artifacts WHERE published != 1 LIMIT 1').get()) return;
  const scope = digest(JSON.stringify([project.repo, project.knowledge, repository(project)]));
  for (const row of db.prepare('SELECT * FROM stored_artifacts WHERE project = ? AND published != 1').all(scope)) {
    const item = JSON.parse(String(row.reference)) as Attachment;
    try {
      if (row.published === -1) discard(db, owner, scope, item);
      else publish(db, project.knowledge, item);
    } catch {
      // Keep the reservation and retry on attachment access. Other tickets remain readable.
    }
  }
}

export function attachments(db: DatabaseSync, project: Project, owner: Owner, ticketId: string) {
  const timeline = thread(db, project, ticketId, owner.id);
  const { source } = readTicket(project, ticketId);
  const scope = digest(JSON.stringify([project.repo, project.knowledge, source.repository]));
  const policy = limits(project);
  const local = new Map<string, Attachment>();
  for (const row of db.prepare('SELECT * FROM stored_artifacts WHERE project = ?').all(scope)) {
    const item = JSON.parse(String(row.reference)) as Attachment;
    if (row.published === -1) { discard(db, owner, scope, item); continue; }
    if (!row.published) publish(db, project.knowledge, item);
    local.set(item.id, item);
  }
  const shared = manifest(project.knowledge);
  const links = new Map(timeline.snapshot.messages.filter(m => m.kind === 'attachment').map(m => [m.id, m]));

  function prepare(message: Message, input: FileInput) {
    const { bytes, sha256, format } = input;
    if (bytes.length > policy.max_file_bytes) throw new Problem('artifactSize');
    let space = policy.quota_bytes;
    for (const previous of local.values()) space -= previous.size_bytes;
    if (bytes.length > space) throw new Problem('artifactQuota');
    const id = message.artifacts![0]!;
    const head = source.work_branch ? localBranch(project.repo, source.work_branch)
      : git(project.repo, ['rev-parse', '--verify', 'HEAD^{commit}']);
    if (!head) throw new Problem('invalidBranch');
    const now = Date.now();
    const item: Attachment = {
      id, ticket_id: ticketId, message_id: message.reply_to ?? message.id, linked_by: message.id,
      name: 'attachment-' + id.slice(4, 12) + '.' + format, worker_id: owner.id,
      storage: 'worker_local', purpose: 'attachment', access: 'authorized_reviewers',
      run_id: 'capture-' + randomUUID(), test_id: null, media_type: formats[format],
      size_bytes: bytes.length, sha256, source_revision: head,
      created_at: new Date(now).toISOString(), expires_at: new Date(now + policy.days * 86400000).toISOString()
    };
    db.prepare('INSERT INTO stored_artifacts VALUES (?, ?, ?, -1)').run(scope, id, JSON.stringify(item));
    try {
      const path = pathFor(owner, scope, item, true);
      const temporary = path + '.tmp';
      writeFileSync(temporary, bytes, { flag: 'wx', mode: 0o600, flush: true });
      renameSync(temporary, path);
    } catch (error) {
      discard(db, owner, scope, item);
      throw error;
    }
    return {
      commit() {
        db.prepare('UPDATE stored_artifacts SET published = 0 WHERE id = ?').run(id);
        local.set(id, item);
      },
      discard: () => discard(db, owner, scope, item)
    };
  }

  function put(author: string, key: string, revision: string, input: FileInput, reply_to?: string) {
    if (!/^[\w-]{1,128}$/.test(key)) throw new Problem('invalidRequest');
    const { sha256, format } = input;
    const saved = timeline.recordAttachment(author, key, revision, { sha256, format, reply_to }, m => prepare(m, input));
    const item = local.get(saved.message.artifacts![0]!);
    if (!item) throw new Problem('artifactMissing');
    if (saved.added) publish(db, project.knowledge, item);
    return { ...saved, item, state: timeline.state() };
  }

  function content(id: string) {
    const item = local.get(id);
    const claim = shared.byId.get(id);
    const entry = item ?? claim;
    if (entry?.ticket_id !== ticketId || entry.access !== 'authorized_reviewers' || entry.purpose !== 'attachment'
        || (claim && (claim.ticket_id !== ticketId || claim.access !== 'authorized_reviewers'))) throw new Problem('artifactDenied');
    const link = links.get(entry.linked_by);
    if (!link || link.artifacts?.[0] !== id || (link.reply_to ?? link.id) !== entry.message_id
        || (item && !isDeepStrictEqual(item, claim))) throw new Problem('artifactCorrupt');
    if (!Object.values<string>(formats).includes(entry.media_type)) throw new Problem('artifactType');
    if (!validReference(entry, link)) throw new Problem('artifactCorrupt');
    if (Date.parse(entry.expires_at) <= Date.now()) throw new Problem('artifactExpired');
    if (entry.worker_id !== owner.id) throw new Problem('artifactRemote');
    if (!item) throw new Problem('artifactMissing');
    try {
      const file = pathFor(owner, scope, item);
      if (!exists(file, 'file')) throw new Problem('artifactMissing');
      const format = extension(item.name.split('.').at(-1)!);
      const data = inspected(readBounded(file), format, item.sha256);
      if (data.bytes.length !== item.size_bytes || formats[format] !== item.media_type) throw new Problem('artifactCorrupt');
      return { item, ...data };
    } catch (error) {
      if (error instanceof Problem && error.code === 'artifactMissing') throw error;
      throw new Problem('artifactCorrupt');
    }
  }

  function status(id: string) {
    try { content(id); return 'available'; }
    catch (error) {
      if (error instanceof Problem) {
        if (error.code === 'artifactMissing') return 'missing';
        if (error.code === 'artifactExpired') return 'expired';
        if (error.code === 'artifactRemote') return 'remote';
        if (error.code === 'artifactDenied') return 'denied';
      }
      return 'corrupt';
    }
  }
  function list() {
    const artifacts = [];
    for (const link of links.values()) {
      const id = link.artifacts?.[0];
      if (!id || typeof id !== 'string' || !/^art-[a-f0-9-]{36}$/.test(id)) continue;
      const item = local.get(id) ?? shared.byId.get(id);
      const state = status(id);
      if (state === 'denied' || !item || item.linked_by !== link.id) continue;
      // A foreign record can report unavailability. Never forward arbitrary fields or labels.
      const { message_id, linked_by, ticket_id, worker_id, sha256, size_bytes, media_type, created_at, expires_at, source_revision } = item;
      if (!validReference(item, link)) continue;
      artifacts.push({ id, state, synchronized: false, message_id, linked_by, ticket_id, worker_id, sha256,
        size_bytes, media_type, created_at, expires_at, source_revision });
    }
    return { ticket: ticketId, revision: timeline.snapshot.revision, ...policy, artifacts };
  }

  return { list, put, content, revision: timeline.snapshot.revision };
}
