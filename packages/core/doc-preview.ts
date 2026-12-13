import { parseDocument } from 'yaml';
import { digest } from './board.js';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import { relationships } from './record-links.js';
import { specifications, specSource } from './requirements.js';
import { markdownDiff, requirementChanges } from './spec-history.js';
import { specTree } from './spec-tree.js';
import { type Project, readTicket } from './tickets.js';

export const changeText = (value: unknown): value is string =>
  typeof value === 'string' && !!value.trim() && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value);

export function changePlan(project: Project, ticket: string, input: Record<string, unknown>) {
  const { action, spec, text, impact } = input;
  if (action !== 'submit' || Object.keys(input).length !== 4 || typeof spec !== 'string'
      || !changeText(text) || !changeText(impact) || impact.length > 4000
      || Buffer.byteLength(JSON.stringify(input)) > 128 * 1024 || readTicket(project, ticket).kind !== 'task') {
    throw new Problem('invalidChange');
  }
  const sources = [...specifications(project.knowledge)];
  const tree = specTree(sources);
  const original = tree.docs.get(spec);
  if (!original) throw new Problem('missingSpec');
  const { file, raw, revision, sha256 } = original;
  const body = text.replaceAll('\r\n', '\n');
  if (body === original.body || /^---\s*\n/.test(body)) throw new Problem('invalidChange');
  if ([raw, body, impact].some(sensitive)) throw new Problem('privateInput');

  const header = parseDocument(raw.slice(4, raw.indexOf('\n---\n', 4)));
  header.set('revision', revision + 1);
  header.set('status', 'draft');
  header.delete('approval');
  const next = specSource(file, '---\n' + header.toString() + '---\n' + body)!;
  const projected = specTree(sources.map(source => source.file === file ? next : source));
  const requirements = requirementChanges(original, projected.show(spec));
  const affected = new Set([spec, ...requirements.map(r => r.id)]);
  const links = relationships(project, tree).edges.filter(link => affected.has(link.target));
  const draft = { file, revision: revision + 1, raw: next.raw, sha256: next.sha256 };
  const proposal = { ticket, spec, base: { file, raw, revision, sha256 }, draft, requirements, impact, links };
  return { ...proposal, revision: digest(JSON.stringify(proposal)) };
}

export function previewChange(project: Project, ticket: string, input: Record<string, unknown>) {
  const plan = changePlan(project, ticket, input);
  return { ...plan, patch: markdownDiff(plan.base.raw, plan.draft.raw) };
}

export type ChangePreview = ReturnType<typeof previewChange>;
