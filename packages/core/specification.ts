import { isDeepStrictEqual } from 'node:util';
import { digest } from './board.js';
import { decisions, reference } from './checkpoint.js';
import { knowledgeDigest, specInstructions } from './clarification.js';
import { Problem } from './errors.js';
import { fingerprint } from './fingerprint.js';
import type { thread } from './thread.js';
import type { Project } from './tickets.js';
import type { Turn } from './turns.js';
import { loadWorkflow, pinnedWorkflow } from './workflow.js';
import { withWorkspace } from './worktrees.js';

type Owner = { root: string; id: string };
type Timeline = ReturnType<typeof thread>;

// A draft is the provider's final response plus the decisions actually available to that turn.
export function specification(project: Project, id: string, owner: Owner, timeline: Timeline, runs: Turn[]) {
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
    const revision = digest(JSON.stringify([id, visit, context, message.id, message.text, checkpoint]));
    return {
      facts, id: message.id, revision, checkpoint, candidate_revision: facts.candidate_revision,
      proposal: message.kind === 'proposal' ? message.text : null, decisions: facts.accepted_decisions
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
    const flow = pinnedWorkflow(project, ticket);
    const stage = flow.stages.find(s => s.id === 'spec');
    const agent = flow.profiles.find(p => p.id === stage?.agent_id);
    if (!stage || !agent || !stage.gates.some(g => g.type === 'human_approval' && g.scope === 'specification')
        || !isDeepStrictEqual(flow, loadWorkflow(project))) throw new Problem('workflowSnapshot');
    const state = fingerprint(workspace);
    const reasons = [];
    if (facts.base_revision !== state.base || facts.candidate_revision !== state.candidate
        || facts.tracked !== state.tracked || facts.untracked !== state.untracked) reasons.push('workspace_changed');
    if (facts.instruction_digest !== digest(specInstructions(project, agent).instructions)) reasons.push('instructions_changed');
    if (facts.knowledge_revision !== knowledgeDigest(project, ticket, record.body)) reasons.push('knowledge_changed');
    if (current.decisions.some(d => !effective.some(choice =>
      choice.question === d.question && choice.answer === d.answer))) reasons.push('answers_changed');
    const pending = turns.some(t => !t.finished_at) || snapshot.queued.length || ticket.status === 'working';
    const gate = pending ? 'pending' : reasons.length ? 'stale' : ticket.pending_question ? 'waiting_input'
      : current.proposal && ticket.status === 'awaiting_review' && !facts.open_questions.length
        && isDeepStrictEqual(current.decisions, effective) ? 'awaiting_approval' : 'pending';
    return {
      ticket: id, visit, context, gate, reasons, open_question: ticket.pending_question?.id,
      decisions: effective, approval: null, latest: { ...current, supersedes: previous?.id },
      diff: { answers, before: previous?.proposal ?? null, after: current.proposal }
    };
  });
}

export type Specification = ReturnType<typeof specification>;
