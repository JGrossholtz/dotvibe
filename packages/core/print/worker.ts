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
import { markdownDiff } from '../spec-history.js';
import { dimensions, readSpec, requirements, specFile, specification } from './documents.js';
import { begin, currentChanges, fingerprint, manualStep, type Notice, type Run, status, type Step } from './flow.js';
import { checkedRoute } from './project.js';
import { applyCommit, clean, fileAt, inspect } from './revisions.js';

type Owner = { id: string; root: string };
type RecordFile = ReturnType<typeof loadTicket>;
type Intent = {
  key: string; signature: string; worktree: string; parent: string; previous: string; ticket: string;
  oldRun: string; run: Run; messages: Notice[];
};

const exported = (run: Run) => stringify(run, { aliasDuplicateObjects: false, lineWidth: 0 });

export function printWorker(db: DatabaseSync, project: Project, owner: Owner, notify: () => void) {
  db.exec('CREATE TABLE IF NOT EXISTS print_runs (id TEXT PRIMARY KEY, worktree TEXT, revision TEXT, state TEXT, intent TEXT)');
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
    const run = state(record);
    const { snapshot } = thread(db, project, id, owner.id);
    return {
      stage: record.ticket.stage, revision: fingerprint(record.raw, run), run,
      workspace: run && join(owner.root, 'workspaces', id),
      dimensions, baseline: run?.original ?? readSpec(fileAt(project.repo, localBranch(project.repo, 'main'), specFile)).settings,
      changes: run ? currentChanges(project.repo, run).map(change => ({ ...change,
        patch: markdownDiff(change.before, change.after).replace(/^[\s\S]*?(?=^@@ )/m, '')
      })) : [],
      messages: snapshot.messages, stages: workflow.stages, profiles: workflow.profiles
    };
  }

  // The intent survives a stopped daemon between applying the Git effect and replacing the ticket.
  function finish(intent: Intent, workspace: Workspace, record: RecordFile, worktree: string) {
    const { key, signature, run } = intent;
    const id = run.ticket;
    check(record);
    const mirror = read(id);
    const bytes = exported(run);
    if (worktree !== intent.worktree || (digest(record.raw) !== intent.previous && record.raw !== intent.ticket)
        || (digest(mirror) !== intent.oldRun && mirror !== bytes)) throw new Problem('labChanged');
    applyCommit(workspace, intent.parent, run.head);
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
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    notify();
    return result;
  }

  function recover(id: string) {
    const active = row.get(id)?.intent;
    if (!active) return;
    const intent = JSON.parse(String(active)) as Intent;
    return withWorkspace(project, id, owner.root, 'inspect', (workspace, record, _, worktree) =>
      finish(intent, workspace, record, worktree));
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
    const intent: Intent = { key, signature, worktree, parent, previous: digest(record.raw), ticket,
      oldRun: digest(read(run.ticket)), run, messages };
    db.prepare('INSERT INTO print_runs(id,intent) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET intent=excluded.intent')
      .run(run.ticket, JSON.stringify(intent));
    return finish(intent, step.workspace, record, worktree);
  }

  function command(id: string, key: string, revision: string, data: Record<string, unknown>) {
    const signature = digest(JSON.stringify(['print', id, revision, data]));
    const active = row.get(id)?.intent;
    if (active) {
      if (JSON.parse(String(active)).signature !== signature) throw new Problem('labPending');
      recover(id);
    }
    const saved = db.prepare('SELECT fingerprint,result FROM commands WHERE id=?').get(key);
    if (saved) {
      if (saved.fingerprint !== signature) throw new Problem('requestConflict');
      return JSON.parse(String(saved.result));
    }
    const initial = loadTicket(project, id);
    const workflow = check(initial);
    const prior = state(initial);
    if (revision !== fingerprint(initial.raw, prior)) throw new Problem('concurrentEdit');
    const starting = data.action === 'start';
    if (starting === !!prior || (starting && Object.keys(data).length !== 1)) throw new Problem('labStage');
    return withWorkspace(project, id, owner.root, starting ? 'open' : 'inspect', (workspace, _, __, worktree) => {
      const record = loadTicket(project, id);
      if (prior && (record.raw !== initial.raw || row.get(id)?.worktree !== worktree)) throw new Problem('labChanged');
      const run = prior ?? begin(workspace, workflow);
      const parent = run.head;
      clean(workspace, parent);
      if (localBranch(project.repo, 'main') !== run.base) throw new Problem('labChanged');
      const step: Step = { run, messages: [], workspace, home: owner.root, workflow };
      if (starting) step.messages.push({ author: viewerAuthor, text: text['lab.started'] });
      else manualStep(step, data, revision);
      return save(key, signature, step, record, worktree, parent);
    });
  }

  function resume() {
    for (const row of pending.all()) {
      try { recover(String(row.id)); } catch { /* Leave uncertain effects blocked for inspection. */ }
    }
  }
  function commit(id: string, hash: string) {
    const run = state(loadTicket(project, id));
    if (!run?.history.some(entry => entry.head === hash && entry.files)) throw new Problem('labStage');
    const patch = inspect(project.repo, ['show', '--no-ext-diff', '--no-textconv', '--format=fuller', hash, '--']);
    return { patch };
  }
  return { view, command, resume, commit };
}

export type PrintView = ReturnType<ReturnType<typeof printWorker>['view']>;
