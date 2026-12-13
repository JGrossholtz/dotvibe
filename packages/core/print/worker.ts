import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { stringify } from 'yaml';
import text from '../../../locales/en-US.json' with { type: 'json' };
import { digest } from '../board.js';
import { Problem } from '../errors.js';
import { localBranch } from '../git.js';
import { thread, viewerAuthor } from '../thread.js';
import { exists, loadTicket, type Project, writeAtomic } from '../tickets.js';
import { pinnedWorkflow } from '../workflow.js';
import { withWorkspace, type Workspace } from '../worktrees.js';
import { markdownDiff, type specHistory } from '../spec-history.js';
import { layoutFile, layoutSource } from './checks.js';
import { confirmDelivery, type Effect, finishDelivery, preview, requestSimplification } from './delivery.js';
import { automatic, executeStep } from './development.js';
import { dimensions, readSpec, requirements, specFile, specification, specSource } from './documents.js';
import { begin, currentChanges, type Exercise, exercises, fingerprint, manualStep, type Notice, type Run, status, type Step } from './flow.js';
import { checkedRoute, checkFiles } from './project.js';
import { applyCommit, clean, fileAt, inspect } from './revisions.js';

export type PrintDecision = { ticket: string; at: string; actor: string };
type Owner = { id: string; root: string };
type RecordFile = ReturnType<typeof loadTicket>;
type Intent = {
  key: string; signature: string; worktree: string; parent: string; previous: string; ticket: string;
  oldRun: string; run: Run; messages: Notice[]; effect?: Effect;
};

const exported = (run: Run) => stringify(run, { aliasDuplicateObjects: false, lineWidth: 0 });

export function printWorker(db: DatabaseSync, project: Project, owner: Owner, notify: () => void) {
  db.exec('CREATE TABLE IF NOT EXISTS print_runs (id TEXT PRIMARY KEY, worktree TEXT, revision TEXT, state TEXT, intent TEXT)');
  const queue = new Set<string>();
  db.exec('CREATE TABLE IF NOT EXISTS print_faults (id TEXT PRIMARY KEY, reason TEXT NOT NULL)');
  const faults = new Map(db.prepare('SELECT * FROM print_faults').all().map(row => [String(row.id), String(row.reason)]));
  let running: Promise<void> | undefined;
  let closing = false;
  const row = db.prepare('SELECT * FROM print_runs WHERE id = ?');
  const pending = db.prepare('SELECT id FROM print_runs WHERE intent IS NOT NULL');
  const file = (id: string) => join(project.knowledge, 'tickets', id, 'run.yaml');
  const read = (id: string) => exists(file(id), 'file') ? readFileSync(file(id), 'utf8') : '';

  function check(record: RecordFile) {
    const { ticket } = record;
    const { workflow, pin } = checkedRoute(project);
    if (ticket.workflow_snapshot !== pin || ticket.kind !== 'task' || ticket.type !== 'feature'
        || ticket.source.remote !== null || ticket.source.target_branch !== 'main'
        || pinnedWorkflow(project, ticket).digest !== workflow.digest) throw new Problem('labMismatch');
    return workflow;
  }

  function state(record: RecordFile) {
    const { ticket, raw } = record;
    const stored = row.get(ticket.id);
    if (stored?.intent) throw new Problem('labPending');
    const run: Run | undefined = stored?.state ? JSON.parse(String(stored.state)) : undefined;
    if (run ? (stored?.revision !== digest(raw) || read(ticket.id) !== exported(run) ||
          run.stage !== ticket.stage || ticket.selected_worker !== owner.id)
        : (read(ticket.id) || !['backlog', 'spec'].includes(ticket.stage))) throw new Problem('labChanged');
    return run;
  }

  function view(id: string) {
    const record = loadTicket(project, id);
    const workflow = check(record);
    const stored = row.get(id);
    const effect = stored?.intent ? (JSON.parse(String(stored.intent)) as Intent).effect : undefined;
    const run: Run | undefined = effect ? JSON.parse(String(stored?.state)) : state(record);
    const { snapshot } = thread(db, project, id, owner.id);
    return {
      stage: run?.stage ?? record.ticket.stage, revision: effect ? digest(String(stored!.intent)) : fingerprint(record.raw, run),
      run, fault: faults.get(id), pending: effect, delivery: run && preview(project.repo, owner.root, run, effect),
      workspace: run && join(owner.root, 'workspaces', id),
      exercises, dimensions, baseline: run?.original ?? readSpec(fileAt(project.repo, localBranch(project.repo, 'main'), specFile)).settings,
      changes: run ? currentChanges(project.repo, run).map(change => ({ ...change,
        patch: markdownDiff(change.before, change.after).replace(/^[\s\S]*?(?=^@@ )/m, '')
      })) : [],
      messages: snapshot.messages, stages: workflow.stages, profiles: workflow.profiles
    };
  }

  // The intent survives a stopped daemon between applying the Git effect and replacing the ticket.
  function finish(intent: Intent, workspace: Workspace, record: RecordFile, worktree: string, permitWrite: boolean) {
    const { key, signature, run } = intent;
    const id = run.ticket;
    check(record);
    const mirror = read(id);
    const bytes = exported(run);
    if (worktree !== intent.worktree || (digest(record.raw) !== intent.previous && record.raw !== intent.ticket)
        || (digest(mirror) !== intent.oldRun && mirror !== bytes)) throw new Problem('labChanged');
    applyCommit(workspace, intent.parent, run.head);
    if (intent.effect) finishDelivery(project.repo, owner.root, run, intent.effect, permitWrite);
    const writeMessages = (after: boolean) => {
      const timeline = thread(db, project, id, owner.id);
      for (const [i, message] of intent.messages.entries()) {
        if (!!message.after !== after) continue;
        timeline.append(message.author, { text: message.text }, digest(JSON.stringify(['print-message', id, key, i])),
          timeline.snapshot.revision);
      }
    };
    writeMessages(false);
    if (mirror !== bytes) writeAtomic(file(id), bytes);
    if (record.raw !== intent.ticket) {
      if (loadTicket(project, id).raw !== record.raw) throw new Problem('labChanged');
      writeAtomic(join(project.knowledge, 'tickets', id, 'ticket.md'), intent.ticket);
    }
    writeMessages(true);
    const result = { ticket: id, stage: run.stage, head: run.head, sequence: run.sequence };
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE print_runs SET worktree=?,revision=?,state=?,intent=NULL WHERE id=?')
        .run(worktree, digest(intent.ticket), JSON.stringify(run), id);
      db.prepare('INSERT INTO commands(id,fingerprint,result) VALUES (?,?,?)').run(key, signature, JSON.stringify(result));
      db.prepare('DELETE FROM print_faults WHERE id = ?').run(id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    faults.delete(id);
    notify();
    if (automatic(run)) schedule(id);
    return result;
  }

  function recover(id: string, permitWrite = false) {
    const active = row.get(id)?.intent;
    if (!active) return;
    const intent = JSON.parse(String(active)) as Intent;
    return withWorkspace(project, id, owner.root, 'inspect', (workspace, record, _, worktree) =>
      finish(intent, workspace, record, worktree, permitWrite));
  }

  function save(key: string, signature: string, step: Step, record: RecordFile, worktree: string, parent: string) {
    const { run, messages } = step;
    const moved = run.stage !== record.ticket.stage;
    run.sequence++;
    const ticket = record.render({
      stage: run.stage, status: status(run), workflow_progress: run.sequence,
      specs: [specification], requirements, spec_revisions: { [specification]: run.revision + (run.spec ? 1 : 0) },
      ...(moved && { visit_id: 'visit-' + randomUUID(), context_id: null })
    });
    const previousStage = record.ticket.stage;
    const effect = moved && ((previousStage === 'merge' && run.stage === 'deploy') ||
      (previousStage === 'deploy' && run.stage === 'done')) ? previousStage : undefined;
    const intent: Intent = { key, signature, worktree, parent, previous: digest(record.raw), ticket,
      oldRun: digest(read(run.ticket)), run, messages, effect };
    db.prepare('INSERT INTO print_runs(id,intent) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET intent=excluded.intent')
      .run(run.ticket, JSON.stringify(intent));
    try { return finish(intent, step.workspace, record, worktree, true); }
    catch (error) {
      if (effect) {
        faults.set(run.ticket, text['error.labPending']);
        notify();
      }
      throw error;
    }
  }

  function command(id: string, key: string, revision: string, data: Record<string, unknown>) {
    const signature = digest(JSON.stringify(['print', id, revision, data]));
    const saved = db.prepare('SELECT fingerprint,result FROM commands WHERE id=?').get(key);
    if (saved) {
      if (saved.fingerprint !== signature) throw new Problem('requestConflict');
      return JSON.parse(String(saved.result));
    }
    const active = row.get(id)?.intent;
    if (active) {
      const intent = JSON.parse(String(active)) as Intent;
      if (intent.effect && data.action === 'reconcile' && Object.keys(data).length === 1 &&
          revision === digest(String(active)) && key !== intent.key) {
        const result = recover(id, true);
        db.prepare('INSERT INTO commands(id,fingerprint,result) VALUES(?,?,?)').run(key, signature, JSON.stringify(result));
        return result;
      }
      if (intent.signature !== signature || key !== intent.key) throw new Problem('labPending');
      return recover(id);
    }
    const initial = loadTicket(project, id);
    const workflow = check(initial);
    const prior = state(initial);
    if (revision !== fingerprint(initial.raw, prior)) throw new Problem('concurrentEdit');
    if (faults.has(id) && data.action !== 'retry') throw new Problem('labPending');
    const starting = data.action === 'start';
    const exercise = data.exercise === undefined ? 'standard' : data.exercise;
    if (starting === !!prior || (starting && (Object.keys(data).some(k => !['action', 'exercise'].includes(k))
        || !exercises.includes(exercise as Exercise)))) throw new Problem('labStage');
    const run = prior ?? begin(project.repo, id, localBranch(project.repo, 'main'), workflow, exercise as Exercise);
    if (starting) {
      checkFiles(project.repo, run.base);
      const layout = fileAt(project.repo, run.base, layoutFile);
      if (layout === layoutSource(run.original, { simplified: true })) run.simplified = true;
      else if (layout !== layoutSource(run.original)) throw new Problem('labMismatch');
    }
    return withWorkspace(project, id, owner.root, starting ? 'open' : 'inspect', (workspace, _, __, worktree) => {
      const record = loadTicket(project, id);
      if (prior && (record.raw !== initial.raw || row.get(id)?.worktree !== worktree)) throw new Problem('labChanged');
      if (workspace.base !== run.base) throw new Problem('labChanged');
      const parent = run.head;
      clean(workspace, parent);
      if (localBranch(project.repo, 'main') !== (run.integration?.head ?? run.base)) throw new Problem('labChanged');
      const step: Step = { run, messages: [], workspace, home: owner.root, workflow };
      if (starting) step.messages.push({ author: viewerAuthor, text: text['lab.started'] });
      else if (data.action === 'retry' && !run.exhausted && (run.blocked || faults.has(id)) && Object.keys(data).length === 1) delete run.blocked;
      else if (data.action === 'revise' && Object.keys(data).length === 1) requestSimplification(project.repo, step, revision);
      else if ((data.action === 'merge' || data.action === 'deploy') && Object.keys(data).length === 1) {
        confirmDelivery(project.repo, step, data.action, revision);
      } else manualStep(step, data, revision, record.ticket.title + '\n' + record.body);
      return save(key, signature, step, record, worktree, parent);
    });
  }

  // Release the checkout lock during a test subprocess. Verify every input again before publishing the result.
  async function advance(id: string) {
    const start = withWorkspace(project, id, owner.root, 'inspect', (workspace, record, _, worktree) => {
      const run = state(record);
      if (!run || !automatic(run)) return;
      const workflow = check(record);
      if (row.get(id)?.worktree !== worktree || localBranch(project.repo, 'main') !== run.base) throw new Problem('labChanged');
      clean(workspace, run.head);
      const step: Step = { run, workspace, workflow, home: owner.root, messages: [] };
      return { step, prior: structuredClone(run), initial: record.raw, worktree };
    });
    if (!start) return;
    const { step, prior, initial } = start;
    try {
      await executeStep(step);
    } catch (error) {
      const failure = error instanceof Problem ? error : new Problem('labCheck');
      step.run = { ...prior, blocked: failure.message, ...(failure.code === 'labLimit' && { exhausted: true }) };
      step.messages = [{ author: 'worker:print', text: failure.message }];
    }
    withWorkspace(project, id, owner.root, 'inspect', (workspace, record, _, worktree) => {
      check(record);
      const current = state(record);
      if (!current || current.sequence !== prior.sequence || record.raw !== initial) return;
      if (worktree !== start.worktree || localBranch(project.repo, 'main') !== prior.base) throw new Problem('labChanged');
      clean(workspace, prior.head);
      const key = digest(JSON.stringify(['print-step', id, prior.sequence, prior.stage, prior.head]));
      save(key, key, step, record, worktree, prior.head);
    });
  }

  function schedule(id: string) {
    if (closing) return;
    queue.add(id);
    if (running) return;
    running = new Promise<void>(resolve => setImmediate(resolve)).then(async () => {
      for (const ticket of queue) {
        if (closing) return;
        queue.delete(ticket);
        try { await advance(ticket); }
        catch (error) {
          const message = error instanceof Problem ? error.message : text['error.labCheck'];
          faults.set(ticket, message);
          db.prepare('INSERT OR REPLACE INTO print_faults VALUES (?,?)').run(ticket, message);
          notify();
        }
        await new Promise<void>(resolve => setImmediate(resolve));
      }
    }).finally(() => { running = undefined; });
  }

  function resume() {
    for (const row of pending.all()) {
      try { recover(String(row.id)); }
      catch { faults.set(String(row.id), text['error.labPending']); }
    }
    for (const entry of db.prepare('SELECT id,state FROM print_runs WHERE intent IS NULL AND state IS NOT NULL').all()) {
      if (!faults.has(String(entry.id)) && automatic(JSON.parse(String(entry.state)))) schedule(String(entry.id));
    }
  }

  // Only an integrated Spec commit with matching ticket and worker records can explain a history row.
  function history(result: unknown) {
    const timeline = result as ReturnType<ReturnType<typeof specHistory>['history']>;
    const documents = new Map(timeline.entries.filter(e => e.id === specification && e.oid).map(e => [e.oid, e.sha256]));
    const decisions: Record<string, PrintDecision> = {};
    for (const { id } of db.prepare('SELECT id FROM print_runs WHERE intent IS NULL AND state IS NOT NULL').all()) {
      try {
        const record = loadTicket(project, String(id));
        const run = state(record);
        if (!run?.spec || run.ticket !== id || run.integration?.head !== run.head ||
            documents.get(run.spec) !== digest(specSource(run.settings, run.revision + 1))) continue;
        check(record);
        const decision = run.history.find(e => e.stage === 'spec' && e.next === 'design' && e.outcome === 'approved' &&
          e.actor === viewerAuthor && e.head === run.spec && e.reviewed && e.files?.includes(specFile));
        if (decision) decisions[run.spec] = { ticket: run.ticket, actor: decision.actor, at: decision.at };
      } catch {
        // A missing or inconsistent local record does not prevent reading the Git history.
      }
    }
    return { ...timeline, print_decisions: decisions };
  }

  function commit(id: string, hash: string) {
    const run = state(loadTicket(project, id));
    if (!run?.history.some(entry => entry.head === hash && entry.files)) throw new Problem('labStage');
    const patch = inspect(project.repo, ['show', '--no-ext-diff', '--no-textconv', '--format=fuller', hash, '--']);
    return { patch };
  }
  return { view, command, resume, commit, history, faults, close() { closing = true; return running; } };
}

export type PrintView = ReturnType<ReturnType<typeof printWorker>['view']>;
