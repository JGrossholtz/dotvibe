import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { digest } from '../board.js';
import { codexProgram } from '../codex-process.js';
import { sensitive, startCodex, type Progress } from '../codex.js';
import { Problem } from '../errors.js';
import { git } from '../git.js';
import { presentation } from '../locale.js';
import type { Project } from '../tickets.js';
import { viewerAuthor } from '../thread.js';
import { layoutFile, testFile } from './checks.js';
import { requestRevision } from './delivery.js';
import { modelFile, specFile } from './documents.js';
import { approve, checkFields, content, type Run, type Stage, type Step } from './flow.js';
import { reviewInput } from './review.js';
import { fileAt } from './revisions.js';
import { instructions, roles, type Role } from './roles.js';

const { text, format } = presentation();

export type Attempt = {
  id: string; stage: Stage; role: Role; model: string; context: string; resumed: boolean;
  status: 'running' | 'completed' | 'cancelled' | 'failed' | 'interrupted';
  started: string; finished?: string; verified?: boolean; reason?: string;
};
export type Live = {
  pending: boolean; request?: string; queued?: string; proposal?: string; needsGrant?: boolean;
  attempts: Attempt[];
};

export const activeAttempt = (run: Run) => {
  const attempt = run.live?.attempts.at(-1);
  return attempt?.status === 'running' ? attempt : undefined;
};

function inputs(step: Step, resume: boolean) {
  const { run, workspace } = step;
  const { stage, head, live } = run;
  const repo = workspace.path;
  if (stage === 'review') return { stage, ...reviewInput(repo, run) };
  const last = run.history.at(-1);
  const request = live!.request;
  if (resume && (stage === 'spec' || (stage === 'design' && request))) {
    return { stage, request, question: run.question };
  }
  const tests = git(repo, ['show', head + ':' + testFile], {}) ?? '';
  const check = run.checks.at(-1);
  return {
    stage, request, criteria: fileAt(repo, head, specFile), source: fileAt(repo, head, layoutFile),
    ...(stage !== 'spec' && { design: fileAt(repo, head, modelFile), spec: run.spec }),
    ...(['test_definition', 'dev'].includes(stage) && { tests, designCommit: run.design,
      results: check?.cases, testedTree: check?.tree }),
    ...(last?.next === stage && last.feedback && { finding: last.feedback })
  };
}

export function agents(db: DatabaseSync, project: Project, owner: { id: string; root: string }, notify: () => void) {
  db.exec('CREATE TABLE IF NOT EXISTS print_grants (ticket TEXT PRIMARY KEY, binding TEXT NOT NULL)');
  db.exec('CREATE TABLE IF NOT EXISTS print_sessions (context TEXT PRIMARY KEY, binding TEXT NOT NULL, handle TEXT UNIQUE NOT NULL, confirmed TEXT NOT NULL)');
  const activity = new Map<string, Progress | 'connecting' | 'checking'>();
  const calls = new Map<string, ReturnType<typeof startCodex>>();
  const stopped = new Set<string>();

  function programFor(step: Step, worktree: string) {
    const program = codexProgram(project, owner.root, undefined, false);
    if (!step.workflow.profiles.every(p => p.model && program.models.includes(p.model))) throw new Problem('modelUnavailable');
    const binding = digest(JSON.stringify([program, owner.id, project, step.run.ticket, step.run.base, worktree, step.workflow.digest]));
    return { program, binding };
  }

  function manual(step: Step, worktree: string, data: Record<string, unknown>, revision: string, request: string) {
    const { run, messages } = step;
    const live = run.live!;
    const chat = run.stage === 'spec' || run.stage === 'design' || run.stage === 'merge';
    const active = activeAttempt(run);
    const say = (value: string) => messages.push({ author: viewerAuthor, text: value });
    if (data.action === 'stop' && active) {
      checkFields(data);
      if (!calls.has(run.ticket) || stopped.has(active.id)) throw new Problem('labStage');
      stopped.add(active.id);
      calls.get(run.ticket)?.cancel();
      say(text['agents.stopRequested']);
      return;
    }
    if (data.action === 'note' && run.stage !== 'done') {
      checkFields(data, 'text');
      say(text['lab.note'] + ' · ' + content(data.text));
      return;
    }
    if (data.action === 'discuss' && !active && (chat || live.pending)) {
      checkFields(data, 'turns');
      const count = data.turns;
      if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 1 || count > 50) throw new Problem('invalidRequest');
      if (run.turns.remaining && !run.blocked) throw new Problem('labStage');
      if (sensitive(request)) throw new Problem('privateInput');
      const { binding } = programFor(step, worktree);
      db.prepare('INSERT OR REPLACE INTO print_grants(ticket,binding) VALUES(?,?)').run(run.ticket, binding);
      if (!run.turns.total) {
        live.request = request;
        live.pending = true;
      }
      run.turns.total += count - run.turns.remaining;
      run.turns.remaining = count;
      delete run.blocked;
      delete live.needsGrant;
      say(format('agents.granted', { count }));
      return;
    }
    if (data.action === 'message' && chat && !run.blocked) {
      checkFields(data, 'text');
      const input = content(data.text);
      if (!run.turns.remaining || (live.pending && !active && run.turns.remaining < 2)) throw new Problem('labTurns');
      if (live.queued) throw new Problem('labPending');
      if (run.stage === 'merge') {
        requestRevision(project.repo, step, revision, input);
        live.pending = true;
        return;
      }
      if (live.pending) live.queued = input;
      else {
        live.request = input;
        live.pending = true;
      }
      delete live.proposal;
      say(input);
      return;
    }
    if (!live.pending && !active && !run.blocked && live.proposal &&
        ((data.action === 'approveSpec' && run.stage === 'spec') || (data.action === 'approveDesign' && run.stage === 'design'))) {
      checkFields(data);
      return approve(step, revision);
    }
    throw new Problem('labStage');
  }

  function phase(ticket: string, stage?: Progress | 'connecting' | 'checking') {
    if (stage) activity.set(ticket, stage);
    else activity.delete(ticket);
    notify();
  }

  // A durable reservation precedes every provider call. Losing the response cannot refund a call or replay it on restart.
  function reserve(step: Step, worktree: string) {
    const { run, workflow } = step;
    const live = run.live!;
    const role = workflow.stages.find(stage => stage.id === run.stage)?.agent_id as Role;
    if (!Object.hasOwn(roles, role) || !live.pending || activeAttempt(run) || run.turns.remaining < 1) throw new Problem('labStage');
    const limits = workflow.retry_policy!;
    if (run.history.length >= limits.max_total_transitions ||
        run.history.filter(e => e.stage === run.stage).length >= limits.max_attempts_per_stage) throw new Problem('labLimit');
    const { program, binding } = programFor(step, worktree);
    if (db.prepare('SELECT binding FROM print_grants WHERE ticket=?').get(run.ticket)?.binding !== binding) throw new Problem('reviewChanged');
    const profile = roles[role];
    const independent = role === 'reviewer';
    const scope = digest(JSON.stringify([binding, role, profile, instructions(role)]));
    const previous = independent ? undefined : [...live.attempts].reverse().find(a => a.role === role);
    const saved = previous?.status === 'completed'
      ? db.prepare('SELECT * FROM print_sessions WHERE context=? AND confirmed=? AND binding=?')
        .get(previous.context, previous.id, scope) : undefined;
    const resume = saved && String(saved.handle);
    const input = JSON.stringify(inputs(step, !!resume));
    if (sensitive(input) || Buffer.byteLength(input) > 90000) throw new Problem('privateInput');
    const attempt: Attempt = {
      id: 'run-' + randomUUID(), role, stage: run.stage, model: profile.model, status: 'running',
      context: resume ? previous!.context : 'ctx-' + randomUUID(), resumed: !!resume, started: new Date().toISOString()
    };
    live.attempts.push(attempt);
    run.turns.remaining--;
    return async () => {
      let handle = '';
      phase(run.ticket, 'connecting');
      try {
        const call = startCodex({
          program, model: profile.model, input, instructions: instructions(role), contract: profile,
          session: independent ? undefined : { resume, verify(value) {
            const existing = db.prepare('SELECT context FROM print_sessions WHERE handle=?').get(value);
            if (existing && existing.context !== attempt.context) throw new Problem('sessionConflict');
            handle = value;
          } }
        }, event => {
          if (event === 'model_verified') attempt.verified = true;
          phase(run.ticket, event);
        });
        calls.set(run.ticket, call);
        const result = await call.done;
        if (result.status === 'cancelled' || stopped.has(attempt.id)) throw new Problem('agentStopped');
        if (result.status !== 'completed' || !result.output?.fields || !attempt.verified) throw new Problem(result.reason ?? 'invalidCompletion');
        if (!independent) {
          if (!handle) throw new Problem('sessionConflict');
          db.prepare('INSERT INTO print_sessions(context,binding,handle,confirmed) VALUES(?,?,?,?) ' +
            'ON CONFLICT(context) DO UPDATE SET confirmed=excluded.confirmed')
            .run(attempt.context, scope, handle, attempt.id);
        }
        phase(run.ticket, 'checking');
        return result.output.fields;
      } finally {
        calls.delete(run.ticket);
        stopped.delete(attempt.id);
      }
    };
  }
  return { manual, reserve, phase, activity, close() { for (const call of calls.values()) call.cancel(); } };
}
