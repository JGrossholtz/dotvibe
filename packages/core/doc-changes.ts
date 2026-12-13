import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { digest } from './board.js';
import { type ChangePreview, previewChange } from './doc-preview.js';
import { changeStore } from './doc-store.js';
import { Problem } from './errors.js';
import { type Project, utcTime } from './tickets.js';

type Proposal = ChangePreview & { schema_version: 1; id: string; actor: string; at: string };

export function changes(db: DatabaseSync, project: Project, ticket: string) {
  const store = changeStore(db, project, ticket);
  const proposals = store.files().map(({ name, verified, data }) => {
    const item = data as Proposal;
    if (item.schema_version !== 1 || item.id + '.yaml' !== name || item.ticket !== ticket
        || !utcTime(item.at) || typeof item.actor !== 'string' || typeof item.spec !== 'string'
        || typeof item.impact !== 'string' || typeof item.base?.raw !== 'string' || typeof item.draft?.raw !== 'string'
        || typeof item.patch !== 'string' || !Array.isArray(item.links) || !Array.isArray(item.requirements)
        || item.requirements.some(r => typeof r?.id !== 'string' || typeof r.change !== 'string')
        || item.links.some(l => ![l?.origin, l?.relation, l?.target, l?.revision, l?.source].every(v => typeof v === 'string'))
        || item.base.sha256 !== digest(item.base.raw) || item.draft.sha256 !== digest(item.draft.raw)) {
      throw new Problem('changedProposal');
    }
    return { ...item, verified };
  });
  return { ticket, proposals: proposals.sort((a, b) => b.at.localeCompare(a.at)) };
}

export function changeCommand(db: DatabaseSync, project: Project, ticket: string, actor: string,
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
  const plan = previewChange(project, ticket, input);
  if (plan.revision !== revision) throw new Problem('staleChange');
  const id = 'doc-' + randomUUID();
  const receipt = { id, ticket, actor, at: new Date().toISOString(), revision };
  return store.save(key, fingerprint, id + '.yaml', { schema_version: 1, ...receipt, ...plan }, receipt);
}
