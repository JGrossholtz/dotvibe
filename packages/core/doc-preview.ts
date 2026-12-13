import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Document, isSeq, parseDocument } from 'yaml';
import { digest } from './board.js';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import { requireTrial, selectFindings } from './findings.js';
import { relationships } from './record-links.js';
import { specifications, specSource } from './requirements.js';
import { markdownDiff, requirementChanges } from './spec-history.js';
import { specTree } from './spec-tree.js';
import type { Message } from './thread.js';
import { type Project, readTicket } from './tickets.js';
import { pinnedWorkflow } from './workflow.js';

export const changeText = (value: unknown): value is string =>
  typeof value === 'string' && !!value.trim() && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value);

function newDocument(project: Project, id: string) {
  const name = id.toLowerCase() + '.md';
  if (readdirSync(join(project.knowledge, 'docs/specs')).some(file => file.toLowerCase() === name)) {
    throw new Problem('specDuplicate', [id]);
  }
  return { file: 'docs/specs/' + name, revision: 0, raw: '', sha256: digest(''), body: '', requirements: [] };
}

export function changePlan(project: Project, ticket: string, input: Record<string, unknown>, confirmed?: Message[], historical = false) {
  const { action, spec, text, impact } = input;
  const task = readTicket(project, ticket);
  if (action !== 'submit' || Object.keys(input).length !== (input.prototype === undefined ? 4 : 5) || typeof spec !== 'string'
      || !changeText(text) || !changeText(impact) || impact.length > 4000
      || Buffer.byteLength(JSON.stringify(input)) > 128 * 1024 || task.kind !== 'task') {
    throw new Problem('invalidChange');
  }
  const sources = [...specifications(project.knowledge)];
  const tree = specTree(sources);
  const anchor = tree.docs.get(spec);
  if (!anchor) throw new Problem('missingSpec');
  const selected = input.prototype === undefined ? undefined : selectFindings(project, ticket, input.prototype, confirmed ?? []);
  if (selected && !historical) {
    requireTrial(task);
    const stage = pinnedWorkflow(project, task).stages.find(s => s.id === task.stage);
    if (stage?.transitions.propose_spec !== task.stage) throw new Problem('trialRequired');
  }
  const child = selected?.child;
  const id = child?.id ?? spec;
  const original = child ? newDocument(project, id) : anchor;
  const { file, raw, revision, sha256 } = original;
  const body = text.replaceAll('\r\n', '\n');
  if (body === original.body || /^---\s*\n/.test(body)) throw new Problem('invalidChange');
  if ([raw, body, impact].some(sensitive)) throw new Problem('privateInput');

  const header = child ? new Document({ id, title: child.title, parent: spec, revision: 1, status: 'draft', locale: anchor.locale })
    : parseDocument(raw.slice(4, raw.indexOf('\n---\n', 4)));
  header.set('revision', revision + 1);
  header.set('status', 'draft');
  header.delete('approval');
  if (selected) {
    const origin = { ticket, observations: selected.observations.map(o => o.id), artifacts: selected.artifacts.map(a => a.id) };
    if (header.has('prototype_sources')) {
      if (!isSeq(header.get('prototype_sources'))) throw new Problem('invalidChange');
      header.addIn(['prototype_sources'], origin);
    } else header.set('prototype_sources', [origin]);
  }
  const next = specSource(file, '---\n' + header.toString() + '---\n' + body)!;
  const projected = specTree(child ? [...sources, next] : sources.map(source => source.file === file ? next : source));
  const requirements = requirementChanges(original, projected.show(id));
  if (selected && !requirements.length) throw new Problem('findingRequirement');
  const affected = new Set([id, ...requirements.map(r => r.id)]);
  const links = relationships(project, tree).edges.filter(link => affected.has(link.target)
    && !(selected && link.origin === ticket));
  const draft = { file, revision: revision + 1, raw: next.raw, sha256: next.sha256 };
  const parent = child ? { id: spec, revision: anchor.revision, file: anchor.file, sha256: anchor.sha256 } : undefined;
  const proposal = { ticket, spec: id, base: { file, raw, revision, sha256 }, draft, requirements, impact, links,
    ...(selected && { prototype: { ...selected, parent } }) };
  return { ...proposal, revision: digest(JSON.stringify(proposal)) };
}

export function previewChange(project: Project, ticket: string, input: Record<string, unknown>, confirmed?: Message[]) {
  const plan = changePlan(project, ticket, input, confirmed);
  return { ...plan, patch: markdownDiff(plan.base.raw, plan.draft.raw) };
}

export type ChangePreview = ReturnType<typeof previewChange>;
