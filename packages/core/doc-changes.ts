import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { digest } from './board.js';
import { changePlan, type ChangePreview, changeText, previewChange } from './doc-preview.js';
import { changeStore } from './doc-store.js';
import { Problem } from './errors.js';
import { specSource } from './requirements.js';
import { thread, type Message, viewerAuthor } from './thread.js';
import { type Project, ticketRecords, utcTime, validId } from './tickets.js';

type Proposal = ChangePreview & { schema_version: 1; id: string; actor: string; at: string };

type Decision = { ticket: string; proposal: string; actor: string; at: string; action: 'approve' | 'reject';
  reason: string; base: string; draft: string; revision: string; review_revision: string };

function current(project: Project, item: Proposal, confirmed: () => Message[]) {
  try {
    const text = specSource(item.draft.file, item.draft.raw)?.body;
    const source = item.prototype;
    const input = {
      action: 'submit', spec: source?.parent?.id ?? item.spec, text, impact: item.impact,
      ...(source && { prototype: {
        observations: source.observations.map(o => o.id), artifacts: source.artifacts.map(a => a.id), child: source.child
      } })
    };
    // A submitted draft outlives the experiment. Recheck its evidence without reopening the worktree.
    const plan = changePlan(project, item.ticket, input, source ? confirmed() : undefined, true);
    return plan.revision === item.revision;
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    return false;
  }
}

function validOrigin(item: Proposal) {
  const source = item.prototype;
  if (source === undefined) return true;
  return source?.ticket === item.ticket && Array.isArray(source.observations) && !!source.observations.length
    && source.observations.every(o => changeText(o?.id) && changeText(o?.text) && changeText(o?.author)
      && utcTime(o?.at) && changeText(o?.finding?.candidate) && changeText(o?.finding?.workspace_state))
    && Array.isArray(source.artifacts) && source.artifacts.every(a =>
      changeText(a?.id) && changeText(a?.message_id) && changeText(a?.sha256) && utcTime(a?.expires_at))
    && (source.child === undefined ? source.parent === undefined : source.child?.id === item.spec
      && changeText(source.child.title) && changeText(source.parent?.id) && Number.isSafeInteger(source.parent?.revision));
}

function records(db: DatabaseSync, project: Project, ticket: string, worker: string) {
  let messages: Message[] | undefined;
  const confirmed = () => messages ??= thread(db, project, ticket, worker).confirmed();
  const store = changeStore(db, project, ticket);
  const files = store.files();
  const decisions = new Map(files.filter(f => f.name.endsWith('.decision.yaml')).map(f => [f.name, f]));
  return files.filter(f => !decisions.has(f.name)).map(({ name, verified, data }) => {
    const item = data as Proposal;
    if (item.schema_version !== 1 || !validOrigin(item) || item.id + '.yaml' !== name || item.ticket !== ticket
        || !utcTime(item.at) || !changeText(item.actor) || typeof item.spec !== 'string' || !validId(item.spec)
        || typeof item.revision !== 'string' || !/^[a-f0-9]{64}$/.test(item.revision)
        || ![item.base, item.draft].every(source => typeof source?.file === 'string' && Number.isSafeInteger(source.revision))
        || typeof item.impact !== 'string' || typeof item.base?.raw !== 'string' || typeof item.draft?.raw !== 'string'
        || typeof item.patch !== 'string' || !Array.isArray(item.links) || !Array.isArray(item.requirements)
        || item.requirements.some(r => typeof r?.id !== 'string' || typeof r.change !== 'string')
        || item.links.some(l => ![l?.origin, l?.relation, l?.target, l?.revision, l?.source].every(v => typeof v === 'string'))
        || item.base.sha256 !== digest(item.base.raw) || item.draft.sha256 !== digest(item.draft.raw)) {
      throw new Problem('changedProposal');
    }
    const file = decisions.get(item.id + '.decision.yaml');
    const trusted = verified && (!file || file.verified);
    let decision: Decision | null = null;
    if (file && trusted) {
      const { schema_version, ...receipt } = file.data;
      if (schema_version !== 1 || receipt.proposal !== item.id || receipt.revision !== item.revision
          || receipt.actor !== viewerAuthor || receipt.ticket !== ticket
          || receipt.base !== item.base.sha256 || receipt.draft !== item.draft.sha256) throw new Problem('changedProposal');
      decision = receipt as Decision;
    }
    const stale = trusted && (store.retired(item.id) || (!current(project, item, confirmed) && store.retired(item.id, true)));
    return { ...item, verified: trusted, decision, stale };
  });
}

export function changes(db: DatabaseSync, project: Project, ticket: string, worker: string) {
  const own = records(db, project, ticket, worker);
  const related = own.length ? ticketRecords(project).flatMap(({ ticket: row }) =>
    row.id === ticket ? own : records(db, project, row.id, worker)) : [];
  const proposals = own.map(item => {
    const touched = new Set(item.requirements.map(rule => rule.id));
    const added = new Set(item.requirements.filter(rule => rule.change === 'added').map(rule => rule.id));
    const conflicts = related.flatMap(other => {
      if (other === item || item.stale || other.stale || other.decision?.action === 'reject'
          || item.decision?.action === 'reject') return [];
      const sameBase = item.spec === other.spec && item.base.sha256 === other.base.sha256;
      const sameChild = item.prototype?.child && other.prototype?.child && item.draft.file === other.draft.file;
      const requirements = other.requirements.filter(rule => sameBase ? touched.has(rule.id)
        : rule.change === 'added' && added.has(rule.id)).map(rule => rule.id);
      if (!sameChild && !requirements.length) return [];
      return [{ ticket: other.ticket, proposal: other.id, requirements, ...(sameChild && { spec: other.spec }) }];
    });
    const state = !item.verified ? 'unverified' : item.stale ? 'stale' : conflicts.length ? 'conflict'
      : item.decision?.action === 'approve' ? 'approved' : item.decision ? 'rejected' : 'pending';
    const review_revision = digest(JSON.stringify([item.id, item.revision, item.patch, item.actor, item.at, state, conflicts]));
    return { ...item, state, review_revision, conflicts };
  });
  return { ticket, proposals: proposals.sort((a, b) => b.at.localeCompare(a.at)) };
}

export function changeCommand(db: DatabaseSync, project: Project, ticket: string, worker: string, actor: string,
  key: string, revision: string, input: Record<string, unknown>) {
  const store = changeStore(db, project, ticket);
  const fingerprint = digest(JSON.stringify(['documentation', store.scope, actor, revision, input]));
  // A prior receipt cannot attest to an export that has since disappeared or changed.
  store.files();
  const saved = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(key);
  if (saved) {
    if (saved.fingerprint !== fingerprint) throw new Problem('requestConflict');
    if (!saved.result) throw new Problem('uncertainCommand');
    return JSON.parse(String(saved.result));
  }
  if (input.action !== 'submit') {
    if (actor !== viewerAuthor) throw new Problem('humanRequired');
    const { action, proposal, reason } = input;
    if ((action !== 'approve' && action !== 'reject') || typeof proposal !== 'string'
        || !changeText(reason) || reason.length > 4000 || Object.keys(input).length !== 3) throw new Problem('invalidChange');
    const item = changes(db, project, ticket, worker).proposals.find(p => p.id === proposal);
    if (!item || item.review_revision !== revision || item.decision
        || !['pending', 'conflict'].includes(item.state)) throw new Problem('staleChange');
    if (action === 'approve' && item.conflicts.length) throw new Problem('proposalConflict');
    const receipt: Decision = { ticket, actor, action, proposal, reason, at: new Date().toISOString(),
      base: item.base.sha256, draft: item.draft.sha256, revision: item.revision, review_revision: revision };
    return store.save(key, fingerprint, proposal + '.decision.yaml', { schema_version: 1, ...receipt }, receipt);
  }
  const confirmed = input.prototype === undefined ? undefined : thread(db, project, ticket, worker).confirmed();
  const plan = previewChange(project, ticket, input, confirmed);
  if (plan.revision !== revision) throw new Problem('staleChange');
  const id = 'doc-' + randomUUID();
  const receipt = { id, ticket, actor, at: new Date().toISOString(), revision };
  return store.save(key, fingerprint, id + '.yaml', { schema_version: 1, ...receipt, ...plan }, receipt);
}
