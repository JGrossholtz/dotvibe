import { randomUUID } from 'node:crypto';
import type { TestResult } from './checks.js';
import { digest } from '../board.js';
import { sensitive } from '../codex.js';
import type { EpicArchitecture } from '../epic-plans.js';
import { Problem } from '../errors.js';
import { presentation } from '../locale.js';
import { viewerAuthor } from '../thread.js';
import type { Workflow } from '../workflow.js';
import type { Workspace } from '../worktrees.js';
import { clarify, describe, original, type Descriptions, modelFile, modelSource, readModel, readSpec, type Settings, specFile, specSource } from './documents.js';
import { candidateTree, type Change, fileAt, prepareCommit } from './revisions.js';
import type { Live } from './agents.js';
import type { Deployment } from './deployment.js';
import type { Showcase } from './validation.js';

const { text, format } = presentation();
export type Stage = 'spec' | 'design' | 'test_definition' | 'dev' | 'review' | 'global_test' | 'human_validation' | 'merge' | 'deploy' | 'done';
export const exercises = ['standard', 'guided', 'correction', 'retry', 'architecture', 'coverage', 'code', 'regression', 'limit'] as const;
export type Exercise = typeof exercises[number];
type Entry = {
  stage: Stage; next: Stage; outcome: string; at: string; actor: string; head: string; run_id: string;
  reviewed?: string; title?: string; files?: string[];
  check?: string; context?: string; resumed?: boolean; input_check?: string; input_finding?: string;
  artifacts?: Array<{ id: string; sha256: string }>;
  review_sha256?: string; feedback?: string;
};
export type Run = {
  ticket: string; base: string; head: string; stage: Stage; workflow_revision: string; agent_plan?: string;
  original: Settings; settings: Settings; revision: number; descriptions: Descriptions;
  epic_architecture?: EpicArchitecture;
  technical?: { parent: string; scope: string };
  spec?: string; design?: string; design_revision: number; spec_answers?: string[];
  question: string | null; discussion: boolean;
  history: Entry[]; sequence: number; exercise: Exercise; checks: TestResult[]; live?: Live;
  integration?: { base: string; head: string; branch: 'main' };
  delivery?: { previous: string | null; head: string; branch: 'main'; destination: 'delivery.git' };
  showcase?: Showcase;
  deployments?: Deployment[];
  simplified?: boolean; blocked?: string; exhausted?: boolean;
};
export type Notice = { author: string; text: string; after?: boolean; specAnswer?: boolean; approved?: string };
export type Step = { run: Run; messages: Notice[]; workspace: Workspace; home: string; workflow: Workflow; notes?: Record<string, string>; branch?: string };

export function begin(repo: string, ticket: string, base: string, workflow: Workflow, exercise: Exercise, live = false): Run {
  const source = fileAt(repo, base, specFile);
  const { settings, revision } = live ? { settings: original, revision: Number(/^revision: (\d+)$/m.exec(source)?.[1]) } : readSpec(source);
  const model = readModel(fileAt(repo, base, modelFile), settings, live);
  if (!Number.isSafeInteger(revision) || revision < 1) throw new Problem('labMismatch');
  return {
    ...model, ticket, base, head: base, stage: 'spec', workflow_revision: workflow.revision,
    exercise, checks: [], original: settings, settings, revision, question: live ? null : text['lab.question'],
    ...(live && { live: { pending: false, attempts: [] } }),
    discussion: false, history: [], sequence: 0
  };
}

export function currentChanges(repo: string, run: Run): Change[] {
  if (run.live) {
    if (!run.live.proposal || !['spec', 'design'].includes(run.stage)) return [];
    const path = run.stage === 'spec' ? specFile : modelFile;
    return [{ path, before: fileAt(repo, run.head, path), after: run.live.proposal }];
  }
  if (run.stage === 'spec' && !run.question) {
    return [{ path: specFile, before: fileAt(repo, run.head, specFile), after: specSource(run.settings, run.revision + 1) }];
  }
  if (run.stage === 'design') {
    if (!run.spec || fileAt(repo, run.spec, specFile) !== specSource(run.settings, run.revision + 1)) throw new Problem('labChanged');
    return [{ path: modelFile, before: fileAt(repo, run.head, modelFile),
      after: modelSource(run.settings, run.descriptions, run.design_revision + 1) }];
  }
  return [];
}

export function exit(step: Step, outcome: string, actor: string, evidence: Omit<Entry, 'stage' | 'next' | 'outcome' | 'at' | 'actor' | 'head' | 'run_id'> = {}) {
  const { run, workflow } = step;
  const from = workflow.stages.find(s => s.id === run.stage);
  const next = from?.transitions[outcome] as Stage | undefined;
  if (!next || (from?.gates.length && (actor !== viewerAuthor || !evidence.reviewed))) throw new Problem('labStage');
  if (run.history.length >= workflow.retry_policy!.max_total_transitions) throw new Problem('labLimit');
  run.history.push({ stage: run.stage, next, outcome, at: new Date().toISOString(), actor, head: run.head,
    run_id: 'run-' + randomUUID(), ...evidence });
  run.stage = next;
}

// A context is a local role checkpoint in this ticket, never a provider handle.
export function authorSession({ run, workflow }: Step) {
  const fresh = workflow.stages.find(s => s.id === run.stage)?.session_policy === 'fresh';
  const prior = fresh ? undefined : [...run.history].reverse().find(e => e.stage === run.stage);
  const last = run.history.at(-1);
  const finding = last?.next === run.stage && (last.stage === 'review' || last.outcome === 'revise') ? last : undefined;
  return { context: prior?.context ?? 'ctx-' + randomUUID(), resumed: !!prior,
    input_check: run.checks.at(-1)?.id, input_finding: finding?.run_id };
}

export function checkFields(data: Record<string, unknown>, ...fields: string[]) {
  if (Object.keys(data).some(key => key !== 'action' && !fields.includes(key))) throw new Problem('invalidRequest');
}

export function content(value: unknown, limit = 1000) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit || value.includes('\0')) throw new Problem('invalidMessage');
  if (sensitive(value)) throw new Problem('privateInput');
  return value;
}

export function scopeBase(run: Run) {
  if (run.live && run.technical && !run.spec) return run.base;
  if (!run.spec || !run.history.some(e => e.stage === 'spec' && e.head === run.spec && e.reviewed)) throw new Problem('labChanged');
  return run.spec;
}

export function scopeTrailer(run: Run) {
  return run.technical ? 'Epic: ' + run.technical.parent : 'Spec-Commit: ' + scopeBase(run);
}

export function criteria(repo: string, run: Run) {
  const specification = fileAt(repo, run.head, specFile);
  return run.technical ? specification + '\n\n## Approved technical scope\n\n' + run.technical.scope : specification;
}

export function approve(step: Step, revision: string) {
  const { run, workspace, messages } = step;
  const spec = run.stage === 'spec';
  const changes = currentChanges(workspace.path, run);
  if (!changes.length) throw new Problem('labStage');
  const tree = candidateTree(step.home, workspace, run.head, changes);
  const title = run.live ? (spec ? 'docs(print): record the reviewed requirements' : 'docs(print): update the technical contract')
    : spec ? 'docs(print): set ' + run.settings.size + ' with ' + run.settings.margin + ' mm margins'
    : 'docs(print): align validation and rendering with the page contract';
  const detail = run.live ? 'Apply the exact proposal reviewed in the ticket before handing off to the next role.'
    : spec ? 'Define the default paper size and minimum printable margin reviewed in the ticket.'
    : 'Document how the renderer and validator share the approved page settings.';
  run.head = prepareCommit(workspace, run.head, tree, title, detail, spec ? [] : [scopeTrailer(run)]);
  if (spec) {
    run.spec = run.head;
    const defaults = describe(run.original);
    const proposed = describe(run.settings);
    for (const field of Object.keys(defaults) as (keyof Descriptions)[]) {
      if (run.descriptions[field] === defaults[field]) run.descriptions[field] = proposed[field];
    }
    if (run.exercise === 'architecture') run.descriptions.contract = text['lab.duplicateDesign'];
  } else {
    run.design = run.head;
    run.design_revision++;
  }
  const author = run.live?.attempts.at(-1);
  exit(step, 'approved', viewerAuthor, { ...(author ? { context: author.context, resumed: author.resumed } : !spec && authorSession(step)),
    reviewed: revision, title,
    files: changes.map(change => change.path) });
  messages.push({ author: viewerAuthor, approved: run.head, text: format(spec ? 'lab.specDecision' : 'lab.designDecision', { commit: run.head }) });
  if (run.live) {
    run.live.pending = true;
    delete run.live.proposal;
    run.question = null;
  } else if (spec) messages.push({ author: 'agent:designer', after: true, text: text['lab.designDraft'] });
}

export function manualStep(step: Step, data: Record<string, unknown>, reviewed: string, request: string) {
  const { run, messages } = step;
  const { action } = data;
  if (action === 'note' && run.stage !== 'done') {
    checkFields(data, 'text');
    messages.push({ author: viewerAuthor, text: text['lab.note'] + ' · ' + content(data.text) });
    return;
  }
  if (run.stage === 'human_validation' && action === 'message' && run.showcase) {
    checkFields(data, 'text');
    const { margin } = run.settings;
    messages.push({ author: viewerAuthor, text: content(data.text) }, { author: 'agent:developer',
      text: run.showcase.expected + ' ' + format('validation.answer', { margin, below: margin - 1 }) });
    return;
  }
  if (run.stage === 'spec' && action === 'discuss' && !run.discussion) {
    checkFields(data);
    run.discussion = true;
    messages.push({ author: viewerAuthor, text: text['lab.discuss'] });
    const draft = clarify(sensitive(request) ? '' : request, run.settings, run.original);
    if (!draft.question) {
      run.settings = draft.settings;
      run.question = null;
    }
    messages.push({ author: 'agent:analyst', text: run.question ?? draft.reply });
    return;
  }
  if (run.stage === 'spec' && action === 'message' && run.discussion) {
    checkFields(data, 'text');
    const input = content(data.text);
    const { settings, question, reply } = clarify(input, run.settings, run.original);
    messages.push({ author: viewerAuthor, text: input }, { author: 'agent:analyst', text: reply });
    run.settings = settings;
    run.question = question;
    return;
  }
  if (run.stage === 'design' && action === 'editDesign') {
    checkFields(data, 'field', 'value');
    if (typeof data.field !== 'string' || !Object.hasOwn(run.descriptions, data.field)) throw new Problem('invalidRequest');
    const value = content(data.value, 500).trim();
    run.descriptions[data.field as keyof Descriptions] = value;
    messages.push({ author: viewerAuthor, text: format('lab.designEdit', { field: data.field }) + '\n' + value });
    return;
  }
  if ((action === 'approveSpec' && run.stage === 'spec') || (action === 'approveDesign' && run.stage === 'design')) {
    checkFields(data);
    return approve(step, reviewed);
  }
  throw new Problem('labStage');
}

export function status(run: Run) {
  if (run.blocked) return 'blocked';
  if (run.stage === 'deploy' && run.deployments?.at(-1)?.status === 'running') return 'working';
  if (run.live && (!run.discussion || run.live.needsGrant)) return 'waiting_input';
  if (run.live?.pending && run.stage !== 'global_test') {
    if (run.live.attempts.at(-1)?.status === 'running') return 'working';
    return 'queued';
  }
  if (run.live && run.question) return 'waiting_input';
  if ((run.stage === 'spec' || run.stage === 'design') && run.question) return 'waiting_input';
  if (['spec', 'design', 'human_validation', 'merge', 'deploy'].includes(run.stage)) return 'awaiting_review';
  return run.stage === 'done' ? 'done' : 'queued';
}

export const guidedReview = (run: Run) => run.workflow_revision !== 'standard-sdd@5';

export function fingerprint(ticket: string, run?: Run) {
  return digest(JSON.stringify([ticket, run ?? null]));
}
