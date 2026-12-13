import type { CheckResult } from './actions.js';
import { digest } from './board.js';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import { git } from './git.js';
import type { Criterion } from './requirements.js';
import type { Binding } from './sessions.js';
import type { Message } from './thread.js';
import type { Ticket } from './tickets.js';
import type { Workspace } from './worktrees.js';

export function changes(workspace: Workspace, candidate: string) {
  function names(args: string[]) {
    const raw = git(workspace.path, args);
    if (raw === null || (raw && !raw.endsWith('\0'))) throw new Problem('unverifiedFiles');
    return raw.split('\0').filter(Boolean);
  }
  // An index hiding local edits cannot certify a clean checkpoint.
  if (names(['ls-files', '-v', '-z']).some(line => !line.startsWith('H '))) throw new Problem('unverifiedFiles');
  const edited = names(['status', '--porcelain=v1', '-z', '--no-renames', '--untracked-files=all']).map(s => s.slice(3));
  const committed = names(['diff', '--name-only', '--no-renames', '-z', workspace.base, candidate, '--']);
  const paths = [...new Set([...edited, ...committed])].sort();
  if (paths.some(p => !p || /[\x00-\x1f\ufffd]/.test(p) || sensitive(p))) throw new Problem('unverifiedFiles');
  return { workspace_state: edited.length ? 'dirty' : 'clean', changed_files: paths };
}

// Keep public references to the effective answers. An answer is never a workflow approval.
export function decisions(messages: Message[], visit: string, context: string) {
  const scoped = messages.filter(m => m.visit_id === visit && m.context_id === context);
  const questions = new Set(scoped.filter(m => m.kind === 'question').map(m => m.id));
  const relevant = scoped.filter(m => m.author === 'local:owner');
  const replacements = new Map(relevant.filter(m => m.kind === 'correction' && m.corrects).map(m => [m.corrects, m]));
  return relevant.filter(m => m.kind === 'answer' && m.reply_to).map(original => {
    if (!questions.has(original.reply_to!)) throw new Problem('checkpointPending');
    let current = original;
    const seen = new Set<string>();
    while (replacements.has(current.id)) {
      if (seen.has(current.id)) throw new Problem('threadConflict');
      seen.add(current.id);
      current = replacements.get(current.id)!;
    }
    return { question: original.reply_to!, answer: current.id };
  });
}

export function handoff(ticket: Ticket, binding: Binding, files: ReturnType<typeof changes>,
  requirements: Omit<Criterion, 'text'>[], results: CheckResult[], messages: Message[], response: Message) {
  const { base, candidate, knowledge, tracked, untracked } = binding.workspace;
  const question = response.kind === 'question' ? response.id : ticket.pending_question?.id;
  return {
    schema_version: 1, source_run: response.run_id!, goal: ticket.title, requirements,
    accepted_decisions: decisions(messages, response.visit_id!, response.context_id!),
    repository: binding.repository, base_revision: base, candidate_revision: candidate,
    knowledge_revision: knowledge, workflow_revision: binding.workflow_revision,
    instruction_digest: binding.instruction_digest, tracked, untracked, ...files,
    results, evidence: results.map(r => r.run), open_questions: question ? [question] : [],
    next_action: question ? 'answer_question' : 'review_proposal'
  };
}

export type Checkpoint = ReturnType<typeof handoff>;

export function reference(message: Message) {
  if (!message.checkpoint || message.kind !== 'handoff') throw new Problem('checkpointPending');
  return { id: message.id, sha256: digest(JSON.stringify(message.checkpoint)) };
}
