import type { DatabaseSync } from 'node:sqlite';
import { Problem } from './errors.js';
import type { Message } from './thread.js';
import type { PendingQuestion, Ticket } from './tickets.js';

export function initDialogue(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS continuations (
    scope TEXT NOT NULL, answer TEXT NOT NULL, question TEXT NOT NULL, visit TEXT NOT NULL,
    context TEXT NOT NULL, state TEXT NOT NULL,
    PRIMARY KEY (scope, answer), UNIQUE (scope, question)
  );
  CREATE TABLE IF NOT EXISTS ticket_updates (
    scope TEXT PRIMARY KEY, revision TEXT NOT NULL, fields TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS expired_spec_decisions (
    scope TEXT NOT NULL, message TEXT NOT NULL, cause TEXT NOT NULL, observed_at TEXT NOT NULL,
    PRIMARY KEY (scope, message)
  );
  CREATE TABLE IF NOT EXISTS integration_intents (
    scope TEXT PRIMARY KEY, ticket TEXT NOT NULL, intent TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS expired_candidate_decisions (
    scope TEXT NOT NULL, message TEXT NOT NULL, cause TEXT NOT NULL, observed_at TEXT NOT NULL,
    PRIMARY KEY (scope, message)
  );
  CREATE TABLE IF NOT EXISTS local_contributions (
    scope TEXT NOT NULL, message TEXT NOT NULL, PRIMARY KEY (scope, message)
  )`);
}

export function queuedAnswers(db: DatabaseSync, scope: string) {
  return db.prepare("SELECT answer FROM continuations WHERE scope = ? AND (state IN ('queued','ready') OR state LIKE 'blocked:%')")
    .all(scope).map(row => String(row.answer));
}

export function continuationError(db: DatabaseSync, scope: string) {
  const item = db.prepare("SELECT state FROM continuations WHERE scope = ? AND state LIKE 'blocked:%'").get(scope);
  if (item?.state === 'blocked:turnLimit') return 'discussionReview';
  if (item) return String(item.state).slice('blocked:'.length);
}

type Effect = { status: 'waiting_input' | 'queued' | 'awaiting_review'; pending_question: PendingQuestion | null };

export function clarification(ticket: Ticket, worker: string, queued: string[], data: Record<string, unknown>, message: Message): Effect {
  const { visit_id, context_id, pending_question: pending } = ticket;
  const assigned = ticket.kind === 'task' && ticket.stage === 'spec' && ticket.selected_worker === worker
    && ticket.workflow === 'standard-sdd' && !!visit_id && !!context_id;
  const provider = message.author === 'agent:codex' && !!message.run_id && ticket.status === 'working';
  if (data.kind === 'proposal' && provider && assigned && !pending) {
    message.kind = 'proposal';
    return { status: 'awaiting_review', pending_question: null };
  }
  if (data.kind === 'question') {
    const next = ticket.status === 'queued' && queued.length === 1 && data.after === queued[0];
    const initial = ticket.status === 'awaiting_review' && !queued.length && data.after === undefined;
    if (!assigned || pending || (!provider && (message.author !== 'agent:cli' || (!initial && !next)))) {
      throw new Problem('questionUnavailable');
    }
    const suggestions = data.suggestions ?? [];
    if (!Array.isArray(suggestions) || suggestions.length > 10
        || suggestions.some(s => typeof s !== 'string' || !s.trim() || s.length > 240)
        || Object.keys(data).some(k => !['kind', 'text', 'suggestions', 'after'].includes(k))) {
      throw new Problem('invalidMessage');
    }
    const question: PendingQuestion = {
      id: message.id, visit_id, context_id, question_revision: 1,
      recipient: 'local:owner', text: message.text, suggestions
    };
    Object.assign(message, question, { kind: 'question' });
    if (next) message.reply_to = queued[0];
    return { status: 'waiting_input', pending_question: question };
  }

  if (!assigned || !pending || ticket.status !== 'waiting_input' || pending.recipient !== message.author
      || queued.length || pending.id !== data.reply_to || pending.question_revision !== data.question_revision
      || pending.visit_id !== visit_id || data.visit_id !== visit_id
      || pending.context_id !== context_id || data.context_id !== context_id) throw new Problem('staleAnswer');
  if (Object.keys(data).some(k => !['kind', 'text', 'reply_to', 'visit_id', 'context_id', 'question_revision'].includes(k))) {
    throw new Problem('invalidMessage');
  }
  Object.assign(message, { kind: 'answer', reply_to: pending.id, visit_id, context_id, question_revision: pending.question_revision });
  return { status: 'queued', pending_question: null };
}

// Called inside the same transaction as the message and its idempotency receipt.
export function queueEffect(db: DatabaseSync, scope: string, revision: string, message: Message, effect: Effect, parent?: Message) {
  if (message.kind === 'answer') {
    db.prepare(`INSERT INTO continuations(scope, answer, question, visit, context, state)
      VALUES (?, ?, ?, ?, ?, ?)`).run(scope, message.id, message.reply_to!, message.visit_id!, message.context_id!,
        parent?.author === 'agent:codex' && parent.run_id ? 'ready' : 'queued');
  } else if (message.reply_to) {
    const native = message.author === 'agent:codex';
    const result = db.prepare(`UPDATE continuations SET state = ?
      WHERE scope = ? AND answer = ? AND visit = ? AND context = ? AND state = ?`)
      .run(native ? 'delivered' : 'manual_followup', scope, message.reply_to, message.visit_id!, message.context_id!,
        native ? 'running' : 'queued');
    if (result.changes !== 1) throw new Problem('questionUnavailable');
  }
  db.prepare('INSERT INTO ticket_updates(scope, revision, fields) VALUES (?, ?, ?)')
    .run(scope, revision, JSON.stringify(effect));
}
