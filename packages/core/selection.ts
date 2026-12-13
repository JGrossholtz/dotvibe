import type { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual } from 'node:util';
import { latestCheck, type CheckResult } from './actions.js';
import { additionalChecks } from './candidate.js';
import { fingerprint } from './fingerprint.js';
import { digest } from './board.js';
import { changes } from './checkpoint.js';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import { git } from './git.js';
import { patchSet } from './selection-patch.js';
import { prepare, preparationView, preparedWorkspace, refreshTarget, targetHead } from './preparation.js';
import { originalWorkflow, previewHandoff, rechecks, startStandard } from './prototype-handoff.js';
import { thread, viewerAuthor } from './thread.js';
import { readPins } from './requirements.js';
import { reservations } from './reservations.js';
import { readTicket, type loadTicket, type Project } from './tickets.js';
import { loadWorkflow, pinnedWorkflow } from './workflow.js';
import { withWorkspace, type Workspace } from './worktrees.js';

const oid = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const unavailable = () => new Problem('selectionUnavailable');
const hash = (value: unknown) => digest(JSON.stringify(value));
type RecordFile = ReturnType<typeof loadTicket>;
type Choice = { commits?: string[]; hunks?: string[] };
export type Selection = Choice & {
  id: string; base: string; head: string; actor: string; at: string; patch_digest: string;
  source_digest: string; spec_revisions: Record<string, number>; requirements: string[];
};

function range(workspace: Workspace, head: string) {
  const { path, base } = workspace;
  if (!oid.test(head)) throw unavailable();
  const log = git(path, ['log', '--reverse', '--first-parent', '--no-show-signature',
    '--format=%H %P%x00%s', base + '..' + head, '--'], {});
  if (log === null || sensitive(log) || /[\u001b\ufffd]/.test(log)) throw unavailable();
  let parent = base;
  const commits = log.split('\n').filter(Boolean).map(line => {
    const [pair, title] = line.split('\0');
    const [id, prior, extra] = pair!.split(' ');
    if (!id || !oid.test(id) || prior !== parent || extra || !title) throw unavailable();
    parent = id;
    return { oid: id, parent: prior, title };
  });
  if (parent !== head) throw unavailable();
  return { base, head, commits, ...patchSet(path, base, head) };
}

function pick(path: string, source: ReturnType<typeof range>, choice: Choice) {
  const invalid = () => new Problem('invalidRequest');
  const ids = choice.hunks ?? choice.commits;
  if (Object.hasOwn(choice, 'hunks') === Object.hasOwn(choice, 'commits')
      || !Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length) throw invalid();
  const selected = new Set(ids);
  if (choice.hunks) {
    const hunks = source.hunks.filter(h => selected.has(h.id));
    if (hunks.length !== ids.length) throw invalid();
    const patch = hunks.map((h, i) => (hunks[i - 1]?.file === h.file ? '' : h.header) + h.patch).join('');
    return { choice: { hunks: hunks.map(h => h.id) }, patch };
  }
  const commits = source.commits.filter(c => selected.has(c.oid));
  if (commits.length !== ids.length || commits.length > 100) throw invalid();
  let patch = '';
  for (const c of commits) {
    const part = patchSet(path, c.parent, c.oid).patch;
    if (!part || Buffer.byteLength(patch) + Buffer.byteLength(part) > 1024 * 1024) throw unavailable();
    patch += part;
  }
  return { choice: { commits: commits.map(c => c.oid) }, patch };
}

function reviewCandidate(db: DatabaseSync, project: Project, home: string, record: RecordFile,
  preparation: ReturnType<typeof preparationView>, target: string, workflow: string) {
  const { ticket, body, raw } = record;
  const blockers: string[] = [];
  let check: CheckResult | null = null;
  let tests: ReturnType<typeof additionalChecks> = [];
  if (preparation?.state !== 'prepared') {
    blockers.push(preparation?.state === 'stale' ? 'targetChanged' : 'preparationRequired');
  } else {
    const { workspace, worktree } = preparedWorkspace(project, home, ticket, target, preparation);
    const task = { ...ticket, visit_id: worktree };
    const state = fingerprint(workspace);
    try {
      const action = loadWorkflow(project);
      const visit = { worktree, raw, action_digest: action.digest };
      check = latestCheck(db, project, ticket.selected_worker!, task, body, workspace, state, workflow, visit)[0] ?? null;
      if (!check) blockers.push('checkRequired');
      else if (!check.current) blockers.push('checkStale');
      else if (check.verdict !== 'PASS') blockers.push('checkFailed');
      tests = additionalChecks(project, home, ticket, workspace);
      if (!tests) blockers.push('additionalTests');
    } catch (error) {
      if (!(error instanceof Problem)) throw error;
      blockers.push(error.code === 'runReserved' ? 'runReserved' : 'checkStale');
    }
  }
  return { check, tests: tests ?? [], blockers, ready: blockers.length === 0, integration_allowed: false as const,
    required: rechecks };
}

function inspect(db: DatabaseSync, project: Project, home: string, workspace: Workspace, record: RecordFile, worktree: string) {
  const { ticket } = record;
  const { stage, prototype_selections: history = [] } = ticket;
  if (ticket.workflow !== 'prototype' || ticket.status !== 'manual' || !['trial', 'prepare'].includes(stage)
      || !Array.isArray(history)) throw new Problem('notPrototype');
  const flow = pinnedWorkflow(project, ticket);
  const trial = flow.stages.find(s => s.id === 'trial');
  const prepare = flow.stages.find(s => s.id === 'prepare');
  if (trial?.transitions.integrate !== 'prepare' || prepare?.transitions.revise !== 'trial'
      || [trial, prepare].some(s => s.action || s.gates.length || s.requires.length)) throw new Problem('workflowSnapshot');
  const current = git(workspace.path, ['rev-parse', '--verify', 'HEAD^{commit}']);
  const pinned = stage === 'prepare' ? history.at(-1) : undefined;
  if (!current || (stage === 'prepare' && (!pinned || pinned.base !== workspace.base))) throw unavailable();
  const source = range(workspace, pinned?.head ?? current);
  const dirty = changes(workspace, current).workspace_state === 'dirty';
  let selection = null;
  if (pinned) {
    const { patch, choice } = pick(workspace.path, source, pinned.hunks ? { hunks: pinned.hunks } : { commits: pinned.commits });
    if (pinned.patch_digest !== digest(patch) || pinned.source_digest !== digest(source.patch)
        || !isDeepStrictEqual(choice.hunks, pinned.hunks) || !isDeepStrictEqual(choice.commits, pinned.commits)) {
      throw unavailable();
    }
    selection = { ...pinned, patch };
  }
  const target = targetHead(project, ticket);
  const preparation = selection ? preparationView(project, home, ticket, selection.id, target) : null;
  const review = selection ? reviewCandidate(db, project, home, record, preparation, target, flow.digest) : null;
  const original = ticket.prototype_origin
    ? originalWorkflow(project, ticket, thread(db, project, ticket.id, ticket.selected_worker!).confirmed()) : undefined;
  const handoff = preparation?.state === 'prepared' && ticket.source.pull_request === null
    && !review?.blockers.includes('runReserved')
    ? previewHandoff(project, flow, original) : null;
  const revision = hash([record.raw, worktree, current, dirty, source.head, digest(source.patch), target, preparation, review, handoff]);
  return { ticket: ticket.id, revision, stage, dirty, current, ...source, selection, target, preparation,
    review, handoff, remote: ticket.source.remote, target_branch: ticket.source.target_branch, target_verified: ticket.source.remote === null };
}

export function selectionView(db: DatabaseSync, project: Project, home: string, id: string) {
  return withWorkspace(project, id, home, 'inspect', (workspace, record, _, worktree) => inspect(db, project, home, workspace, record, worktree));
}

export async function selectionCommand(db: DatabaseSync, project: Project, home: string, id: string, actor: string,
  key: string, revision: string, data: Record<string, unknown>, offline: boolean, active: () => boolean) {
  const fingerprint = hash([project.repo, project.knowledge, 'selection', id, actor, revision, data]);
  const receipt = () => {
    const saved = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(key);
    if (saved) {
      if (saved.fingerprint !== fingerprint) throw new Problem('requestConflict');
      if (!saved.result) throw new Problem('uncertainCommand');
      return JSON.parse(String(saved.result));
    }
  };
  const existing = receipt();
  if (existing) return existing;
  let refreshed: string | undefined;
  const original = readTicket(project, id);
  const handoff = data.action === 'handoff';
  if (handoff && actor !== viewerAuthor) throw new Problem('humanRequired');
  if ((data.action === 'prepare' || data.action === 'resolve' || handoff) && original.source.remote !== null) {
    if (Object.keys(data).length !== (handoff ? 3 : 1)) throw new Problem('invalidRequest');
    const before = selectionView(db, project, home, id);
    if (!before.selection || before.revision !== revision) throw new Problem('selectionChanged');
    refreshed = await refreshTarget(project, original, offline);
    if (!active()) throw new Problem('notRunning');
    const replay = receipt();
    if (replay) return replay;
  }
  return withWorkspace(project, id, home, 'inspect', (workspace, record, _, worktree) => {
    const view = inspect(db, project, home, workspace, record, worktree);
    if (view.revision !== revision) throw new Problem('selectionChanged');
    if (reservations(db).holds(worktree)) throw new Problem('runReserved');
    const { action, ...inputs } = data;
    const history = record.ticket.prototype_selections ?? [];
    let reserved = false;
    function reserve() {
      if (reserved) return;
      if (db.prepare('SELECT 1 FROM commands WHERE fingerprint = ? AND result IS NULL').get(fingerprint)) {
        throw new Problem('uncertainCommand');
      }
      db.prepare('INSERT INTO commands(id, fingerprint) VALUES(?, ?)').run(key, fingerprint);
      reserved = true;
    }
    if (handoff) {
      if (!view.handoff || !view.preparation || inputs.candidate !== view.preparation.candidate
          || inputs.workflow !== view.handoff.revision || Object.keys(inputs).length !== 2) throw new Problem('invalidRequest');
      if (refreshed && view.preparation.base !== refreshed) throw new Problem('targetChanged');
      reserve();
      const result = startStandard(project, home, record, view.preparation, view.handoff, actor);
      db.prepare('UPDATE commands SET result = ? WHERE id = ?').run(JSON.stringify(result), key);
      return result;
    }
    let fields;
    if (action === 'select' && !view.selection && Object.keys(inputs).every(k => k === 'hunks' || k === 'commits')) {
      const { choice, patch } = pick(workspace.path, view, inputs);
      const pins = readPins(project.knowledge, record.ticket);
      const selection: Selection = {
        id: fingerprint, actor, at: new Date().toISOString(), base: view.base, head: view.head, ...choice,
        patch_digest: digest(patch), source_digest: digest(view.patch),
        spec_revisions: Object.fromEntries(pins.documents.map(s => [s.id, s.revision])),
        requirements: pins.references.map(r => r.id)
      };
      fields = { stage: 'prepare', prototype_selections: [...history, selection] };
    } else if ((action === 'prepare' || action === 'resolve') && view.selection && !Object.keys(inputs).length) {
      const prepared = prepare(project, home, record.ticket, view.selection, refreshed ?? view.target,
        view.preparation, actor, action === 'resolve', reserve);
      fields = { stage: 'prepare', prototype_preparations: prepared };
    } else if (action === 'revise' && view.selection && !Object.keys(inputs).length) {
      fields = { stage: 'trial' };
    } else throw new Problem('invalidRequest');

    const candidate = fields.prototype_preparations?.at(-1)?.candidate;
    const result = { id: view.selection?.id ?? fingerprint, stage: fields.stage, candidate };
    reserve();
    if (!fields.prototype_preparations || fields.prototype_preparations !== record.ticket.prototype_preparations) {
      record.update(fields);
    }
    db.prepare('UPDATE commands SET result = ? WHERE id = ?').run(JSON.stringify(result), key);
    return result;
  });
}
