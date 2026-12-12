import { randomUUID } from 'node:crypto';
import { lstatSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual } from 'node:util';
import { digest } from './board.js';
import { sensitive, startCodex, type Progress, type Outcome } from './codex.js';
import { codexProgram } from './codex-process.js';
import { Problem } from './errors.js';
import { fingerprint } from './fingerprint.js';
import { readTicket, type Project } from './tickets.js';
import { loadWorkflow, pinnedWorkflow, readKnowledge } from './workflow.js';
import { withWorkspace } from './worktrees.js';

type Worker = { id: string; max_concurrent_runs: number };
type Step = Progress | 'accepted' | Outcome['status'];
type TurnEvent = { type: Step; sequence: number; ticket: string; run_id: string; at: string };
export type Turn = {
  ticket: string; run_id: string; revision: string; model: string; version: string; provider: string;
  input_digest: string; runner: string; profile: string; network: boolean;
  status: 'running' | 'cancelling' | 'uncertain' | Outcome['status']; events: TurnEvent[];
  finished_at?: string; reason?: string; exit_code?: number | null; output?: Outcome['output'];
};

function inspect(project: Project, home: string, worker: Worker, offline: boolean, id: string, input: string) {
  const task = readTicket(project, id);
  if (task.selected_worker !== worker.id) throw new Problem('workerSelection');
  if (task.stage !== 'spec' || task.status !== 'awaiting_review' || !task.visit_id || !task.context_id
      || task.pending_question || task.workflow !== 'standard-sdd') throw new Problem('turnStage');
  if (typeof input !== 'string' || !input.trim() || input.length > 4000) throw new Problem('invalidMessage');
  return withWorkspace(project, id, home, 'inspect', (workspace, record, _, worktree) => {
    const { ticket } = record;
    if (!worktree || !isDeepStrictEqual(ticket, task)) throw new Problem('reviewChanged');
    const flow = pinnedWorkflow(project, ticket);
    if (!isDeepStrictEqual(flow, loadWorkflow(project))) throw new Problem('workflowSnapshot');
    const stage = flow.stages.find(s => s.id === 'spec');
    if (stage?.mode !== 'assisted' || stage.role !== 'analysis' || stage.requires.length) throw new Problem('turnStage');
    const agent = flow.profiles.find(p => p.id === stage.agent_id);
    if (!agent?.configured || agent.runner !== 'codex' || !agent.model) throw new Problem('providerDisabled');
    const { runner, provider, model } = agent;
    if (provider !== 'openai') throw new Problem('modelUnavailable');
    const files = ['agents/ticket.agent.md', agent.instructions];
    if (lstatSync(join(project.knowledge, 'AGENTS.md'), { throwIfNoEntry: false })) files.unshift('AGENTS.md');
    const sources = files.map(file => readKnowledge(project.knowledge, file));
    if (digest(sources.at(-1)!) !== agent.instruction_digest) throw new Problem('workflowSnapshot');
    const instructions = [...sources,
      'Answer the supplied text only. Use no tools and make no changes. Return one message with empty suggestions.'
    ].join('\n\n');
    if (sensitive(input) || sensitive(instructions) || instructions.length > 65536) throw new Problem('privateInput');
    const program = codexProgram(project, home, model, offline);
    const plan = {
      ticket: id, worker: worker.id, worktree, stage: stage.id, profile: agent.id, provider, model, runner,
      version: program.version, network: program.network, login: program.login, access: 'read_only_text', files,
      workflow_revision: flow.revision, workflow_digest: flow.digest, ticket_digest: digest(record.raw),
      workspace: fingerprint(workspace), instruction_digest: digest(instructions), input_digest: digest(input)
    };
    return { plan, request: { program, input, model, instructions } };
  });
}

// Share the worker's durable run reservations with local actions. Never store raw input in that journal.
export function localTurns(db: DatabaseSync, home: string, worker: Worker, offline: boolean,
  publish: (turn: Turn) => void) {
  const settings = () => digest(readKnowledge(home, 'worker.yaml'));
  const initial = settings();
  const active = new Map<string, { cancel: () => void; done: Promise<void> }>();
  const scope = (project: Project, ticket: string) =>
    digest(JSON.stringify(['turn', project.repo, project.knowledge, worker.id, ticket]));

  function list(project: Project, id: string): Turn[] {
    readTicket(project, id);
    return db.prepare('SELECT request, result FROM action_runs WHERE scope = ? ORDER BY rowid DESC')
      .all(scope(project, id)).map(row => {
        const run: Turn = JSON.parse(String(row.result ?? row.request));
        if (!row.result && !active.has(run.run_id)) run.status = 'uncertain';
        return run;
      });
  }
  function cancel(project: Project, id: string, run: string, revision: string) {
    const current = list(project, id).find(r => r.run_id === run);
    if (!current || current.revision !== revision) throw new Problem('unknownTurn');
    if (current.status === 'uncertain') throw new Problem('runReserved');
    active.get(run)?.cancel();
    return list(project, id).find(r => r.run_id === run)!;
  }

  function ask(project: Project, id: string, input: string, grant?: string) {
    const key = scope(project, id);
    const prior = list(project, id);
    if (grant) {
      const match = prior.find(r => r.revision === grant);
      if (match) {
        if (match.input_digest !== digest(input)) throw new Problem('requestConflict');
        return match;
      }
    }
    if (settings() !== initial) throw new Problem('workerChanged');
    const outstanding = db.prepare('SELECT worktree FROM action_runs WHERE result IS NULL').all();
    if (outstanding.length >= worker.max_concurrent_runs) throw new Problem('runReserved');
    const { plan, request } = inspect(project, home, worker, offline, id, input);
    if (outstanding.some(row => row.worktree === plan.worktree)) throw new Problem('runReserved');
    const revision = digest(JSON.stringify([key, plan, request.program.identity, request.program.account, initial, prior.length]));
    if (!grant) return { ...plan, revision, reason: 'review_required' };
    if (grant !== revision) throw new Problem('reviewChanged');

    const run_id = 'run-' + randomUUID();
    const record: Turn = { ...plan, run_id, revision, status: 'running', events: [] };
    function event(type: Step) {
      record.events.push({ ticket: id, run_id, type, at: new Date().toISOString(), sequence: record.events.length + 1 });
      if (type === 'cancelling') record.status = 'cancelling';
      const data = JSON.stringify(record);
      if (type === 'accepted') {
        db.prepare('INSERT INTO action_runs VALUES (?, ?, ?, ?, NULL)').run(revision, key, plan.worktree, data);
      } else if (record.finished_at) {
        db.prepare('UPDATE action_runs SET result = ? WHERE revision = ?').run(data, revision);
      } else {
        db.prepare('UPDATE action_runs SET request = ? WHERE revision = ?').run(data, revision);
      }
      publish(record);
    }
    event('accepted');
    let adapter;
    try {
      adapter = startCodex(request, event);
    } catch (error) {
      record.status = 'failed';
      record.reason = error instanceof Problem ? error.code : 'providerFailed';
      record.finished_at = new Date().toISOString();
      event('failed');
      throw error;
    }
    const done = adapter.done.then(result => {
      Object.assign(record, result, { finished_at: new Date().toISOString() });
      event(result.status);
    }).catch(() => {
      // A failed receipt stays reserved for reconciliation. Never retry a possibly accepted request.
    }).finally(() => { active.delete(run_id); });
    active.set(run_id, { cancel: adapter.cancel, done });
    return record;
  }

  async function close() {
    for (const turn of active.values()) turn.cancel();
    await Promise.allSettled(Array.from(active.values(), turn => turn.done));
  }
  return { ask, list, cancel, close };
}
