import type { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual } from 'node:util';
import { digest } from './board.js';
import { decisions, reference } from './checkpoint.js';
import { knowledgeDigest, specInstructions } from './clarification.js';
import { readEpicProposal } from './epic-plans.js';
import { commitEdits, previewEdits } from './spec-edits.js';
import { projectSources } from './project-sources.js';
import { Problem } from './errors.js';
import { fingerprint } from './fingerprint.js';
import type { SpecDecision, thread } from './thread.js';
import type { Project } from './tickets.js';
import type { Turn } from './turns.js';
import { verifiedWorkflow, agentWorkflow } from './verified-workflow.js';
import { withWorkspace } from './worktrees.js';

type Owner = { root: string; id: string };
type Timeline = ReturnType<typeof thread>;

// A draft is the provider's final response plus the decisions actually available to that turn.
export function specification(db: DatabaseSync, project: Project, id: string, owner: Owner, timeline: Timeline, runs: Turn[]) {
  const { snapshot } = timeline;
  const { visit_id: visit, context_id: context } = snapshot;
  if (!visit || !context || snapshot.pending_exports) throw new Problem('checkpointPending');
  const messages = timeline.confirmed();
  const turns = runs.filter(t => t.discussion?.visit === visit && t.discussion.context === context);
  const completed = turns.filter(t => t.status === 'completed');
  function draft(turn: Turn) {
    const { response, checkpoint } = turn.discussion!;
    const record = snapshot.messages.find(m => m.id === checkpoint?.id);
    const facts = record?.checkpoint;
    const message = messages.find(m => m.id === response);
    if (!checkpoint || !record || !facts || !message || message.author !== 'agent:codex'
        || message.visit_id !== visit || message.context_id !== context || message.run_id !== turn.run_id
        || message.kind !== turn.output?.kind || message.text !== turn.output.text
        || record.reply_to !== message.id || record.run_id !== turn.run_id || record.author !== 'worker:' + owner.id
        || reference(record).sha256 !== checkpoint.sha256) throw new Problem('checkpointPending');
    const revision = digest(JSON.stringify([id, visit, context, message.id, message.text, checkpoint, ...(turn.spec_edits ? [turn.spec_edits] : [])]));
    const epic = message.kind === 'proposal' ? readEpicProposal(message.text) : undefined;
    return {
      ...(turn.spec_edits && { edits: previewEdits(db, turn.spec_edits) }),
      epic, facts, id: message.id, revision, checkpoint, candidate_revision: facts.candidate_revision,
      knowledge_revision: facts.knowledge_revision, workflow_revision: facts.workflow_revision,
      requirements: facts.requirements, proposal: message.kind === 'proposal' && !epic ? message.text : null,
      decisions: facts.accepted_decisions
    };
  }
  const source = completed[0];
  if (!source) throw new Problem('checkpointPending');
  const { facts, ...current } = draft(source);
  const previous = completed[1] && draft(completed[1]);
  const effective = decisions(messages, visit, context);
  const answers = current.decisions.flatMap(choice => {
    const prior = previous?.decisions.find(d => d.question === choice.question);
    return prior?.answer === choice.answer ? [] :
      [{ question: choice.question, before: prior?.answer ?? null, after: choice.answer }];
  });

  return withWorkspace(project, id, owner.root, 'inspect', (workspace, record, _, worktree) => {
    const { ticket } = record;
    if (digest(record.raw) !== snapshot.revision || ticket.stage !== 'spec' || ticket.workflow !== 'standard-sdd'
        || ticket.selected_worker !== owner.id || worktree !== source.worktree) throw new Problem('reviewChanged');
    const flow = verifiedWorkflow(db, project, ticket);
    const stage = flow.stages.find(s => s.id === 'spec');
    const configured = agentWorkflow(project, ticket, flow, source);
    const agent = configured.profiles.find(p => p.id === source.profile);
    if (!stage || !agent || !stage.gates.some(g => g.type === 'human_approval' && g.scope === 'specification')) throw new Problem('workflowSnapshot');
    const state = fingerprint(workspace);
    const reasons = [];
    const prior = [...messages].reverse().find(m => m.kind === 'decision' && m.author === 'local:owner'
      && m.visit_id === visit && m.context_id === context && m.decision?.scope === 'specification');
    const committed = prior?.decision?.commit && prior.reply_to === current.id && prior.decision.revision === current.revision
      && prior.decision.commit === state.candidate && prior.decision.workspace_digest === digest(JSON.stringify(state));
    if (!committed && (facts.base_revision !== state.base || facts.candidate_revision !== state.candidate
        || facts.tracked !== state.tracked || facts.untracked !== state.untracked)) reasons.push('workspace_changed');
    if (source.spec_edits && source.project_sources?.digest !== projectSources(project, facts.candidate_revision).scope.digest) {
      reasons.push('knowledge_changed');
    }
    if (facts.instruction_digest !== digest(specInstructions(project, agent).instructions)) reasons.push('instructions_changed');
    if (facts.knowledge_revision !== knowledgeDigest(project, ticket, record.body)) reasons.push('knowledge_changed');
    if (current.decisions.some(d => !effective.some(choice =>
      choice.question === d.question && choice.answer === d.answer))) reasons.push('answers_changed');
    const pending = runs.some(t => !t.finished_at) || snapshot.queued.length || ticket.status === 'working';
    let gate = pending ? 'pending' : reasons.length ? 'stale' : ticket.pending_question ? 'waiting_input'
      : (current.proposal || current.epic) && ticket.status === 'awaiting_review' && !facts.open_questions.length
        && isDeepStrictEqual(current.decisions, effective) ? 'awaiting_approval' : 'pending';
    let approval = null;
    if (prior?.decision) {
      // An observed change permanently retires the decision, even if the old bytes are restored later.
      const same = prior.reply_to === current.id && prior.decision.outcome === 'approved'
        && prior.decision.revision === current.revision;
      if (!same || reasons.length || ticket.pending_question) {
        db.prepare('INSERT OR IGNORE INTO expired_spec_decisions VALUES (?, ?, ?, ?)')
          .run(timeline.scope, prior.id, reasons[0] ?? 'superseded', new Date().toISOString());
      }
      const expired = db.prepare('SELECT cause FROM expired_spec_decisions WHERE scope = ? AND message = ?')
        .get(timeline.scope, prior.id);
      if (gate === 'awaiting_approval' && same && !expired) gate = 'approved';
      approval = { commit: prior.decision.commit, id: prior.id, author: prior.author, at: prior.at, current: gate === 'approved',
        revision: prior.decision.revision, reason: expired?.cause };
    }
    return {
      ticket: id, visit, context, gate, reasons, open_question: ticket.pending_question?.id,
      decisions: effective, approval, latest: { ...current, supersedes: previous?.id },
      diff: { answers, before: previous?.proposal ?? null, after: current.proposal }
    };
  });
}

export type Specification = ReturnType<typeof specification>;

export function approveSpecification(db: DatabaseSync, project: Project, id: string, owner: Owner, timeline: Timeline,
  runs: Turn[], data: Record<string, unknown>, key: string, revision: string) {
  const { proposal, decision } = data;
  if (typeof proposal !== 'string' || decision !== 'approve' || Object.keys(data).length !== 2) {
    throw new Problem('invalidRequest');
  }
  return timeline.approveSpec(key, proposal, revision, (): SpecDecision => {
    const { latest, gate } = specification(db, project, id, owner, timeline, runs);
    if (gate !== 'awaiting_approval' || latest.epic || proposal !== latest.id || revision !== latest.revision) {
      throw new Problem('reviewChanged');
    }
    const { candidate_revision, knowledge_revision, workflow_revision } = latest;
    const turn = runs.find(r => r.discussion?.response === proposal);
    const editKey = turn?.spec_edits;
    const applied = editKey && withWorkspace(project, id, owner.root, 'inspect', (workspace, record, _, worktree) => {
      if (worktree !== turn.worktree || digest(record.raw) !== timeline.snapshot.revision ||
          turn.project_sources?.digest !== projectSources(project, candidate_revision).scope.digest) throw new Problem('reviewChanged');
      return commitEdits(db, editKey, workspace, candidate_revision);
    });
    return { ...(applied || {}), scope: 'specification', outcome: 'approved', proposal, revision,
      candidate_revision, knowledge_revision, workflow_revision };
  });
}
