import { readMounts, sandboxSettings, workspaceTools } from '../sandbox.js';
import { registeredCheckout } from '../worktrees.js';
import { sharedGuides } from '../commit-guide.js';
import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { authorRoles } from '../agent-options.js';
import { digest } from '../board.js';
import { claudeProgram, startClaudeReview } from '../claude.js';
import { languages, languagePolicy } from '../languages.js';
import { codexProgram } from '../codex-process.js';
import { sensitive, startCodex, type Outcome, type Progress } from '../codex.js';
import { architecturePlan, triage, type EpicChild } from '../epic-plans.js';
import { Problem } from '../errors.js';
import { git } from '../git.js';
import { presentation } from '../locale.js';
import type { Project } from '../tickets.js';
import { viewerAuthor } from '../thread.js';
import { layoutFile, testFile } from './checks.js';
import { requestRevision } from './delivery.js';
import { modelFile } from './documents.js';
import { branchNaming } from '../spec-branch.js';
import { approve, criteria, exit, checkFields, content, guidedReview, type Run, type Stage, type Step } from './flow.js';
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
  attempts: Attempt[]; epic?: { summary: string; children: EpicChild[] };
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
    stage, request, criteria: criteria(repo, run), source: fileAt(repo, head, layoutFile),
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

  db.exec('CREATE TABLE IF NOT EXISTS print_project_access (scope TEXT PRIMARY KEY, author TEXT NOT NULL, reviewer TEXT)');
  db.exec('CREATE TABLE IF NOT EXISTS print_access_epoch (id INTEGER PRIMARY KEY CHECK(id=1), value INTEGER NOT NULL)');
  db.exec('INSERT OR IGNORE INTO print_access_epoch VALUES(1,0)');
  const scopeFor = (workflow: Step['workflow']) => digest(JSON.stringify([owner.id, project, workflow.digest]));
  const grantFor = (workflow: Step['workflow']) => db.prepare('SELECT author,reviewer FROM print_project_access WHERE scope=?').get(scopeFor(workflow));

  function authorProgram(workflow: Step['workflow']) {
    const program = codexProgram(project, owner.root, undefined, false);
    if (!workflow.profiles.every(p => !p.used_by.length ||
        (p.runner === 'codex' && p.model && program.models.includes(p.model)) ||
        (p.runner === 'claude' && p.read_only && p.allowed_roles.join() === 'reviewer' && p.used_by.join() === 'review'))) {
      throw new Problem('modelUnavailable');
    }
    return program;
  }

  function programFor(step: Step, worktree: string) {
    const program = authorProgram(step.workflow);
    if (grantFor(step.workflow)?.author !== digest(JSON.stringify(program))) throw new Problem('projectAccess');
    const binding = digest(JSON.stringify([program, sandboxSettings(db,project,owner.root).current(), owner.id, project, step.run.ticket, step.run.base, worktree, step.workflow.digest]));
    return { program, binding };
  }

  function inspectAccess(workflow: Step['workflow']) {
    const grant = grantFor(workflow);
    const agent = workflow.profiles.find(p => p.used_by.includes('review') && p.runner === 'claude');
    let author: string | undefined, reviewer: string | undefined, issue: Problem | undefined, authorIssue: Problem | undefined;
    try { author = digest(JSON.stringify(authorProgram(workflow))); }
    catch (e) { authorIssue = e instanceof Problem ? e : new Problem('providerDisabled'); }
    if (agent?.model) {
      try { reviewer = digest(JSON.stringify(claudeProgram(project, owner.root, agent.model))); }
      catch (e) { issue = e instanceof Problem ? e : new Problem('claudeDisabled'); }
    }
    const epoch = db.prepare('SELECT value FROM print_access_epoch WHERE id=1').get()!.value;
    const revision = digest(JSON.stringify([epoch, scopeFor(workflow), author, reviewer, authorIssue?.code, issue?.code]));
    return { revision, author, reviewer, issue, authorIssue, approved: !!author && author === grant?.author,
      reviewApproved: !!reviewer && reviewer === grant?.reviewer };
  }

  function projectAccess(workflow: Step['workflow'], command?: { id: string; revision: string; body: Record<string, unknown> }) {
    function view() {
      const current = inspectAccess(workflow);
      return { revision: current.revision, approved: current.approved, reviewApproved: current.reviewApproved,
        issue: current.issue?.message, authorIssue: current.authorIssue?.message,
        hasGrants: !!db.prepare('SELECT 1 FROM print_project_access LIMIT 1').get(),
        profiles: workflow.profiles.filter(p => p.used_by.length) };
    }
    if (!command) return view();
    const { id, revision, body } = command;
    const signature = digest(JSON.stringify(['project-access', scopeFor(workflow), revision, body]));
    const prior = db.prepare('SELECT fingerprint,result FROM commands WHERE id=?').get(id);
    if (prior) {
      if (prior.fingerprint !== signature) throw new Problem('requestConflict');
      return JSON.parse(String(prior.result)) as ReturnType<typeof view>;
    }
    if (Object.keys(body).length !== 1 || !['authorize', 'revoke'].includes(String(body.action))) throw new Problem('invalidRequest');
    const current = inspectAccess(workflow);
    if (revision !== current.revision) throw new Problem('concurrentEdit');
    db.exec('BEGIN IMMEDIATE');
    try {
      if (body.action === 'revoke') db.exec('DELETE FROM print_project_access');
      else {
        if (!current.author) throw current.authorIssue;
        db.prepare('INSERT OR REPLACE INTO print_project_access VALUES(?,?,?)').run(scopeFor(workflow), current.author, current.reviewer ?? null);
      }
      db.exec('UPDATE print_access_epoch SET value=value+1 WHERE id=1');
      const result = view();
      db.prepare('INSERT INTO commands VALUES(?,?,?)').run(id, signature, JSON.stringify(result));
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function reviewAccess(workflow: Step['workflow'], run: Run | undefined, revision: string) {
    if (!run || (run.discussion && !run.live?.needsGrant)) return { revision };
    const current = inspectAccess(workflow);
    const claudeReview = run.stage === 'review' && workflow.profiles.some(p => p.runner === 'claude' && p.used_by.includes('review'));
    return { approved: current.approved && (!claudeReview || current.reviewApproved), issue: current.issue,
      binding: current.reviewApproved ? current.reviewer : undefined,
      revision: digest(JSON.stringify([revision, current.revision])) };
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
      if (!access.approved) throw new Problem('projectAccess');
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
      say(text['projectAccess.started']);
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
      delete live.epic;
      say(input);
      return;
    }
    if (data.action === 'reviewEpic' && run.stage === 'spec' && live.epic && !live.pending && !active && !run.blocked) {
      checkFields(data, 'children', 'color');
      run.epic_architecture = architecturePlan(project, run.ticket, revision, data.children, data.color);
      exit(step, 'approved', viewerAuthor, { reviewed: revision });
      if (run.stage as Stage !== 'design') throw new Problem('labStage');
      say(text['epic.sent']);
      run.question = null;
      delete live.epic;
      live.request = request;
      live.pending = true;
      return;
    }
    if (!live.pending && !active && !run.blocked && !run.epic_architecture && live.proposal &&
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
  function reserve(step: Step, worktree: string, branchPending: boolean) {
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
    const sharedAuthor = agent.allowed_roles.length > 1 && agent.allowed_roles.every(r => authorRoles.includes(r));
    // A native conversation retains its original instructions. Send the stage contract on every turn.
    const planning = run.epic_architecture;
    const prompt = instructions(sharedAuthor ? 'developer' : role, guided,
      step.notes?.[agent.id] ?? (planning ? 'Review the approved functional tickets as the project architect.' : undefined));
    const { model } = agent;
    const effort = stage.effort ?? agent.effort;
    const reviewer = independent && agent.runner === 'claude' ? claudeProgram(project, owner.root, model) : undefined;
    if (reviewer && grantFor(workflow)?.reviewer !== digest(JSON.stringify(reviewer))) throw new Problem('projectAccess');
    if (reviewer && db.prepare('SELECT binding FROM print_review_grants WHERE ticket=?').get(run.ticket)?.binding !==
        digest(JSON.stringify(reviewer))) throw new Problem('reviewChanged');
    const needsName = role === 'analyst' && run.stage === 'spec' && branchPending;
    const contract = planning ? { actions: ['question', 'plan'], fields: ['technical', 'dependencies'] } : needsName ? { ...profile, fields: [...profile.fields, 'branch_name'] } : role !== 'developer' || !guided ? profile : run.stage === 'human_validation'
      ? { actions: ['guide'], fields: ['steps'] }
      : { actions: profile.actions, fields: ['source', 'example', 'expected'] };
    const group = stage.session_group ?? 'default';
    const sessionContract = role === 'analyst' ? { ...profile, actions: ['question', 'propose'] } : profile;
    const scope = digest(JSON.stringify(sharedAuthor ? [binding, agent.id, group, prompt] : [binding, role, sessionContract, prompt]));
    const visit = run.history.length;
    const previous = independent ? undefined : [...live.attempts].reverse().find(a => (a.role === role || (sharedAuthor && a.profile === agent.id)) &&
      (!a.profile || a.profile === agent.id) && (workflow.stages.find(s => s.id === a.stage)?.session_group ?? 'default') === group &&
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
    const language = languagePolicy(languages(db, project));
    const input = JSON.stringify({ ...(language && { language_policy: language }), ...inputs(step, !!resume && (previous?.stage === run.stage || run.stage === 'human_validation')),
      ...(needsName && { branch_naming: branchNaming }), ...(planning ? {
        epic_plan: planning.children, stage_prompt: [
          'Review the entire approved epic_plan against the current architecture. Keep the functional tickets intact.',
          'Explain shared work, trade-offs, affected tickets and order to the owner in message. Invite changes and revise after feedback.',
          'Use action plan. Put only independently verifiable technical prerequisites in technical as a JSON array encoded as a string.',
          'Each needs a unique short alphanumeric key, type technical, title, goal, acceptance and depends_on (array of keys).',
          'In dependencies give a JSON object encoded as a string mapping functional keys to arrays of additional prerequisite keys.',
          'Use only plan keys. Avoid cycles. Keep implementation details local to a feature unless separate work adds value.',
          'Use [] and {} when no additional work is needed. Limit the combined plan to 12 tickets. Ask a question if blocked.'
        ].join(' ')
      } : { stage_prompt: stage.prompt }), ...(role === 'analyst' && { scope_triage: triage +
        ' Apply this scope check first. Follow the stage prompt for a limited proposal. For a broad proposal use action decompose, put the JSON array of children in paper, and leave area empty. Put the analysis, trade-off and recommendation in message for the owner to discuss before review. Keep it under 1,500 characters.' }) });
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
        const sandbox = sandboxSettings(db,project,owner.root).current();
        const path = sandbox && registeredCheckout(owner.root,run.ticket);
        const mounts = path ? readMounts(project.repo,path) : undefined;
        const call = reviewer ? startClaudeReview(reviewer, { mounts, input, instructions: prompt + "\n\n" + sharedGuides, effort }, progress) : startCodex({
          mounts, project: sandbox && path ? workspaceTools(sandbox,path,project.repo) : undefined,
          program, model, effort, input, instructions: prompt + "\n\n" + sharedGuides, contract,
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
  return { manual, reserve, projectAccess, reviewAccess, phase, activity, close() { for (const call of calls.values()) call.cancel(); } };
}
