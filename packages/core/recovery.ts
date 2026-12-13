import type { CheckResult } from './actions.js';
import { decisions, reference } from './checkpoint.js';
import { Problem } from './errors.js';
import type { Binding } from './sessions.js';
import type { Message, Thread } from './thread.js';
import type { Turn } from './turns.js';

export function verifyHandoff(source: Turn, snapshot: Thread, confirmed: Message[], binding: Binding, results: CheckResult[]) {
  const prior = source.discussion;
  const checkpoint = prior?.checkpoint;
  const stored = checkpoint && snapshot.messages.find(m => m.id === checkpoint.id);
  const facts = stored?.checkpoint;
  const visit = snapshot.visit_id;
  const context = snapshot.context_id;
  const verified = new Map(confirmed.map(m => [m.id, m]));
  const question = prior?.response && verified.get(prior.response);
  if (!visit || !context || !checkpoint || !stored || !facts || !question || snapshot.pending_exports
      || reference(stored).sha256 !== checkpoint.sha256 || stored.reply_to !== question.id
      || stored.author !== 'worker:' + binding.worker || stored.run_id !== source.run_id
      || stored.visit_id !== visit || stored.context_id !== context || prior?.visit !== visit || prior.context !== context
      || source.status !== 'completed' || source.worktree !== binding.worktree || source.ticket !== binding.ticket
      || question.run_id !== source.run_id || question.kind !== 'question' || question.author !== 'agent:codex'
      || facts.source_run !== source.run_id || facts.repository !== binding.repository
      || facts.base_revision !== binding.workspace.base || facts.open_questions[0] !== question.id) {
    throw new Problem('checkpointPending');
  }

  const { candidate, tracked, untracked, knowledge } = binding.workspace;
  const changed = facts.candidate_revision !== candidate || facts.tracked !== tracked || facts.untracked !== untracked;
  if (changed && facts.workspace_state !== 'clean') throw new Problem('missingWorkspaceEdits');
  const refreshed = [];
  if (changed) refreshed.push('workspace');
  if (facts.knowledge_revision !== knowledge) refreshed.push('knowledge');
  if (facts.instruction_digest !== binding.instruction_digest) refreshed.push('instructions');

  const choices = decisions(confirmed, visit, context);
  if (facts.accepted_decisions.some(d => !choices.some(choice => choice.question === d.question)
      || !verified.has(d.answer))) throw new Problem('checkpointPending');
  const current = results.filter(r => r.current);
  const known = new Set([...facts.evidence, ...results.map(r => r.run)]);
  const stale_results = [...known].filter(id => !current.some(r => r.run === id));
  const previous = choices.filter(d => d.question !== question.id);
  const active = choices.find(d => d.question === question.id);
  // A fresh session gets resolved decisions once. Keep the full correction chain in the ticket.
  const resolved = new Set<string>();
  for (const choice of choices) {
    let entry = verified.get(choice.answer);
    while (entry) {
      if (entry.id !== active?.answer) resolved.add(entry.id);
      if (!entry.corrects) break;
      entry = verified.get(entry.corrects);
    }
  }
  function content(id: string) {
    const m = verified.get(id);
    if (!m || m.context_id !== context || m.visit_id !== visit) throw new Problem('checkpointPending');
    return { id, text: m.text };
  }
  return {
    resolved, active,
    review: { checkpoint, source_run: source.run_id, reason: snapshot.continuation_error ?? 'explicit_fresh',
      refreshed, decisions: previous, stale_results, results: current },
    input: {
      results: current, candidate_revision: candidate, base_revision: binding.workspace.base, knowledge_revision: knowledge,
      decisions: previous.map(d => ({ question: content(d.question), answer: content(d.answer) })),
      question: content(question.id)
    }
  };
}

export type Recovery = ReturnType<typeof verifyHandoff>;
