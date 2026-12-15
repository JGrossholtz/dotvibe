import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { digest } from './board.js';
import { sensitive } from './codex.js';
import { epicColor, isEpicColor, type EpicColor } from './epic-colors.js';
import { Problem } from './errors.js';
import { recoverPlan, savePlan, type Change } from './planning-writes.js';
import { scopeProof } from './task-entry.js';
import { standardType } from './ticket-types.js';
import { loadTicket, prepareTask, releaseRecord, ticketRecords, validId, type Project, type Ticket } from './tickets.js';

export const triage = [
  'First decide whether the request fits one independently testable change with a coherent acceptance outcome.',
  'Keep a request in one ticket when its parts serve one outcome that should be delivered together.',
  'For broader work with independently deliverable outcomes, discuss an epic plan before changing specifications.',
  'Talk to the owner like a product analyst. Describe how you interpret the request and compare plausible ways to split or sequence the work. Explain the trade-off and recommend an approach for this ticket.',
  'Describe what each proposed ticket delivers, why any prerequisite matters, and what can wait. Invite feedback on scope or order before approval. Use short paragraphs or bullets in the chat message.',
  'If a decision about scope would change the split, explain the options and ask a focused question before proposing the plan. Incorporate the owner’s feedback into the next version of the plan.',
  'For each non-bug child, state in goal who benefits, what they can do and why it matters. Use plain language. A user story format is optional.',
  'In acceptance give a starting condition, an action and an observable result. For a bug, describe actual versus expected behavior and a regression check without requiring a new benefit.',
  'After its prerequisites, each child must be usable and testable without waiting for a later sibling. Regroup work that only delivers value together. Leave shared technical prerequisites to Architecture.',
  'Use two or more children. Every child needs a unique short key, a title, a goal, observable acceptance criteria, and a type.',
  'Use string fields key, title, goal, acceptance, and type. Types are feature, bug, or documentation.',
  'Use distinct keys made of letters, digits, hyphens, or underscores, starting with a letter or digit. Do not reuse existing ticket IDs as keys.',
  'An optional depends_on array contains child keys or existing ticket IDs. Leave it out unless a dependency is necessary.'
].join(' ');

export type EpicChild = {
  key: string; title: string; goal: string; acceptance: string; type: string;
  depends_on: string[]; target_version?: string | null;
};
type Approval = { ticket: string; children: string[] };

const keys = ['key', 'title', 'goal', 'acceptance', 'type', 'depends_on', 'target_version'];
export function epicChildren(value: unknown, architecture = false): EpicChild[] {
  if (!Array.isArray(value) || value.length < 2 || value.length > 12) throw new Problem('epicPlan');
  const used = new Set<string>();
  const titles = new Set<string>();
  return value.map(child => {
    if (!child || typeof child !== 'object' || Object.keys(child).some(key => !keys.includes(key))) throw new Problem('epicPlan');
    const { key, title, goal, acceptance, type, depends_on = [], target_version } = child;
    const validText = (text: unknown, limit: number): text is string => typeof text === 'string'
      && !!text.trim() && text.length <= limit && !text.includes('\0') && !sensitive(text);
    if (!validText(key, 80) || !validId(key) || used.has(key) ||
        !validText(title, 160) || titles.has(title.trim().toLowerCase()) ||
        !validText(goal, 1000) || !validText(acceptance, 1200) || !standardType(type) || (!architecture && type === 'technical') ||
        !Array.isArray(depends_on) || depends_on.some(id => typeof id !== 'string' || id.length > 80 || !validId(id)) ||
        new Set(depends_on).size !== depends_on.length ||
        (target_version !== undefined && target_version !== null &&
          (typeof target_version !== 'string' || target_version.length > 80 || !validId(target_version)))) throw new Problem('epicPlan');
    used.add(key);
    titles.add(title.trim().toLowerCase());
    return { key, title: title.trim(), goal: goal.trim(), acceptance: acceptance.trim(), type, depends_on,
      ...(target_version !== undefined && { target_version }) };
  });
}

export const epicPrefix = 'EPIC PLAN\n';
export function readEpicProposal(text: string) {
  if (!text.startsWith(epicPrefix)) return;
  try {
    const { summary, children } = JSON.parse(text.slice(epicPrefix.length));
    if (typeof summary !== 'string' || !summary.trim() || summary.length > 1500 || sensitive(summary)) throw new Problem('epicPlan');
    return { summary, children: epicChildren(children) };
  } catch { throw new Problem('epicPlan'); }
}

function validatePlan(project: Project, ticket: Ticket, children: EpicChild[]) {
  const { id } = ticket;
  const ids = new Map(children.map(child => [child.key, 'DV-' + randomUUID()]));
  const graph = new Map<string, string[]>();
  const records = ticketRecords(project);
  for (const { ticket: item } of records) {
    graph.set(item.id, [...item.depends_on]);
  }
  for (const child of children) {
    if (graph.has(child.key)) throw new Problem('epicAmbiguousRef', [child.key]);
  }
  for (const { ticket: item } of records) {
    if (item.parent && graph.has(item.parent)) graph.get(item.parent)!.push(item.id);
  }
  graph.get(id)!.push(...ids.values());
  const reviewed = children.map(child => {
    const target = child.target_version === undefined ? ticket.target_version : child.target_version;
    if (target) {
      const version = releaseRecord(project, target);
      if (!version) throw new Problem('invalidVersion');
      if (version.frozen) throw new Problem('frozenVersion');
    }
    const dependencies = child.depends_on.map(ref => ids.get(ref) ?? ref);
    graph.set(ids.get(child.key)!, dependencies);
    return { ...child, target, dependencies };
  });
  const visiting = new Set<string>();
  const checked = new Set<string>();
  function visit(node: string) {
    if (checked.has(node)) return;
    if (visiting.has(node) || !graph.has(node)) throw new Problem('epicDependency', [node]);
    visiting.add(node);
    for (const prerequisite of graph.get(node)!) visit(prerequisite);
    visiting.delete(node);
    checked.add(node);
  }
  visit(id);
  return { ids, reviewed };
}

export type EpicArchitecture = {
  children: EpicChild[]; color: EpicColor; revision: string; approved_by: 'local:owner'; at: string;
};

export function architecturePlan(project: Project, id: string, revision: string, input: unknown, color: unknown): EpicArchitecture {
  const { ticket } = loadTicket(project, id);
  if (ticket.kind !== 'task' || ticket.workflow !== 'standard-sdd' || ticket.stage !== 'spec') throw new Problem('reviewChanged');
  if (color !== undefined && !isEpicColor(color)) throw new Problem('invalidRequest');
  const children = epicChildren(input);
  validatePlan(project, ticket, children);
  return { children, color: epicColor(id, color), revision, approved_by: 'local:owner', at: new Date().toISOString() };
}

// The architect can suggest additional prerequisites but cannot replace a product outcome.
export function extendPlan(plan: EpicArchitecture, technical: unknown, dependencies: unknown) {
  if (!Array.isArray(technical) || technical.some(child => child?.type !== 'technical') ||
      !dependencies || typeof dependencies !== 'object' || Array.isArray(dependencies) ||
      Object.keys(dependencies).some(key => !plan.children.some(child => child.key === key))) throw new Problem('epicPlan');
  const functional = plan.children.map(child => {
    const extra = Object.hasOwn(dependencies, child.key) ? (dependencies as Record<string, unknown>)[child.key] : [];
    if (!Array.isArray(extra)) throw new Problem('epicPlan');
    return { ...child, depends_on: [...new Set([...child.depends_on, ...extra])] };
  });
  return epicChildren([...functional, ...technical], true);
}

// A manual Architecture stage has no provider run. Save the reviewable plan with the ticket.
export function reviewEpic(db: DatabaseSync, project: Project, id: string, key: string, revision: string,
  input: unknown, color: unknown, verify: () => string) {
  recoverPlan(db, project);
  const signature = digest(JSON.stringify([project.repo, project.knowledge, 'review-epic', id, revision, input, color]));
  const existing = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(key);
  if (existing) {
    if (existing.fingerprint !== signature || !existing.result) throw new Problem('requestConflict');
    return JSON.parse(String(existing.result));
  }
  const expected = verify();
  const { raw, render } = loadTicket(project, id);
  if (digest(raw) !== expected) throw new Problem('reviewChanged');
  const epic_architecture = architecturePlan(project, id, revision, input, color);
  const after = render({ stage: 'design', status: 'manual', visit_id: 'visit-' + randomUUID(),
    context_id: null, pending_question: null, epic_architecture });
  const result = { ticket: id, revision: digest(after) };
  savePlan(db, project, key, signature, [{ kind: 'ticket', id, before: raw, after }], result);
  return result;
}

// Child IDs are allocated with the receipt. Recovery can replay only those exact records.
export function approveEpic(db: DatabaseSync, project: Project, id: string, key: string, revision: string,
  input: unknown, color: unknown, verify: () => { ticketRevision: string; proposal: string; architecture?: EpicArchitecture }): Approval {
  recoverPlan(db, project);
  const children = epicChildren(input, true);
  if (color !== undefined && !isEpicColor(color)) throw new Problem('invalidRequest');
  const signature = digest(JSON.stringify([project.repo, project.knowledge, 'epic-plan', id, revision, children,
    ...(color === undefined ? [] : [color])]));
  const existing = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(key);
  if (existing) {
    if (existing.fingerprint !== signature || !existing.result) throw new Problem('requestConflict');
    return JSON.parse(String(existing.result));
  }
  const { ticketRevision, proposal, architecture } = verify();
  const { ticket, raw, render } = loadTicket(project, id);
  if (digest(raw) !== ticketRevision || ticket.kind !== 'task' || ticket.workflow !== 'standard-sdd' || ticket.stage !== 'design' || !architecture) {
    throw new Problem('reviewChanged');
  }
  const { ids, reviewed } = validatePlan(project, ticket, children);
  const scope = architecture.children;
  const functional = children.filter(child => child.type !== 'technical');
  if (functional.length !== scope.length || scope.some(child => {
    const current = functional.find(item => item.key === child.key);
    return !current || current.title !== child.title || current.type !== child.type ||
      current.goal !== child.goal || current.acceptance !== child.acceptance;
  })) throw new Problem('reviewChanged');

  const changes: Change[] = [];
  const technical: Record<string, string> = {};
  for (const child of reviewed) {
    const prepared = prepareTask(project, { title: child.title, type: child.type, priority: ticket.priority,
      branch: ticket.source.target_branch, remote: ticket.source.remote ?? undefined, targetVersion: child.target ?? undefined,
      description: child.goal + '\n\n## Acceptance criteria\n\n' + child.acceptance
    }, ids.get(child.key), id, child.dependencies);
    if (child.type === 'technical') technical[prepared.ticket.id] = scopeProof(project, prepared.ticket, prepared.body);
    changes.push({ kind: 'ticket', id: prepared.ticket.id, before: null, after: prepared.bytes });
  }
  const receipt = { ticket: id, children: [...ids.values()], ...(Object.keys(technical).length && { technical }) };
  const epic_plan = { from: 'design' as const, previous_revision: ticketRevision, proposal, approved_by: 'local:owner',
    at: new Date().toISOString(), children: receipt.children };
  changes.push({ kind: 'ticket', id, before: raw, after: render({
    kind: 'epic', stage: 'backlog', status: 'planned', pending_question: null, epic_plan, epic_color: epicColor(id, color ?? architecture.color)
  }) });
  savePlan(db, project, key, signature, changes, receipt);
  return receipt;
}
