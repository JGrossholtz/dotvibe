import { checkpoint, mergeExit } from './graph-routes.js';
import type { DatabaseSync } from 'node:sqlite';
import { latestCheck, type ProjectCheck } from './actions.js';
import { digest } from './board.js';
import { changes } from './checkpoint.js';
import { checkStatus } from './coverage.js';
import { testCatalog } from './test-catalog.js';
import { evidenceContext, ticketProject } from './test-inputs.js';
import { results } from './results.js';
import { sensitive } from './codex.js';
import type { fingerprint } from './fingerprint.js';
import { git } from './git.js';
import { targetBlocker } from './integration.js';
import type { Project, Ticket } from './tickets.js';
import { viewerAuthor, type Message } from './thread.js';
import type { Attempt } from './transitions.js';
import type { Workflow } from './workflow.js';
import type { Workspace } from './worktrees.js';

export type Applied = Message & { transition: Attempt };

function committed(workspace: Workspace, candidate: string, check: ProjectCheck) {
  return check.inputs.every(({ path }) => {
    const blob = git(workspace.path, ['rev-parse', '--verify', candidate + ':' + path]);
    return !!blob && blob === git(workspace.path, ['hash-object', '--no-filters', '--', path]);
  });
}

function patchFor(workspace: Workspace, candidate: string) {
  const patch = git(workspace.path, ['diff', '--no-color', '--no-ext-diff', '--no-textconv', '--no-renames',
    '--src-prefix=a/', '--dst-prefix=b/', '--full-index', workspace.base, candidate, '--'], { maxBuffer: 1024 * 1024 });
  if (!patch || sensitive(patch) || /[\u0000\u001b\ufffd]|^Binary files /m.test(patch)) return null;
  return patch;
}

export function additionalChecks(project: Project, root: string, ticket: Ticket, workspace: Workspace) {
  const ids = new Set([...(ticket.tests ?? []), ...(ticket.agentic_tests ?? [])]);
  ids.delete('project.checks');
  if (!ids.size) return [];
  const selected = ticketProject(project, workspace.path);
  const context = evidenceContext(selected);
  const catalog = testCatalog(selected);
  const rows = results(selected);
  const checks = [];
  for (const id of ids) {
    const test = catalog.get(id);
    if (!test || test.scope !== 'task') return null;
    if (!test.mandatory) continue;
    const reports = rows.filter(r => r.case === id && r.release === ticket.target_version);
    const status = checkStatus(test, reports, [], context, root, Date.now());
    if (!reports[0] || status.status !== 'pass') return null;
    checks.push({ test: id, run: reports[0].run_id, sha256: reports[0].receipt_digest });
  }
  return checks;
}

export function reviewPolicy(flow: Workflow) {
  const tests = flow.stages.find(s => s.id === 'global_test');
  const review = flow.stages.find(s => s.id === 'review');
  const approval = flow.stages.find(s => s.id === 'validation');
  const merge = flow.stages.find(s => s.id === 'merge');
  return review?.role === 'reviewer' && review.mode === 'assisted' && review.session_policy === 'fresh_independent'
    && review.read_only && review.allowed_context.includes('candidate_diff') && review.allowed_context.includes('test_evidence')
    && (review.transitions.ready === 'validation' || (review.transitions.ready === 'global_test'
      && checkpoint(tests, 'validation') && tests?.transitions.failed === 'dev'))
    && !review.gates.length && !review.action
    && approval?.mode === 'gate' && approval.gates.length === 1 && approval.gates[0]?.type === 'human_approval'
    && approval.gates[0].scope === 'candidate_revisions' && approval.transitions.approved === 'merge' && !approval.action
    && merge?.mode === 'manual' && merge.role === 'integration' && !merge.action && !merge.gates.length
    && mergeExit(flow.stages.find(s => s.id === merge.transitions.merged))
    && !review.requires.length && !approval.requires.length && !merge.requires.length;
}

function inspectPacket(db: DatabaseSync, project: Project, root: string, ticket: Ticket, body: string,
  workspace: Workspace, state: ReturnType<typeof fingerprint>, flow: Workflow, entry: Applied | undefined, visit?: string) {
  const { base, candidate } = state;
  const target = ticket.source.target_branch;
  const check = entry?.transition.check;
  const blockers: string[] = [];
  if (!reviewPolicy(flow)) blockers.push('gatePending');
  const targetIssue = targetBlocker(project.repo, ticket, base);
  if (targetIssue) blockers.push(targetIssue);
  const empty = { base, target, candidate, blockers };
  const blocked = () => ({ ...empty, state: 'blocked' as const, check: null, files: [], patch: null, patch_digest: null, digest: null, tests: [] });
  if (!entry || !check || entry.transition.from !== 'test' || entry.transition.to !== 'review'
      || !visit || entry.transition.next_visit !== visit || entry.transition.result !== 'passed'
      || check.result !== 'PASS' || check.exit_code !== 0 || check.visit_id !== entry.visit_id || check.run_id !== entry.run_id) {
    blockers.push('checkRequired');
    return blocked();
  }
  const result = latestCheck(db, project, ticket.selected_worker!, ticket, body, workspace, state, flow.digest)[0];
  if (!result?.current || result.verdict !== 'PASS' || result.run !== check.run_id
      || check.workspace_digest !== digest(JSON.stringify(state)) || check.source_commit !== candidate
      || check.target_version !== ticket.target_version || check.knowledge_revision !== result.knowledge_revision
      || entry.transition.workflow_digest !== flow.digest) blockers.push('checkStale');
  const tests = additionalChecks(project, root, ticket, workspace);
  if (!tests) blockers.push('additionalTests');
  if (!tests || blockers.length) return blocked();
  const { workspace_state, changed_files: files } = changes(workspace, candidate);
  if (workspace_state !== 'clean' || !committed(workspace, candidate, check)) blockers.push('uncommittedInputs');
  if (!files.length || git(workspace.path, ['merge-base', '--is-ancestor', base, candidate]) !== '') blockers.push('targetChanged');
  if (blockers.length) return blocked();
  const patch = patchFor(workspace, candidate);
  if (!patch) {
    blockers.push('patchUnavailable');
    return blocked();
  }
  const patch_digest = digest(patch);
  const binding = digest(JSON.stringify([ticket.id, ticket.source, base, candidate, flow.digest, check, patch_digest, tests]));
  return { ...empty, state: 'review' as const, tests, files, patch, patch_digest, check, digest: binding };
}

type Packet = Omit<Extract<ReturnType<typeof inspectPacket>, { state: 'review' }>, 'state'>;

export function recommendation(packet: Packet) {
  return { revision: packet.digest, base: packet.base, candidate: packet.candidate, target: packet.target,
    knowledge_revision: packet.check.knowledge_revision, test_run: packet.check.run_id,
    patch_digest: packet.patch_digest, tests: packet.tests };
}

export type Recommendation = ReturnType<typeof recommendation>;

export function candidateApproval(packet: Packet, review: string, visit: string, reason: string, run: string) {
  const decision = { scope: 'candidate_revisions' as const, review, ...recommendation(packet) };
  return { ...decision, digest: digest(JSON.stringify([decision, viewerAuthor, visit, reason, run])) };
}

export type Approval = ReturnType<typeof candidateApproval>;

// Only a continuous chain of locally confirmed visits can confer authority.
export function localCandidate(db: DatabaseSync, project: Project, root: string, ticket: Ticket, body: string,
  workspace: Workspace, state: ReturnType<typeof fingerprint>, flow: Workflow, moves: Applied[], scope: string) {
  const merging = ticket.stage === 'merge';
  const validating = ticket.stage === 'validation';
  const approved = merging ? moves.at(-1) : undefined;
  const guided = (merging || validating) && flow.stages.find(s => s.id === 'review')?.transitions.ready === 'global_test';
  const validationVisit = merging ? approved?.visit_id : ticket.visit_id;
  const global = guided ? moves.at(merging ? -2 : -1) : undefined;
  const index = -1 - Number(merging) - Number(guided);
  const reviewed = merging || validating ? moves.at(index) : undefined;
  const checked = moves.at(merging || validating ? index - 1 : -1);
  const packet = inspectPacket(db, project, root, ticket, body, workspace, state, flow, checked,
    merging || validating ? reviewed?.visit_id : ticket.visit_id);
  const { blockers } = packet;
  if (db.prepare('SELECT 1 FROM integration_intents WHERE scope = ?').get(scope)) blockers.push('uncertainCommand');
  const review = reviewed?.transition.review;
  const approval = approved?.transition.approval;
  if (guided && (!global || global.author !== viewerAuthor || global.transition.from !== 'global_test'
      || global.transition.result !== 'completed' || !global.transition.reason || global.transition.to !== 'validation'
      || global.transition.next_visit !== validationVisit || global.transition.candidate_revision !== packet.candidate)) {
    blockers.push('gatePending');
  }
  if ((merging || validating) && (!review || reviewed?.author !== viewerAuthor || reviewed.transition.from !== 'review'
      || reviewed.transition.to !== (guided ? 'global_test' : 'validation')
      || reviewed.transition.next_visit !== (guided ? global?.visit_id : validationVisit)
      || (packet.digest && review.revision !== packet.digest))) blockers.push('gatePending');
  if (merging && (!approval || approved?.author !== viewerAuthor || approved.transition.from !== 'validation'
      || approved.transition.to !== 'merge' || approved.transition.next_visit !== ticket.visit_id
      || approval.review !== reviewed?.id || approval.revision !== review?.revision)) blockers.push('gatePending');

  // Retire the recommendation as well as a subsequent grant on observed input drift.
  const cause = blockers.find(code => code !== 'targetOccupied');
  for (const message of [reviewed, approved]) {
    if (!message?.transition.review && !message?.transition.approval) continue;
    if (cause) db.prepare('INSERT OR IGNORE INTO expired_candidate_decisions VALUES (?, ?, ?, ?)')
      .run(scope, message.id, cause, new Date().toISOString());
    if (db.prepare('SELECT 1 FROM expired_candidate_decisions WHERE scope = ? AND message = ?').get(scope, message.id)) {
      if (!blockers.includes('decisionExpired')) blockers.push('decisionExpired');
    }
  }
  if (packet.state === 'blocked' || blockers.length) {
    return { ...packet, state: 'blocked' as const, digest: null, review: null, decision: null };
  }
  return { ...packet, state: merging ? 'merge' as const : validating ? 'validation' as const : 'review' as const,
    review: reviewed && review ? { ...review, id: reviewed.id, author: reviewed.author, at: reviewed.at } : null,
    decision: approved && approval ? { ...approval, id: approved.id, author: approved.author, at: approved.at } : null };
}
