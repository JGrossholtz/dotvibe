import { join } from 'node:path';
import { digest } from './board.js';
import { changes } from './checkpoint.js';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import { fingerprint } from './fingerprint.js';
import type { Message } from './thread.js';
import { exists, type Project, type Ticket, utcTime, validId } from './tickets.js';
import { decode, readKnowledge } from './workflow.js';
import { withWorkspace } from './worktrees.js';

export function requireTrial(ticket: Ticket) {
  if (ticket.workflow !== 'prototype' || ticket.stage !== 'trial' || ticket.status !== 'manual') {
    throw new Problem('trialRequired');
  }
}

export function observe(project: Project, ticket: Ticket, home: string, revision: string) {
  requireTrial(ticket);
  return withWorkspace(project, ticket.id, home, 'inspect', (workspace, record) => {
    if (digest(record.raw) !== revision) throw new Problem('concurrentEdit');
    const before = fingerprint(workspace);
    const { workspace_state } = changes(workspace, before.candidate);
    const workspace_revision = digest(JSON.stringify(before));
    if (digest(JSON.stringify(fingerprint(workspace))) !== workspace_revision) throw new Problem('unverifiedFiles');
    return {
      repository: ticket.source.repository, branch: workspace.branch, base: before.base,
      candidate: before.candidate, workspace_state, workspace_revision
    };
  });
}

type Reference = {
  id: string; message_id: string; source_revision: string; worker_id: string; sha256: string;
  media_type: string; size_bytes: number; created_at: string; expires_at: string;
};

function references(root: string, ticket: string, revisions: Map<string, string>): Reference[] {
  const file = 'artifacts/manifest.yaml';
  if (!exists(join(root, 'artifacts'), 'directory') || !exists(join(root, file), 'file')) return [];
  const { artifacts } = decode(readKnowledge(root, file));
  if (!Array.isArray(artifacts)) throw new Problem('invalidEvidence');
  const seen = new Set<string>();
  const now = Date.now();
  // These are references only. No path, URL, payload or assertion of availability leaves the worker.
  return artifacts.flatMap(item => {
    if (typeof item?.id !== 'string') return [];
    const { id, ticket_id, access, source_revision, message_id, worker_id, sha256, media_type, size_bytes, created_at, expires_at } = item;
    if (seen.has(id)) throw new Problem('invalidEvidence');
    seen.add(id);
    if (ticket_id !== ticket || access !== 'authorized_reviewers'
        || ![id, message_id, worker_id].every(v => typeof v === 'string' && validId(v) && !sensitive(v))
        || typeof source_revision !== 'string' || source_revision !== revisions.get(message_id)
        || typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)
        || typeof media_type !== 'string' || !/^[\w.+-]+\/[\w.+-]+$/.test(media_type) || sensitive(media_type)
        || !Number.isSafeInteger(size_bytes) || size_bytes < 0 || !utcTime(created_at) || !utcTime(expires_at)
        || Date.parse(created_at) > now || Date.parse(expires_at) <= now) return [];
    return [{ id, message_id, source_revision, worker_id, sha256, media_type, size_bytes, created_at, expires_at }];
  });
}

export function findings(project: Project, ticket: string, confirmed: Message[]) {
  const replaced = new Set(confirmed.map(m => m.corrects));
  const observations = confirmed.flatMap(({ id, at, author, finding, text }) =>
    finding && !replaced.has(id) ? [{ id, at, author, finding, text }] : []);
  const revisions = new Map(observations.map(o => [o.id, o.finding.candidate]));
  return { ticket, observations, artifacts: references(project.knowledge, ticket, revisions) };
}

function select<T extends { id: string }>(ids: unknown, rows: T[]) {
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length) throw new Problem('invalidFinding');
  return ids.map(id => {
    const row = rows.find(r => r.id === id);
    if (!row) throw new Problem('invalidFinding');
    return row;
  });
}

export function selectFindings(project: Project, ticket: string, input: unknown, confirmed: Message[]) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
      || Object.keys(input).some(k => !['observations', 'artifacts', 'child'].includes(k))) throw new Problem('invalidFinding');
  const source = input as Record<string, unknown>;
  const available = findings(project, ticket, confirmed);
  const observations = select(source.observations, available.observations);
  const artifacts = select(source.artifacts, available.artifacts);
  if (!observations.length || artifacts.some(a => !observations.some(o => o.id === a.message_id))) {
    throw new Problem('invalidFinding');
  }
  let child;
  if (source.child !== undefined) {
    if (!source.child || typeof source.child !== 'object' || Object.keys(source.child).length !== 2) throw new Problem('invalidChange');
    const { id, title } = source.child as Record<string, unknown>;
    if (typeof id !== 'string' || id.length > 120 || !/^SPEC-[A-Za-z0-9][\w-]*$/.test(id)
        || typeof title !== 'string' || !title.trim() || title.length > 240 || /[\x00-\x1f]/.test(title)) {
      throw new Problem('invalidChange');
    }
    if (sensitive(id) || sensitive(title)) throw new Problem('privateInput');
    child = { id, title };
  }
  return { ticket, observations, artifacts, child };
}
