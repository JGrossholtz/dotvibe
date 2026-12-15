import { randomUUID } from 'node:crypto';
import { linkSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { parse, stringify } from 'yaml';
import textCatalog from '../../locales/en-US.json' with { type: 'json' };
import { digest } from './board.js';
import { sensitive } from './codex.js';
import { observe } from './findings.js';
import type { Checkpoint } from './checkpoint.js';
import { clarification, continuationError, initDialogue, queuedAnswers, queueEffect } from './dialogue.js';
import { Problem } from './errors.js';
import { completedIntegration, fastForward, type TransitionRecord } from './integration.js';
import { endPriority } from './priority.js';
import type { Attempt } from './transitions.js';
import { exists, loadTicket, type Project, validId } from './tickets.js';

export const viewerAuthor = 'local:owner';
export const cliAuthor = 'agent:cli';
export type SpecDecision = {
  commit?: string; workspace_digest?: string;
  scope: 'specification'; outcome: 'approved'; proposal: string; revision: string;
  candidate_revision: string; knowledge_revision: string; workflow_revision: string;
};

export type Message = {
  id: string; ticket: string; kind: string; author: string; stage: string; at: string; run_id?: string | null;
  approved_commit?: string;
  transition?: Attempt; artifacts?: string[]; finding?: ReturnType<typeof observe>;
  decision?: SpecDecision; checkpoint?: Checkpoint; revises?: string; reply_to?: string; corrects?: string; text: string; sequence: number;
  visit_id?: string; context_id?: string; question_revision?: number; suggestions?: string[]; recipient?: string;
};
type Entry = { message: Message; hash: string; exported: boolean };

export function initMessages(db: DatabaseSync) {
  initDialogue(db);
  db.exec(`CREATE TABLE IF NOT EXISTS messages (
    scope TEXT NOT NULL, id TEXT NOT NULL, sequence INTEGER NOT NULL,
    body TEXT NOT NULL, hash TEXT NOT NULL, exported INTEGER NOT NULL,
    PRIMARY KEY (scope, id), UNIQUE (scope, sequence)
  )`);
}

function markdown(message: Message) {
  const { sequence, text, ...header } = message;
  // Git can convert line endings on checkout. Preserve the author's original separators separately.
  const source_line_endings = text.includes('\r') ? text.match(/\r\n?|\n/g) : undefined;
  return '---\n' + stringify({ ...header, source_line_endings }, { compat: 'yaml-1.1' })
    + '---\n\n' + text.replace(/\r\n?/g, '\n') + '\n';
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
      const { source_line_endings: ends, ...header } = data;
      let text = bytes.slice(match[0].length).replace(/\n$/, '');
      if (ends !== undefined) {
        if (!Array.isArray(ends) || ends.length !== text.split('\n').length - 1
            || ends.some(end => !['\n', '\r', '\r\n'].includes(end))) throw new Problem('threadConflict');
        let index = 0;
        text = text.replaceAll('\n', () => ends[index++]);
      }
      return { ...header, text, sequence: 0 };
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

export function threadScope(project: Project, ticket: string, repository: string) {
  return digest(JSON.stringify([project.repo, project.knowledge, repository, ticket]));
}

function insertMessage(db: DatabaseSync, scope: string, entry: Entry) {
  const { message, hash, exported } = entry;
  db.prepare('INSERT INTO messages(scope, id, sequence, body, hash, exported) VALUES(?, ?, ?, ?, ?, ?)')
    .run(scope, message.id, message.sequence, JSON.stringify(message), hash, Number(exported));
}

// Persist a receipt and its associated effects in the same transaction.
function saveAttempt(db: DatabaseSync, scope: string, record: TransitionRecord, commit?: () => void) {
  const { message, fields, key, revision, fingerprint } = record;
  const entry = { message, exported: false, hash: digest(markdown(message)) };
  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db.prepare('SELECT MAX(sequence) AS last FROM messages WHERE scope = ?').get(scope);
    message.sequence = Number(row?.last ?? 0) + 1;
    insertMessage(db, scope, entry);
    db.prepare('INSERT INTO local_contributions VALUES (?, ?)').run(scope, message.id);
    if (fields) db.prepare('INSERT INTO ticket_updates(scope, revision, fields) VALUES (?, ?, ?)')
      .run(scope, revision, JSON.stringify(fields));
    db.prepare('INSERT INTO commands(id, fingerprint, result) VALUES (?, ?, ?)').run(key, fingerprint, JSON.stringify(message));
    commit?.();
    if (message.transition?.outcome === 'applied' && message.transition.integration) {
      db.prepare('DELETE FROM integration_intents WHERE scope = ?').run(scope);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return entry;
}

// A local sequence belongs to this worker. Import portable records in causal order.
export function thread(db: DatabaseSync, project: Project, ticketId: string, worker: string, home?: string) {
  let record = loadTicket(project, ticketId);
  const scope = threadScope(project, ticketId, record.ticket.source.repository);
  const recovered = completedIntegration(db, project, scope);
  if (recovered) saveAttempt(db, scope, recovered);
  function reconcile() {
    const row = db.prepare('SELECT revision, fields FROM ticket_updates WHERE scope = ?').get(scope);
    if (!row) return;
    const fields = JSON.parse(String(row.fields));
    if (row.revision === digest(record.raw)) record.update(fields);
    else if (Object.entries(fields).some(([field, value]) =>
      JSON.stringify(record.ticket[field as keyof typeof record.ticket]) !== JSON.stringify(value))) {
      throw new Problem('threadConflict');
    }
    if (fields.stage === 'done' || fields.status === 'abandoned') endPriority(project, record.ticket);
    db.prepare('DELETE FROM ticket_updates WHERE scope = ?').run(scope);
    record = loadTicket(project, ticketId);
  }
  reconcile();
  const { ticket, raw } = record;
  const revision = digest(raw);
  const queued = queuedAnswers(db, scope);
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
    const { message } = entry;
    message.sequence = history.size + 1;
    insertMessage(db, scope, entry);
    history.set(message.id, entry);
  }
  incoming.sort((a, b) => Date.parse(a.message.at) - Date.parse(b.message.at) || a.message.id.localeCompare(b.message.id));
  while (incoming.length) {
    const index = incoming.findIndex(({ message }) => !message.reply_to || history.has(message.reply_to));
    if (index < 0) throw new Problem('threadConflict');
    insert(incoming.splice(index, 1)[0]!);
  }
  const messages = Array.from(history.values(), e => e.message);
  // A ticket snapshot can be edited in Git. Never trust a copied decision over its source message.
  const pending = ticket.pending_question;
  const last = ticket.visit_id && [...messages].reverse().find(m => m.visit_id === ticket.visit_id
    && (m.kind === 'question' || m.kind === 'answer'));
  if (pending || (last && last.kind === 'question')) {
    if (!pending || !last || last.kind !== 'question' || last.id !== pending.id || ticket.status !== 'waiting_input'
        || last.text !== pending.text || last.context_id !== ticket.context_id || last.stage !== ticket.stage
        || last.context_id !== pending.context_id || last.visit_id !== pending.visit_id
        || last.question_revision !== pending.question_revision || last.recipient !== pending.recipient
        || JSON.stringify(last.suggestions) !== JSON.stringify(pending.suggestions)) throw new Problem('threadConflict');
  }

  // A note composed while a reply is queued can arrive during that same provider turn.
  function commentRevision() {
    const { ticket, body } = record;
    if (!ticket.visit_id || !ticket.context_id || !['queued', 'working'].includes(ticket.status)) return;
    const dispatch = db.prepare(`SELECT answer FROM continuations WHERE scope = ? AND visit = ?
      AND context = ? AND state IN ('ready', 'running')`).get(scope, ticket.visit_id, ticket.context_id);
    if (dispatch) return digest(JSON.stringify([scope, dispatch.answer, { ...ticket, status: 'queued' }, body]));
  }

  function append(author: string, data: Record<string, unknown>, key: string, expected: string,
    provider?: { run: string; answer?: string; revises?: string; checkpoint: (response: Message) => Checkpoint;
      complete: (message: Message, handoff: Message) => void }, approve?: () => SpecDecision, nativeRun?: string, approvedCommit?: string, entersStage = false) {
    if ((author === 'agent:native') !== !!nativeRun) throw new Problem('invalidMessage');
    if ((author === 'agent:codex') !== !!provider || (approve && author !== viewerAuthor)) throw new Problem('invalidMessage');
    const fingerprint = digest(JSON.stringify([scope, author, approve ? ['specification', data] : approvedCommit ? ['approved-commit', approvedCommit, data]
      : entersStage ? ['stage-entered', ticket.stage, data] : data]));
    const saved = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(key);
    if (saved) {
      if (saved.fingerprint !== fingerprint) throw new Problem('requestConflict');
      return JSON.parse(String(saved.result)) as Message;
    }
    if (expected !== revision && (provider || Object.keys(data).length !== 1 || typeof data.text !== 'string'
        || expected !== commentRevision())) throw new Problem('concurrentEdit');
    const interactive = !!provider || data.kind === 'question' || data.kind === 'answer';
    const { text, corrects } = data;
    const finding = data.finding === true && Object.keys(data).length === 2 && !interactive && !approve && !!home;
    if ('finding' in data && !finding) throw new Problem('invalidMessage');
    if (typeof text !== 'string' || !text.trim() || Array.from(text).length > 4000
        || (corrects !== undefined && typeof corrects !== 'string')
        || (!interactive && !approve && !finding && Object.keys(data).some(k => k !== 'text' && k !== 'corrects'))) throw new Problem('invalidMessage');
    let snapshot: Message['finding'];
    if (finding) snapshot = observe(project, ticket, home!, revision);
    if (corrects !== undefined) {
      const original = history.get(corrects)?.message;
      if (!original || original.author !== author || !['message', 'answer', 'correction'].includes(original.kind)
          || messages.some(m => m.corrects === corrects)) throw new Problem('invalidCorrection');
      if (original.finding) {
        if (!confirmed().includes(original)) throw new Problem('invalidCorrection');
        snapshot = original.finding;
      }
    }
    if (snapshot && sensitive(text)) throw new Problem('privateInput');
    const now = messages.reduce((time, m) => Math.max(time, Date.parse(m.at) + 1), Date.now());
    const message: Message = {
      id: 'msg-' + randomUUID(), ticket: ticketId, author, stage: ticket.stage, at: new Date(now).toISOString(),
      run_id: provider?.run ?? nativeRun ?? null, kind: corrects ? 'correction' : 'message', ...(corrects ? { corrects, reply_to: corrects } : {}),
      ...(snapshot && { finding: snapshot }), text, sequence: 0
    };
    if (ticket.visit_id) message.visit_id = ticket.visit_id;
    if (ticket.context_id) message.context_id = ticket.context_id;
    if (approve) {
      message.decision = approve();
      if (message.decision.commit) message.approved_commit = message.decision.commit;
      message.kind = 'decision';
      message.reply_to = message.decision.proposal;
    }
    if (approvedCommit) {
      if (author !== viewerAuthor || !/^[a-f0-9]{40,64}$/.test(approvedCommit)) throw new Problem('invalidMessage');
      message.kind = 'decision';
      message.approved_commit = approvedCommit;
    }
    if (entersStage) message.kind = 'stage_entry';
    if (provider?.answer) message.reply_to = provider.answer;
    if (provider?.revises) {
      if (data.kind !== 'proposal') throw new Problem('invalidCompletion');
      message.revises = provider.revises;
    }
    const provisional = !!provider?.revises && !!pending;
    if (provisional) message.kind = 'proposal';
    const effect = interactive && !provisional ? clarification(ticket, worker, queued, data, message) : undefined;
    const entry = { message, exported: false, hash: digest(markdown(message)) };
    let handoff: Entry | undefined;
    if (provider) {
      const checkpoint = provider.checkpoint(message);
      const note: Message = {
        id: 'msg-' + randomUUID(), ticket: ticketId, author: 'worker:' + worker, stage: ticket.stage,
        run_id: provider.run, at: new Date(now + 1).toISOString(), kind: 'handoff', reply_to: message.id,
        visit_id: ticket.visit_id, context_id: ticket.context_id, sequence: 0, checkpoint,
        text: textCatalog[provisional ? 'handoff.provisional' : message.kind === 'question' ? 'handoff.wait' : 'handoff.review']
      };
      handoff = { message: note, exported: false, hash: digest(markdown(note)) };
    }
    db.exec('BEGIN IMMEDIATE');
    try {
      insert(entry);
      if (effect) queueEffect(db, scope, revision, message, effect,
        message.reply_to ? history.get(message.reply_to)?.message : undefined);
      db.prepare('INSERT INTO local_contributions VALUES (?, ?)').run(scope, message.id);
      if (provider && handoff) {
        try { insert(handoff); }
        catch { throw new Problem('checkpointPending'); }
        provider.complete(message, handoff.message);
      }
      db.prepare('INSERT INTO commands(id, fingerprint, result) VALUES (?, ?, ?)').run(key, fingerprint, JSON.stringify(message));
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    flush(entry);
    if (handoff) flush(handoff);
    if (effect) reconcile();
    return message;
  }

  function recordApprovedCommit(key: string, value: string, commit: string) {
    return append(viewerAuthor, { text: value }, key, revision, undefined, undefined, undefined, commit);
  }

  function recordStageEntry(key: string) {
    return append('worker:print', { text: textCatalog['ticket.stageEntered']
      .replace('{stage}', () => ticket.stage) }, key, revision, undefined, undefined, undefined, undefined, true);
  }

  // Only the dedicated approval route can supply the verifier. Check idempotency before re-evaluating the gate.
  function approveSpec(key: string, proposal: string, reviewed: string, verify: () => SpecDecision) {
    const data = { text: textCatalog['spec.recorded'], proposal, reviewed };
    return append(viewerAuthor, data, key, revision, undefined, verify);
  }

  // A file creates a new receipt even when the owner links it to an older note.
  function recordAttachment(author: string, key: string, expected: string,
    input: { format: string; sha256: string; reply_to?: string }, prepare: (message: Message) => {
      commit: () => void; discard: () => void
    }) {
    const fingerprint = digest(JSON.stringify([scope, author, 'attachment', input]));
    const saved = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(key);
    if (saved) {
      if (saved.fingerprint !== fingerprint) throw new Problem('requestConflict');
      return { message: JSON.parse(String(saved.result)) as Message, added: false };
    }
    if (expected !== revision) throw new Problem('concurrentEdit');
    const { reply_to } = input;
    if (reply_to !== undefined && !history.has(reply_to)) throw new Problem('invalidMessage');
    const now = messages.reduce((time, m) => Math.max(time, Date.parse(m.at) + 1), Date.now());
    const message: Message = {
      id: 'msg-' + randomUUID(), ticket: ticketId, author, stage: ticket.stage, at: new Date(now).toISOString(),
      visit_id: ticket.visit_id, context_id: ticket.context_id, kind: 'attachment', run_id: null, reply_to,
      artifacts: ['art-' + randomUUID()], text: textCatalog['attachment.record'], sequence: 0
    };
    const file = prepare(message);
    let entry;
    try {
      entry = saveAttempt(db, scope, { message, key, revision, fingerprint }, file.commit);
    } catch (error) {
      file.discard();
      throw error;
    }
    history.set(message.id, entry);
    flush(entry);
    return { message, added: true };
  }

  // Only the engine can author transition messages. Commit the receipt and intended ticket change together.
  function recordAttempt(author: string, key: string, request: unknown, verify: () => {
    run: string; text: string; transition: Attempt; fields?: Record<string, unknown>; commit?: () => void
  }) {
    const fingerprint = digest(JSON.stringify([scope, author, 'transition', request]));
    const saved = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(key);
    if (saved) {
      if (saved.fingerprint !== fingerprint) throw new Problem('requestConflict');
      return JSON.parse(String(saved.result)) as Message;
    }
    const { run, text, transition, fields, commit } = verify();
    const message: Message = {
      id: 'msg-' + randomUUID(), ticket: ticketId, author, stage: ticket.stage, at: new Date().toISOString(),
      visit_id: ticket.visit_id, context_id: ticket.context_id, kind: 'transition', run_id: run,
      text, transition, sequence: 0
    };
    const command = { message, key, revision, fields, fingerprint };
    if (transition.outcome === 'applied' && transition.integration) {
      fastForward(db, project, scope, command, transition.integration);
    }
    const entry = saveAttempt(db, scope, command, commit);
    history.set(message.id, entry);
    flush(entry);
    if (fields) reconcile();
    return message;
  }

  function abandon(key: string, expected: string, reason: string, verify: () => void) {
    const fingerprint = digest(JSON.stringify([scope, viewerAuthor, 'abandon-ticket', expected, reason]));
    const saved = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(key);
    if (saved) {
      if (saved.fingerprint !== fingerprint) throw new Problem('requestConflict');
      return JSON.parse(String(saved.result)) as Message;
    }
    if (revision !== expected) throw new Problem('concurrentEdit');
    if (ticket.workflow !== 'standard-sdd' || ticket.kind !== 'task' ||
        ['abandoned', 'done', 'deploy'].includes(ticket.stage) || ['done', 'abandoned'].includes(ticket.status)) {
      throw new Problem('ticketAbandonStage');
    }
    if ((ticket.selected_worker && ticket.selected_worker !== worker) || queued.length || state().pending_exports
        || db.prepare('SELECT 1 FROM integration_intents WHERE scope = ?').get(scope)) throw new Problem('ticketAbandonBusy');
    verify();
    const at = new Date(messages.reduce((time, m) => Math.max(time, Date.parse(m.at) + 1), Date.now())).toISOString();
    const abandonment = { from: ticket.stage, previous_revision: revision, actor: viewerAuthor, at, reason };
    const message: Message = { id: 'msg-' + randomUUID(), ticket: ticketId, stage: ticket.stage, at,
      kind: 'message', author: viewerAuthor, visit_id: ticket.visit_id, context_id: ticket.context_id,
      text: textCatalog['ticket.abandonReceipt'].replace('{reason}', () => reason), sequence: 0 };
    const fields = { stage: 'abandoned', status: 'abandoned', abandonment, pending_question: null,
      visit_id: 'visit-' + randomUUID(), context_id: null };
    const entry = saveAttempt(db, scope, { message, key, revision, fingerprint, fields });
    history.set(message.id, entry);
    flush(entry);
    reconcile();
    return message;
  }

  function confirmed() {
    const rows = db.prepare('SELECT message FROM local_contributions WHERE scope = ?').all(scope);
    const local = new Set(rows.map(row => row.message));
    return messages.filter(message => local.has(message.id));
  }
  function state() {
    const current = record.ticket;
    return {
      revision: digest(record.raw), comment_revision: commentRevision(),
      pending_exports: Array.from(history.values()).filter(e => !e.exported).length,
      visit_id: current.visit_id, context_id: current.context_id, pending_question: current.pending_question ?? null,
      status: current.status, queued: queuedAnswers(db, scope), continuation_error: continuationError(db, scope)
    };
  }
  return { scope, snapshot: { ...state(), messages }, state, append, confirmed, abandon, approveSpec, recordApprovedCommit, recordStageEntry, recordAttempt, recordAttachment };
}

export type Thread = ReturnType<typeof thread>['snapshot'];
