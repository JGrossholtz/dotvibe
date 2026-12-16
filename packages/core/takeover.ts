import { configHome } from './paths.js';
import { closeSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { digest } from './board.js';
import { changes } from './checkpoint.js';
import { knowledgeDigest } from './clarification.js';
import { inspectCodex } from './codex.js';
import { openNativeCodex } from './codex-process.js';
import { nativeChannel } from './native-commands.js';
import { nativePlan } from './native-plan.js';
import { reservations } from './reservations.js';
import { desktopAvailable, desktopTerminal, terminalDevice } from './terminal.js';
import { Problem } from './errors.js';
import { fingerprint } from './fingerprint.js';
import { thread, viewerAuthor, type Message, type Thread } from './thread.js';
import type { Project } from './tickets.js';
import type { localTurns } from './turns.js';
import { pinnedWorkflow, readKnowledge } from './workflow.js';
import { withWorkspace } from './worktrees.js';

type Owner = { root: string; id: string };
type Turns = ReturnType<typeof localTurns>;
type Event = {
  run_id: string; action: 'pause' | 'resume' | 'switch' | 'open' | 'started' | 'stop' | 'closed'; at: string; actor: string;
  model?: string; grant?: string; exit_code?: number | null; reason?: string;
  ticket: string; stage: string; visit_id: string; workflow_revision: string;
  candidate: string; workspace_digest: string; knowledge_digest: string; automation_run: string | null;
};
type Claim = { run_id: string; revision: string; events: Event[]; native?: string };
const hash = (value: unknown) => digest(JSON.stringify(value));

type Connected = { ticket: string; revision: string; stop: string;
  phase: 'connecting' | 'checking' | 'interactive' | 'stopping'; abort: AbortController; timer: NodeJS.Timeout };

export function takeovers(db: DatabaseSync, owner: Owner, turns: Turns, offline: boolean, limit: number,
  publish: (id: string, message: Message, state: Omit<Thread, 'messages'>) => void, refresh: (id: string) => void) {
  const sessions = new Map<string, Connected>();
  const settings = () => digest(readKnowledge(configHome(owner.root), 'worker.yaml'));
  const original = settings();

  function inspect(project: Project, id: string, migration = false) {
    const timeline = thread(db, project, id, owner.id);
    return withWorkspace(project, id, owner.root, 'inspect', (workspace, record, _, worktree) => {
      const { ticket, body, raw } = record;
      const switched = migration && ticket.workflow === 'prototype' && ticket.prototype_origin && ticket.stage === 'trial'
        && ticket.status === 'manual';
      if ((!switched && ticket.workflow !== 'standard-sdd') || !ticket.visit_id || !ticket.context_id
          || !worktree || ticket.selected_worker !== owner.id || digest(raw) !== timeline.snapshot.revision) {
        throw new Problem('takeoverUnavailable');
      }
      const flow = pinnedWorkflow(project, ticket);
      const stage = flow.stages.find(s => s.id === ticket.stage);
      if (!stage || stage.mode === 'terminal') throw new Problem('takeoverUnavailable');
      const scope = 'takeover:' + worktree;
      const rows = db.prepare('SELECT request, result FROM action_runs WHERE scope = ? ORDER BY rowid').all(scope);
      const claims: Claim[] = rows.map(row => JSON.parse(String(row.result ?? row.request)));
      const held = !rows.at(-1)?.result ? claims.at(-1) : undefined;
      const outstanding = db.prepare('SELECT revision FROM action_runs WHERE worktree = ? AND result IS NULL AND scope <> ?')
        .all(worktree, scope);
      const active = outstanding.length === 1 ? turns.list(project, id).find(r => r.revision === outstanding[0]!.revision) : undefined;
      const verified = !outstanding.length || (active && ['running', 'cancelling'].includes(active.status));
      const sameVisit = !held || (held.events[0]?.ticket === id && held.events[0].visit_id === ticket.visit_id
        && held.events[0].stage === ticket.stage && held.events[0].workflow_revision === flow.revision);
      const live = held?.native ? sessions.get(held.run_id) : undefined;
      const phase = !verified || !sameVisit || (!active && ticket.status === 'working') ? 'uncertain'
        : active ? held ? 'stopping' : 'busy' : held?.native ? live?.phase ?? 'uncertain'
        : held?.events.at(-1)?.action === 'closed' ? 'review' : held ? 'paused' : 'automatic';
      const state = fingerprint(workspace);
      const checkpoint = {
        ticket: id, stage: stage.id, visit_id: ticket.visit_id, workflow_revision: flow.revision,
        candidate: state.candidate, workspace_digest: hash(state), knowledge_digest: knowledgeDigest(project, ticket, body),
        automation_run: active?.run_id ?? null
      };
      const edits = changes(workspace, state.candidate);
      if (hash(fingerprint(workspace)) !== checkpoint.workspace_digest) throw new Problem('takeoverChanged');
      const history = claims.flatMap(item => item.events);
      const runs = new Set(claims.map(c => c.run_id));
      const contributions = timeline.confirmed();
      const notes = contributions.filter(m => m.author === 'agent:native' && m.run_id && runs.has(m.run_id))
        .map(({ id, text, run_id }) => ({ id, text, run_id }));
      const check = contributions.filter(m => m.transition?.outcome === 'applied' && m.transition.check).at(-1)?.transition?.check;
      const view = {
        ...checkpoint, ...edits, phase, worker: owner.id, branch: workspace.branch, status: ticket.status,
        stop_revision: live?.stop ?? null,
        run_id: held?.run_id ?? null, history, base: state.base, notes, note_ids: notes.map(n => n.id),
        can_open: ['assisted', 'autonomous'].includes(stage.mode) && stage.role !== 'reviewer' && !stage.requires.length,
        queued: timeline.snapshot.queued.length > 0, pending_question: !!ticket.pending_question,
        last_check: check ? { run_id: check.run_id, candidate: check.source_commit, result: check.result } : null,
        gates: stage.gates.map(g => g.type)
      };
      const revision = hash([timeline.scope, worktree, raw, view, timeline.snapshot.messages.at(-1)?.id]);
      function releaseForTrial() {
        if (!held || held.native || !['paused', 'review'].includes(phase)) throw new Problem('takeoverUnavailable');
        const event: Event = { ...checkpoint, action: 'switch', actor: viewerAuthor, run_id: held.run_id, at: new Date().toISOString() };
        const result = JSON.stringify({ ...held, events: [...held.events, event] });
        if (!db.prepare('UPDATE action_runs SET result = ? WHERE revision = ? AND result IS NULL')
          .run(result, held.revision).changes) throw new Problem('takeoverChanged');
      }
      return { view: { ...view, revision }, active, scope, worktree, held, checkpoint, record, timeline, releaseForTrial };
    });
  }

  type Current = ReturnType<typeof inspect>;
  function plan(project: Project, state: Current) {
    if (!state.held || settings() !== original) throw new Problem('takeoverChanged');
    return nativePlan(db, project, owner.root, offline, state.record, state.timeline.confirmed(),
      state.checkpoint.workspace_digest, state.held.run_id, state.checkpoint.candidate);
  }

  function preview(project: Project, id: string) {
    const current = inspect(project, id);
    if (current.view.phase !== 'paused') throw new Problem('takeoverUnavailable');
    return { ...plan(project, current).preview, desktop: desktopAvailable(), revision: current.view.revision };
  }

  function update(claim: Claim) {
    if (!db.prepare('UPDATE action_runs SET request = ? WHERE revision = ? AND result IS NULL')
      .run(JSON.stringify(claim), claim.revision).changes) throw new Problem('takeoverChanged');
  }

  function closed(project: Project, id: string, claim: Claim, code: number | null, reason?: string) {
    const live = sessions.get(claim.run_id);
    if (!live) return;
    clearTimeout(live.timer);
    sessions.delete(claim.run_id);
    const row = db.prepare('SELECT request FROM action_runs WHERE revision = ? AND result IS NULL').get(claim.revision);
    if (!row) return;
    const saved: Claim = JSON.parse(String(row.request));
    let checkpoint;
    try { checkpoint = inspect(project, id).checkpoint; }
    catch { reason ??= 'takeoverChanged'; }
    saved.events.push({ ...saved.events[0]!, ...checkpoint, automation_run: null, action: 'closed',
      actor: owner.id, at: new Date().toISOString(), exit_code: code, reason });
    delete saved.native;
    update(saved);
    refresh(id);
  }

  function waitForTerminal(project: Project, id: string, claim: Claim) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 120000);
    const live: Connected = { ticket: id, revision: claim.revision, phase: 'connecting', abort, timer,
      stop: hash([project.repo, project.knowledge, id, claim.run_id, 'stop']) };
    sessions.set(claim.run_id, live);
    abort.signal.addEventListener('abort', () => {
      if (live.phase === 'connecting') {
        try { closed(project, id, claim, null, 'terminalStopped'); }
        catch { /* An uncertain claim stays reserved. */ }
      } else live.phase = 'stopping';
    });
    return live;
  }

  function record(key: string, fingerprint: string, event: Event, persist: () => void) {
    db.exec('BEGIN IMMEDIATE');
    try {
      persist();
      db.prepare('INSERT INTO commands VALUES (?, ?, ?)').run(key, fingerprint, JSON.stringify(event));
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function command(project: Project, id: string, key: string, expected: string, input: Record<string, unknown>) {
    const { action, grant, terminal } = input;
    if (action === 'open') {
      if (Object.keys(input).length !== 3 || typeof grant !== 'string' || (terminal !== 'current' && terminal !== 'desktop')) throw new Problem('invalidRequest');
    } else if (Object.keys(input).length !== 1 || (action !== 'pause' && action !== 'resume' && action !== 'stop')) {
      throw new Problem('invalidRequest');
    }
    const fingerprint = hash([project.repo, project.knowledge, id, 'takeover', action, grant, terminal, expected]);
    const prior = db.prepare('SELECT fingerprint, result FROM commands WHERE id = ?').get(key);
    if (prior) {
      if (prior.fingerprint !== fingerprint) throw new Problem('requestConflict');
      return JSON.parse(String(prior.result)) as Event;
    }
    // A changed or unreadable checkout must not prevent stopping this exact supervised process.
    if (action === 'stop') {
      const session = [...sessions.values()].find(item => item.ticket === id && item.stop === expected);
      if (!session || session.phase === 'stopping') throw new Problem('takeoverChanged');
      const row = db.prepare('SELECT request FROM action_runs WHERE revision = ? AND result IS NULL').get(session.revision);
      if (!row) throw new Problem('takeoverUnavailable');
      const claim: Claim = JSON.parse(String(row.request));
      const event: Event = { ...claim.events.at(-1)!, action, at: new Date().toISOString(), actor: viewerAuthor };
      claim.events.push(event);
      record(key, fingerprint, event, () => update(claim));
      session.abort.abort();
      return event;
    }
    const current = inspect(project, id);
    const { view, active, scope, worktree, held, checkpoint } = current;
    if (view.revision !== expected) throw new Problem('takeoverChanged');
    const allowed = {
      pause: ['automatic', 'busy'], resume: ['paused', 'review'], open: ['paused']
    };
    if (!allowed[action].includes(view.phase)) throw new Problem('takeoverUnavailable');
    const claim: Claim = held ?? { run_id: 'run-' + randomUUID(), revision: expected, events: [] };
    const event: Event = { ...checkpoint, action, actor: viewerAuthor, run_id: claim.run_id, at: new Date().toISOString() };
    if (action === 'open') {
      if (terminal === 'desktop' && !desktopAvailable()) throw new Problem('terminalRequired');
      if (reservations(db).slots >= limit) throw new Problem('runReserved');
      const { preview } = plan(project, current);
      if (grant !== preview.grant) throw new Problem('takeoverChanged');
      event.model = preview.model;
      event.grant = claim.native = preview.grant;
    }
    claim.events.push(event);

    // Fence this workspace before asking the supervisor to stop. Its independent run stays reserved until close.
    record(key, fingerprint, event, () => {
      if (!held) db.prepare('INSERT INTO action_runs VALUES (?, ?, ?, ?, NULL)').run(expected, scope, worktree, JSON.stringify(claim));
      else if (action === 'resume') db.prepare('UPDATE action_runs SET result = ? WHERE revision = ?').run(JSON.stringify(claim), claim.revision);
      else update(claim);
    });
    if (action === 'open') {
      const session = waitForTerminal(project, id, claim);
      if (terminal === 'desktop') desktopTerminal(project, owner.root, id, claim.run_id, () => {
        if (sessions.get(claim.run_id) === session && session.phase === 'connecting') session.abort.abort();
      });
    }
    if (active) turns.cancel(project, id, active.run_id, active.revision);
    return event;
  }

  async function attach(project: Project, id: string, expected: string, input: Record<string, unknown>, connection: AbortSignal) {
    const { run, pid } = input;
    if (typeof run !== 'string' || Object.keys(input).length !== 2) throw new Problem('invalidRequest');
    const current = inspect(project, id);
    const live = sessions.get(run);
    const held = current.held;
    if (!live || !held?.native || held.run_id !== run || current.view.revision !== expected
        || current.view.phase !== 'connecting') throw new Problem('takeoverUnavailable');
    const fd = terminalDevice(pid, id, run);
    const disconnect = () => live.abort.abort();
    connection.addEventListener('abort', disconnect);
    clearTimeout(live.timer);
    live.phase = 'checking';
    let channel, code: number | null = null, reason: string | undefined;
    try {
      const verify = () => {
        if (connection.aborted || live.abort.signal.aborted) throw new Problem('terminalStopped');
        const state = inspect(project, id);
        if (state.held?.run_id !== run || state.view.phase !== 'checking') throw new Problem('takeoverChanged');
        const next = plan(project, state);
        if (next.preview.grant !== held.native) throw new Problem('takeoverChanged');
        return next;
      };
      const { program, preview, sourceAccess } = verify();
      const catalog = await inspectCodex(program);
      if (!catalog.allowed.includes(preview.model)) throw new Problem('modelUnavailable');
      channel = await nativeChannel(id, command => {
        const state = inspect(project, id);
        const { timeline } = state;
        if (live.phase !== 'interactive' || state.held?.run_id !== run || state.view.phase !== 'interactive'
            || state.checkpoint.knowledge_digest !== current.checkpoint.knowledge_digest) throw new Problem('takeoverChanged');
        if (command.action === 'source') return sourceAccess.call(command.tool, command.args);
        if (command.action === 'show') return preview.ticket;
        if (command.action === 'thread') return [...preview.messages,
          ...timeline.confirmed().filter(m => m.run_id === run && m.author === 'agent:native').map(m => ({ id: m.id, text: m.text }))];
        if (command.action !== 'comment') throw new Problem('invalidRequest');
        const note = timeline.append('agent:native', { text: command.text }, 'terminal:' + run + ':' + command.key,
          timeline.snapshot.revision, undefined, undefined, run);
        if (note.sequence > timeline.snapshot.messages.length) publish(id, note, timeline.state());
        return { id: note.id, run_id: run };
      });
      verify();
      held.events.push({ ...current.checkpoint, action: 'started', actor: owner.id, at: new Date().toISOString(), run_id: run });
      update(held);
      const child = openNativeCodex(program, preview.model, preview.instructions, fd, channel);
      live.phase = 'interactive';
      refresh(id);
      code = await new Promise<number | null>(resolve => {
        let timer: NodeJS.Timeout | undefined;
        const stop = () => {
          child.kill('SIGTERM');
          timer = setTimeout(() => child.kill('SIGKILL'), 2500);
        };
        live.abort.signal.addEventListener('abort', stop);
        child.once('error', () => { reason = 'terminalStopped'; });
        child.once('close', status => {
          clearTimeout(timer);
          live.abort.signal.removeEventListener('abort', stop);
          resolve(status);
        });
      });
      if (code !== 0 && !live.abort.signal.aborted) throw new Problem('terminalStopped');
      return { run_id: run, exit_code: code };
    } catch (error) {
      reason = error instanceof Problem ? error.code : 'terminalStopped';
      throw error;
    } finally {
      connection.removeEventListener('abort', disconnect);
      closeSync(fd);
      await channel?.close();
      closed(project, id, held, code, reason);
    }
  }

  function stop() {
    for (const live of sessions.values()) live.abort.abort();
  }
  return { inspect, view: (project: Project, id: string) => inspect(project, id).view, command, preview, attach, stop };
}
