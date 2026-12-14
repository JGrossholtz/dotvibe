import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { digest } from '../board.js';
import { claudeProgram, startClaudeReview } from '../claude.js';
import { codexProgram } from '../codex-process.js';
import { sensitive, startCodex, type Outcome, type Progress } from '../codex.js';
import { Problem } from '../errors.js';
import { git } from '../git.js';
import { presentation } from '../locale.js';
import type { Project } from '../tickets.js';
import { viewerAuthor } from '../thread.js';
import { layoutFile, testFile } from './checks.js';
import { requestRevision } from './delivery.js';
import { modelFile, specFile } from './documents.js';
import { approve, checkFields, content, guidedReview, type Run, type Stage, type Step } from './flow.js';
import { stageRoles } from './settings.js';
import { reviewInput } from './review.js';
import { fileAt } from './revisions.js';
import { instructions, roles, type Role } from './roles.js';

const { text } = presentation();

export type Attempt = {
  id: string; stage: Stage; role: Role; model: string; context: string; resumed: boolean;
  status: 'running' | 'completed' | 'cancelled' | 'failed' | 'interrupted';
  started: string; finished?: string; verified?: boolean; reason?: string;
  profile?: string; effort?: string; visit?: number; runner?: string;
};
export type Live = {
  pending: boolean; request?: string; queued?: string; proposal?: string; needsGrant?: true | 'legacy';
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
  if (stage === 'human_validation') {
    if (!resume || !run.showcase) throw new Problem('printContext');
    if (request) return { stage, request };
    const global = run.checks.at(-1)!;
    return { stage, candidate: head, example: run.showcase.example,
      global: { outcome: global.outcome, passed: global.passed, id: global.id } };
  }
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
  db.exec('CREATE TABLE IF NOT EXISTS print_review_grants (ticket TEXT PRIMARY KEY, binding TEXT NOT NULL)');
  const calls = new Map<string, { cancel(): void; done: Promise<Outcome> }>();
  const stopped = new Set<string>();

  function programFor(step: Step, worktree: string) {
    const program = codexProgram(project, owner.root, undefined, false);
    if (!step.workflow.profiles.every(p => !p.used_by.length ||
        (p.runner === 'codex' && p.model && program.models.includes(p.model)) ||
        (p.runner === 'claude' && p.read_only && p.allowed_roles.join() === 'reviewer' && p.used_by.join() === 'review'))) {
      throw new Problem('modelUnavailable');
    }
    const binding = digest(JSON.stringify([program, owner.id, project, step.run.ticket, step.run.base, worktree, step.workflow.digest]));
    return { program, binding };
  }

  // A reviewer can sign in later. Bind that permission separately to preserve the developer's context.
  function reviewAccess(workflow: Step['workflow'], run: Run | undefined, revision: string) {
    if (!run || (run.discussion && !run.live?.needsGrant)) return { revision };
    const agent = workflow.profiles.find(p => p.used_by.includes('review') && p.runner === 'claude');
    if (!agent?.model) return { revision };
    try {
      const binding = digest(JSON.stringify(claudeProgram(project, owner.root, agent.model)));
      return { binding, revision: digest(JSON.stringify([revision, binding])) };
    } catch (error) {
      const issue = error instanceof Problem ? error : new Problem('claudeDisabled');
      return { issue, revision: digest(JSON.stringify([revision, issue.code])) };
    }
  }

  function manual(step: Step, worktree: string, data: Record<string, unknown>, revision: string, request: string,
    access: ReturnType<typeof reviewAccess>) {
    const { run, messages } = step;
    const live = run.live!;
    const chat = ['spec', 'design', 'human_validation', 'merge'].includes(run.stage);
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
    if (data.action === 'discuss' && !active && !run.exhausted && (!run.discussion || live.needsGrant)) {
      checkFields(data);
      if (sensitive(request)) throw new Problem('privateInput');
      if (run.stage === 'review' && access.issue) throw access.issue;
      const { binding } = programFor(step, worktree);
      if (access.binding) {
        db.prepare('INSERT OR REPLACE INTO print_review_grants(ticket,binding) VALUES(?,?)').run(run.ticket, access.binding);
      } else db.prepare('DELETE FROM print_review_grants WHERE ticket=?').run(run.ticket);
      db.prepare('INSERT OR REPLACE INTO print_grants(ticket,binding) VALUES(?,?)').run(run.ticket, binding);
      if (!run.discussion) {
        live.request = request;
        live.pending = true;
      }
      run.discussion = true;
      // Reviewing older access must not also retry interrupted work.
      if (live.needsGrant !== 'legacy') delete run.blocked;
      delete live.needsGrant;
      say(text[access.binding ? 'claude.granted' : 'agents.granted']);
      return;
    }
    if (!run.discussion || live.needsGrant) throw new Problem('labStage');
    if (data.action === 'message' && chat && !run.blocked) {
      checkFields(data, 'text');
      const input = content(data.text);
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

  // Persist the attempt before calling the provider so an uncertain result cannot replay on restart.
  function reserve(step: Step, worktree: string) {
    const { run, workflow } = step;
    const live = run.live!;
    const stage = workflow.stages.find(s => s.id === run.stage);
    const agent = workflow.profiles.find(p => p.id === stage?.agent_id);
    const role = stageRoles[run.stage];
    if (!stage || !agent?.model || !role || !live.pending || activeAttempt(run) || !run.discussion || live.needsGrant) {
      throw new Problem('labStage');
    }
    const limits = workflow.retry_policy!;
    if (run.history.length >= limits.max_total_transitions ||
        run.history.filter(e => e.stage === run.stage).length >= limits.max_attempts_per_stage) throw new Problem('labLimit');
    const { program, binding } = programFor(step, worktree);
    if (db.prepare('SELECT binding FROM print_grants WHERE ticket=?').get(run.ticket)?.binding !== binding) throw new Problem('reviewChanged');
    const profile = roles[role];
    const independent = role === 'reviewer';
    const guided = guidedReview(run);
    const prompt = instructions(role, guided, step.notes?.[agent.id]);
    const { model, effort } = agent;
    const reviewer = independent && agent.runner === 'claude' ? claudeProgram(project, owner.root, model) : undefined;
    if (reviewer && db.prepare('SELECT binding FROM print_review_grants WHERE ticket=?').get(run.ticket)?.binding !==
        digest(JSON.stringify(reviewer))) throw new Problem('reviewChanged');
    const contract = role !== 'developer' || !guided ? profile : run.stage === 'human_validation'
      ? { actions: ['guide'], fields: ['steps'] }
      : { actions: profile.actions, fields: ['source', 'example', 'expected'] };
    const scope = digest(JSON.stringify([binding, role, profile, prompt]));
    const visit = run.history.length;
    const previous = independent ? undefined : [...live.attempts].reverse().find(a => a.role === role &&
      (stage.session_policy === 'resume_if_compatible' || a.visit === visit ||
        (a.visit === undefined && a.stage === run.stage && !run.history.some(h => h.stage === run.stage))));
    const saved = previous && db.prepare('SELECT handle,confirmed FROM print_sessions WHERE context=? AND binding=?')
      .get(previous.context, scope);
    let resume = saved && previous?.status === 'completed' && saved.confirmed === previous.id ? String(saved.handle) : undefined;
    if (run.stage === 'human_validation') {
      // A stopped or rejected guide can be retried explicitly. Use only the private handle
      // already bound to this implementation and a confirmed attempt from this conversation.
      const context = run.showcase?.context;
      const dev = [...live.attempts].reverse().find(a => a.stage === 'dev');
      const confirmed = live.attempts.find(a => a.id === saved?.confirmed);
      if (!context || !saved || previous?.context !== context || dev?.context !== context ||
          !dev.verified || dev.status !== 'completed' || confirmed?.context !== context ||
          confirmed.role !== role || !confirmed.verified || live.attempts.indexOf(confirmed) < live.attempts.indexOf(dev)) {
        throw new Problem('printContext');
      }
      resume = String(saved.handle);
    }
    const input = JSON.stringify({ ...inputs(step, !!resume), stage_prompt: stage.prompt });
    if (sensitive(input) || Buffer.byteLength(input) > 90000) throw new Problem('privateInput');
    const attempt: Attempt = {
      id: 'run-' + randomUUID(), role, stage: run.stage, model, effort, visit, profile: agent.id, runner: agent.runner!, status: 'running',
      context: resume ? previous!.context : 'ctx-' + randomUUID(), resumed: !!resume, started: new Date().toISOString()
    };
    live.attempts.push(attempt);
    return async () => {
      let handle = '';
      phase(run.ticket, 'connecting');
      try {
        const progress = (event: Progress) => {
          if (event === 'model_verified') attempt.verified = true;
          phase(run.ticket, event);
        };
        const call = reviewer ? startClaudeReview(reviewer, { input, instructions: prompt, effort }, progress) : startCodex({
          program, model, effort, input, instructions: prompt, contract,
          session: independent ? undefined : { resume, verify(value) {
            const existing = db.prepare('SELECT context FROM print_sessions WHERE handle=?').get(value);
            if (existing && existing.context !== attempt.context) throw new Problem('sessionConflict');
            handle = value;
          } }
        }, progress);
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
  return { manual, reserve, reviewAccess, phase, activity, close() { for (const call of calls.values()) call.cancel(); } };
}
