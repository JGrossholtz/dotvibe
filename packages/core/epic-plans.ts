import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { digest } from './board.js';
import { sensitive } from './codex.js';
import { epicColor, isEpicColor } from './epic-colors.js';
import { Problem } from './errors.js';
import { recoverPlan, savePlan, type Change } from './planning-writes.js';
import { standardType } from './ticket-types.js';
import { loadTicket, prepareTask, releaseRecord, ticketRecords, validId, type Project } from './tickets.js';

export const triage = [
  'First decide whether the request fits one independently testable change with a coherent acceptance outcome.',
  'Keep a request in one ticket when its parts serve one outcome that should be delivered together.',
  'For broader work with independently deliverable outcomes, discuss an epic plan before changing specifications.',
  'Talk to the owner like a product analyst. Describe how you interpret the request and compare plausible ways to split or sequence the work. Explain the trade-off and recommend an approach for this ticket.',
  'Describe what each proposed ticket delivers, why any prerequisite matters, and what can wait. Invite feedback on scope or order before approval. Use short paragraphs or bullets in the chat message.',
  'If a decision about scope would change the split, explain the options and ask a focused question before proposing the plan. Incorporate the owner’s feedback into the next version of the plan.',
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
export function epicChildren(value: unknown): EpicChild[] {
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
        !validText(goal, 1000) || !validText(acceptance, 1200) || !standardType(type) ||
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

// Child IDs are allocated with the receipt. Recovery can replay only those exact records.
export function approveEpic(db: DatabaseSync, project: Project, id: string, key: string, revision: string,
  input: unknown, color: unknown, verify: () => { ticketRevision: string; proposal: string }): Approval {
  recoverPlan(db, project);
  const children = epicChildren(input);
  if (color !== undefined && !isEpicColor(color)) throw new Problem('invalidRequest');
  const signature = digest(JSON.stringify([project.repo, project.knowledge, 'epic-plan', id, revision, children,
    ...(color === undefined ? [] : [color])]));
  const existing = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(key);
  if (existing) {
    if (existing.fingerprint !== signature || !existing.result) throw new Problem('requestConflict');
    return JSON.parse(String(existing.result));
  }
  const { ticketRevision, proposal } = verify();
  const { ticket, raw, render } = loadTicket(project, id);
  if (digest(raw) !== ticketRevision || ticket.kind !== 'task' || ticket.workflow !== 'standard-sdd' || ticket.stage !== 'spec') {
    throw new Problem('reviewChanged');
  }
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

  const changes: Change[] = [];
  for (const child of reviewed) {
    const prepared = prepareTask(project, { title: child.title, type: child.type, priority: ticket.priority,
      branch: ticket.source.target_branch, remote: ticket.source.remote ?? undefined, targetVersion: child.target ?? undefined,
      description: child.goal + '\n\n## Acceptance criteria\n\n' + child.acceptance
    }, ids.get(child.key), id, child.dependencies);
    changes.push({ kind: 'ticket', id: prepared.ticket.id, before: null, after: prepared.bytes });
  }
  const receipt = { ticket: id, children: [...ids.values()] };
  const epic_plan = { previous_revision: ticketRevision, proposal, approved_by: 'local:owner',
    at: new Date().toISOString(), children: receipt.children };
  changes.push({ kind: 'ticket', id, before: raw, after: render({
    kind: 'epic', stage: 'backlog', status: 'planned', pending_question: null, epic_plan, epic_color: epicColor(id, color)
  }) });
  savePlan(db, project, key, signature, changes, receipt);
  return receipt;
}
