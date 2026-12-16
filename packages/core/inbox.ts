import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Assignment, Identity } from './assignments.js';
import type { Board, Card } from './board.js';
import { specification } from './specification.js';
import { thread, viewerAuthor } from './thread.js';
import { exists, type Project, utcTime, validId } from './tickets.js';
import type { Turn } from './turns.js';
import { decode, readKnowledge } from './workflow.js';

export type Decision = {
  ticket: string; owner: string; priority: string; deadline: string | null;
  revision: string; visit?: string; message?: string;
} & ({ kind: 'question' | 'review' } | { kind: 'evidence'; artifact: string });

function item(card: Card) {
  return { ticket: card.id, priority: card.priority, owner: viewerAuthor, visit: card.visit_id,
    revision: card.revision, deadline: card.deadline ?? null };
}

function warnings(project: Project, cards: Card[], now: number) {
  const root = project.knowledge;
  const dir = join(root, 'artifacts');
  const items: Decision[] = [];
  let next = Infinity;
  let incomplete = false;
  if (exists(dir, 'directory') && exists(join(dir, 'manifest.yaml'), 'file')) {
    const policy = decode(readKnowledge(root, 'project.yaml')).artifacts as { warn_before_hours?: number } | undefined;
    const hours = policy?.warn_before_hours ?? 48;
    const { artifacts } = decode(readKnowledge(root, 'artifacts/manifest.yaml'));
    if (!Array.isArray(artifacts) || !Number.isSafeInteger(hours) || hours <= 0) return { items, incomplete: true };
    const byId = new Map(cards.map(c => [c.id, c]));
    const seen = new Set<string>();
    for (const entry of artifacts) {
      if (entry?.access !== 'authorized_reviewers') continue;
      const card = byId.get(entry.ticket_id);
      if (!card) continue;
      const { id, expires_at, source_revision, message_id } = entry;
      if (typeof id !== 'string' || !validId(id) || seen.has(id) || !utcTime(expires_at)
          || typeof source_revision !== 'string' || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(source_revision)
          || (message_id != null && (typeof message_id !== 'string' || !validId(message_id)))) {
        incomplete = true;
        continue;
      }
      seen.add(id);
      const end = Date.parse(expires_at);
      if (end <= now) continue;
      const start = end - hours * 3600000;
      next = Math.min(next, now < start ? start : end);
      if (now >= start) {
        items.push({ ...item(card), kind: 'evidence', artifact: id, message: message_id,
          deadline: expires_at, revision: source_revision });
      }
    }
  }
  return { items, incomplete, next_change: Number.isFinite(next) ? new Date(next).toISOString() : undefined };
}

export function decisionInbox(db: DatabaseSync, project: Project, owner: { id: string; root: string },
  board: Board, runs: (project: Project, id: string) => Turn[], now = Date.now(), print = false) {
  const items: Decision[] = [];
  let incomplete = false;
  for (const card of board.tickets) {
    try {
      if (print && ['waiting_input', 'awaiting_review', 'blocked'].includes(card.status)) {
        items.push({ ...item(card), kind: 'review' });
      } else if (card.pending_question?.recipient === viewerAuthor) {
        const { snapshot } = thread(db, project, card.id, owner.id);
        if (snapshot.pending_question && snapshot.revision === card.revision) {
          items.push({ ...item(card), kind: 'question', message: snapshot.pending_question.id });
        } else incomplete = true;
      } else if (card.status === 'awaiting_review' && !card.pending_question) {
        if (!card.visit_id) {
          // A portable review request can open its ticket, but carries no native proposal grant.
          items.push({ ...item(card), kind: 'review' });
        } else if (card.stage === 'spec' && card.selected_worker === owner.id) {
          const turns = runs(project, card.id);
          if (!turns.some(t => t.discussion?.visit === card.visit_id && t.output?.kind === 'proposal')) continue;
          const timeline = thread(db, project, card.id, owner.id);
          const review = specification(db, project, card.id, owner, timeline, turns);
          if (review.gate === 'awaiting_approval') {
            items.push({ ...item(card), kind: 'review', message: review.latest.id, revision: review.latest.revision });
          }
        }
      }
    } catch {
      // Keep other visits usable when one thread or checkout needs reconciliation.
      incomplete = true;
    }
  }
  let next_change: string | undefined;
  try {
    const result = warnings(project, board.tickets, now);
    items.push(...result.items);
    incomplete ||= result.incomplete;
    next_change = result.next_change;
  } catch {
    incomplete = true;
  }
  items.sort((a, b) => a.priority.localeCompare(b.priority)
    || (a.deadline ? Date.parse(a.deadline) : Infinity) - (b.deadline ? Date.parse(b.deadline) : Infinity));
  return { items, incomplete, next_change };
}

export type ViewerCard = Card & { assignment: Assignment };
export type ViewerBoard = Omit<Board, 'tickets'> & {
  print_agents?: 'codex'; print_activity?: Record<string, string>;
  print_lab?: boolean; print_access?: boolean; print_faults?: Record<string, string>;
  analysis?: Pick<import('./audit.js').Job, 'state' | 'done' | 'total' | 'phase' | 'skipped' | 'comparisons' | 'consolidation' | 'outline'>;
  sandbox_ready?: boolean; discovery_ready?: boolean; allow_spec: boolean; identity: Identity; tickets: ViewerCard[]; inbox: ReturnType<typeof decisionInbox>;
};
