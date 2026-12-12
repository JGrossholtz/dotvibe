import { randomUUID } from 'node:crypto';
import { linkSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { parse, stringify } from 'yaml';
import { digest } from './board.js';
import { Problem } from './errors.js';
import { exists, loadTicket, type Project, validId } from './tickets.js';

export const viewerAuthor = 'local:owner';
export const cliAuthor = 'agent:cli';
export type Message = {
  id: string; ticket: string; kind: string; author: string; stage: string; at: string; run_id?: string | null;
  reply_to?: string; corrects?: string; text: string; sequence: number;
};
type Entry = { message: Message; hash: string; exported: boolean };

export function initMessages(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS messages (
    scope TEXT NOT NULL, id TEXT NOT NULL, sequence INTEGER NOT NULL,
    body TEXT NOT NULL, hash TEXT NOT NULL, exported INTEGER NOT NULL,
    PRIMARY KEY (scope, id), UNIQUE (scope, sequence)
  )`);
}

function markdown(message: Message) {
  const { sequence, text, ...header } = message;
  return '---\n' + stringify(header, { compat: 'yaml-1.1' }) + '---\n\n' + text + '\n';
}

function decode(bytes: string, ticket: string, id: string): Message {
  const match = /^---\n([\s\S]*?)\n---\n\n?/.exec(bytes);
  if (!match?.[1]) throw new Problem('threadConflict');
  try {
    const data = parse(match[1], { maxAliasCount: 0 });
    if (validId(id) && data?.ticket === ticket && data.id === id
        && typeof data.author === 'string' && typeof data.kind === 'string'
        && typeof data.stage === 'string' && typeof data.at === 'string'
        && Number.isFinite(Date.parse(data.at)) && (!data.reply_to || typeof data.reply_to === 'string')
        && (!data.corrects || data.corrects === data.reply_to)) {
      return { ...data, text: bytes.slice(match[0].length).replace(/\n$/, ''), sequence: 0 };
    }
  } catch {
    // Parser diagnostics may contain private message text.
  }
  throw new Problem('threadConflict');
}

function publish(dir: string, entry: Entry) {
  const path = join(dir, entry.message.id + '.md');
  try {
    if (!exists(dir, 'directory')) mkdirSync(dir);
    if (!exists(path, 'file')) {
      const temporary = path + '.' + randomUUID() + '.tmp';
      writeFileSync(temporary, markdown(entry.message), { flag: 'wx', flush: true, mode: 0o600 });
      try {
        // Publish the entire file without replacing a competing writer's version.
        linkSync(temporary, path);
      } finally { unlinkSync(temporary); }
    }
    if (digest(readFileSync(path, 'utf8').replaceAll('\r\n', '\n')) !== entry.hash) throw new Problem('threadConflict');
    return true;
  } catch (error) {
    if (error instanceof Problem) throw error;
    return false;
  }
}

// A local sequence belongs to this worker. Import portable records in causal order.
export function thread(db: DatabaseSync, project: Project, ticketId: string) {
  const { ticket, raw } = loadTicket(project, ticketId);
  const scope = digest(JSON.stringify([project.repo, project.knowledge, ticket.source.repository, ticketId]));
  const revision = digest(raw);
  const dir = join(project.knowledge, 'tickets', ticketId, 'messages');
  const stored = db.prepare('SELECT * FROM messages WHERE scope = ? ORDER BY sequence').all(scope);
  const history = new Map<string, Entry>();
  for (const row of stored) {
    const message = JSON.parse(String(row.body)) as Message;
    history.set(message.id, { message, hash: String(row.hash), exported: !!row.exported });
  }
  const found = new Set<string>();
  const incoming: Entry[] = [];
  for (const name of exists(dir, 'directory') ? readdirSync(dir) : []) {
    if (!name.endsWith('.md')) continue;
    const path = join(dir, name);
    if (!exists(path, 'file')) throw new Problem('threadConflict');
    const bytes = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
    const hash = digest(bytes);
    const id = name.slice(0, -3);
    const known = history.get(id);
    if (known && known.hash !== hash) throw new Problem('threadConflict');
    if (!known) incoming.push({ message: decode(bytes, ticketId, id), hash, exported: true });
    found.add(id);
  }

  function flush(entry: Entry) {
    if (entry.exported) {
      if (!found.has(entry.message.id)) throw new Problem('threadConflict');
    } else if (publish(dir, entry)) {
      db.prepare('UPDATE messages SET exported = 1 WHERE scope = ? AND id = ?').run(scope, entry.message.id);
      entry.exported = true;
    }
  }
  for (const entry of history.values()) flush(entry);

  function insert(entry: Entry) {
    const { message, hash, exported } = entry;
    message.sequence = history.size + 1;
    db.prepare('INSERT INTO messages(scope, id, sequence, body, hash, exported) VALUES(?, ?, ?, ?, ?, ?)')
      .run(scope, message.id, message.sequence, JSON.stringify(message), hash, Number(exported));
    history.set(message.id, entry);
  }
  incoming.sort((a, b) => Date.parse(a.message.at) - Date.parse(b.message.at) || a.message.id.localeCompare(b.message.id));
  while (incoming.length) {
    const index = incoming.findIndex(({ message }) => !message.reply_to || history.has(message.reply_to));
    if (index < 0) throw new Problem('threadConflict');
    insert(incoming.splice(index, 1)[0]!);
  }
  const entries = Array.from(history.values());
  const messages = entries.map(e => e.message);

  function append(author: string, data: Record<string, unknown>, key: string, expected: string) {
    const fingerprint = digest(JSON.stringify([scope, author, expected, data]));
    const saved = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(key);
    if (saved) {
      if (saved.fingerprint !== fingerprint) throw new Problem('requestConflict');
      return JSON.parse(String(saved.result)) as Message;
    }
    if (expected !== revision) throw new Problem('concurrentEdit');
    const { text, corrects } = data;
    if (typeof text !== 'string' || !text.trim() || Array.from(text).length > 4000
        || (corrects !== undefined && typeof corrects !== 'string')
        || Object.keys(data).some(k => k !== 'text' && k !== 'corrects')) throw new Problem('invalidMessage');
    if (corrects !== undefined) {
      const original = history.get(corrects)?.message;
      if (!original || original.author !== author || !['message', 'correction'].includes(original.kind)
          || messages.some(m => m.corrects === corrects)) throw new Problem('invalidCorrection');
    }
    const now = messages.reduce((time, m) => Math.max(time, Date.parse(m.at) + 1), Date.now());
    const message: Message = {
      id: 'msg-' + randomUUID(), ticket: ticketId, author, stage: ticket.stage, at: new Date(now).toISOString(),
      run_id: null, kind: corrects ? 'correction' : 'message', ...(corrects ? { corrects, reply_to: corrects } : {}),
      text: text.replace(/\r\n?/g, '\n'), sequence: 0
    };
    const entry = { message, exported: false, hash: digest(markdown(message)) };
    db.exec('BEGIN IMMEDIATE');
    try {
      insert(entry);
      db.prepare('INSERT INTO commands(id, fingerprint, result) VALUES (?, ?, ?)').run(key, fingerprint, JSON.stringify(message));
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    flush(entry);
    return message;
  }

  return { snapshot: { revision, messages, pending_exports: entries.filter(e => !e.exported).length }, append };
}

export type Thread = ReturnType<typeof thread>['snapshot'];
