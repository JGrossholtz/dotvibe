import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { stringify } from 'yaml';
import text from '../../../locales/en-US.json' with { type: 'json' };
import { digest } from '../board.js';
import { approveEpic } from '../epic-plans.js';
import { Problem } from '../errors.js';
import { localBranch } from '../git.js';
import { thread, threadScope, viewerAuthor } from '../thread.js';
import { exists, loadTicket, type Project, writeAtomic } from '../tickets.js';
import { definitions, stageAgent, targetName } from '../ticket-context.js';
import { taskEntry } from '../task-entry.js';
import { standardType } from '../ticket-types.js';
import { decode, pinnedWorkflow } from '../workflow.js';
import { chooseSpecBranch, namedBranch } from '../spec-branch.js';
import { registeredCheckout, renameSpecBranch, withTicketLock, withWorkspace, type Workspace } from '../worktrees.js';
import { markdownDiff, type specHistory } from '../spec-history.js';
import { layoutFile, layoutSource } from './checks.js';
import { example, renderPage } from './example.js';
import { decide, pictures, references, verifiedShowcase } from './validation.js';
import { presentation } from '../locale.js';
import { checkPlan, deploymentPlan, executeScript, failDeployment, type Plan, reserveDeployment, reviewRevision } from './deployment.js';
import { checkTarget, confirmDelivery, eligible, type Effect, finishDelivery, preview, requestRevision } from './delivery.js';
import { automatic as offlineAutomatic, executeStep } from './development.js';
import { activeAttempt, agents } from './agents.js';
import { applyAnswer } from './agent-work.js';
import { globalTests } from './review.js';
import { dimensions, modelFile, original, readSpec, requirements, specFile, specification, specSource } from './documents.js';
import { begin, checkFields, currentChanges, type Exercise, exercises, fingerprint, guidedReview, manualStep, type Notice, type Run, status, type Step } from './flow.js';
import { printSettings } from './settings.js';
import { checkedRoute, checkFiles } from './project.js';
import { applyCommit, clean, fileAt, inspect } from './revisions.js';

export type PrintDecision = { ticket: string; at: string; actor: string };
type Owner = { id: string; root: string };
type RecordFile = ReturnType<typeof loadTicket>;
type Intent = {
  key: string; signature: string; worktree: string; parent: string; previous: string; ticket: string;
  oldRun: string; run: Run; messages: Notice[]; effect?: Effect; entered?: boolean; branch?: string;
};

const { format } = presentation();
const exported = (run: Run) => stringify(run, { aliasDuplicateObjects: false, lineWidth: 0 });

export function printWorker(db: DatabaseSync, project: Project, owner: Owner, notify: () => void, seedCommit?: string) {
  const images = pictures(db, owner.id);
  const settings = printSettings(db, project, owner.root, !!seedCommit);
  const provider = seedCommit ? agents(db, project, owner, notify) : undefined;
  const automatic = (run: Run) => run.live ? run.discussion && !run.live.needsGrant && !run.blocked &&
    (run.stage === 'global_test' || (run.live.pending && !activeAttempt(run))) : offlineAutomatic(run);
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
    const { workflow, pin } = checkedRoute(project, !!provider);
    if (ticket.workflow_snapshot !== pin || (ticket.kind !== 'task' && (ticket.kind !== 'epic' || !ticket.epic_plan)) || !standardType(ticket.type)
        || ticket.source.remote !== null || ticket.source.target_branch !== 'main'
        || pinnedWorkflow(project, ticket).digest !== workflow.digest) throw new Problem('labMismatch');
    return workflow;
  }

  function state(record: RecordFile) {
    const { ticket, raw } = record;
    const stored = row.get(ticket.id);
    if (stored?.intent) throw new Problem('labPending');
    const run: (Run & { turns?: { total: number } }) | undefined = stored?.state ? JSON.parse(String(stored.state)) : undefined;
    const frozen = ticket.epic_plan ? { previous_revision: ticket.epic_plan.previous_revision, from: ticket.epic_plan.from ?? 'spec' }
      : ticket.stage === 'abandoned' ? ticket.abandonment : undefined;
    if (run ? (!!run.live !== !!provider || stored?.revision !== (frozen?.previous_revision ?? digest(raw)) || read(ticket.id) !== exported(run) ||
          run.stage !== (frozen?.from ?? ticket.stage) || run.workflow_revision !== ticket.workflow_revision || ticket.selected_worker !== owner.id)
        : (read(ticket.id) || !['backlog', 'spec', ...(ticket.type === 'technical' && ticket.parent ? ['design'] : [])].includes(frozen?.from ?? ticket.stage))) throw new Problem('labChanged');
    // Validate the old mirror before converting it. Only a new owner decision can broaden provider access.
    if (run?.turns) {
      run.discussion = run.turns.total > 0;
      if (run.discussion && run.live && !['deploy', 'done'].includes(run.stage)) run.live.needsGrant ??= 'legacy';
      delete run.turns;
    }
    return run;
  }

  function verifyAbandon(id: string) {
    const record = loadTicket(project, id);
    check(record);
    const run = state(record);
    if (run?.integration) throw new Problem('ticketAbandonStage');
    if (faults.has(id) || (run && (activeAttempt(run) || automatic(run) ||
        run.deployments?.at(-1)?.status === 'running'))) throw new Problem('ticketAbandonBusy');
  }

  function approvedCommits(run: Run | undefined, messages: ReturnType<typeof thread>['snapshot']['messages']) {
    const approvals = run?.history.filter(entry => entry.actor === viewerAuthor && entry.reviewed &&
      ['approved', 'accepted', 'merged', 'verified'].includes(entry.outcome)) ?? [];
    return Object.fromEntries(messages.filter(message => message.author === viewerAuthor).flatMap(message => {
      const match = approvals.find(entry => {
        if (entry.stage !== message.stage) return false;
        if (message.approved_commit) return entry.head === message.approved_commit;
        const key = entry.stage === 'spec' ? 'lab.specDecision' : entry.stage === 'design' ? 'lab.designDecision'
          : entry.stage === 'human_validation' ? 'validation.accepted' : entry.stage === 'merge' ? 'lab.mergeApproved'
          : entry.stage === 'deploy' ? 'lab.pushApproved' : undefined;
        return key && message.text === format(key, { commit: entry.stage === 'human_validation' ? entry.head.slice(0, 12) : entry.head });
      });
      return match ? [[message.id, match.head]] : [];
    }));
  }

  function view(id: string) {
    const record = loadTicket(project, id);
    const base = check(record);
    const stored = row.get(id);
    const effect = stored?.intent ? (JSON.parse(String(stored.intent)) as Intent).effect : undefined;
    const run: Run | undefined = effect ? JSON.parse(String(stored?.state)) : state(record);
    const { workflow, revision: configured, notes } = settings.resolve(base, run);
    const { snapshot } = thread(db, project, id, owner.id);
    const plan = workflow.revision === 'standard-sdd@7' ? deploymentPlan(project.repo) : undefined;
    const ticketRevision = reviewRevision(record.raw, run, plan, configured);
    const frozen = record.ticket.stage === 'abandoned' || !!record.ticket.epic_plan;
    const access = !frozen ? provider?.reviewAccess(workflow, run, ticketRevision) : undefined;
    const changes = run && !frozen ? currentChanges(project.repo, run) : [];
    const design = changes.find(change => change.path === modelFile);
    const model = design?.after ?? (run?.design && fileAt(project.repo, run.design, modelFile));
    const spec = changes.find(change => change.path === specFile);
    return {
      version: targetName(project, record.ticket),
      entry: taskEntry(project, record, owner),
      tracking: !!record.ticket.epic_plan,
      document: run && { id: specification, file: specFile, commit: spec ? undefined : run.spec ?? run.base,
        source: spec?.after ?? fileAt(project.repo, run.spec ?? run.base, specFile) },
      architecture: model ? { file: modelFile, commit: design ? undefined : run?.design,
        definitions: definitions(decode(model)) } : undefined,
      stage: frozen ? record.ticket.stage : run?.stage ?? record.ticket.stage, plan,
      epic_proposal: !frozen && !faults.has(id) && run && !run.blocked && !run.live?.pending ? run.live?.epic : undefined,
      agent: frozen ? undefined : stageAgent(workflow, record.ticket.stage),
      revision: effect ? digest(String(stored!.intent)) : access?.revision ?? ticketRevision,
      project_access: access?.approved,
      claude_issue: access?.issue?.message,
      run, fault: faults.get(id), pending: effect, delivery: !frozen && run ? preview(project.repo, owner.root, run, effect) : undefined,
      validationPatch: !frozen && run?.stage === 'human_validation' ? eligible(project.repo, run).patch : undefined,
      demonstration: run?.showcase && ['human_validation', 'merge', 'deploy', 'done'].includes(run.stage)
        ? images.preview(run) : undefined,
      workspace: run && registeredCheckout(owner.root, id),
      live: !!provider, activity: provider?.activity.get(id),
      exercises, dimensions, baseline: provider ? original : run?.original ?? readSpec(fileAt(project.repo, localBranch(project.repo, 'main'), specFile)).settings,
      changes: changes.map(change => ({ ...change,
        patch: markdownDiff(change.before, change.after).replace(/^[\s\S]*?(?=^@@ )/m, '')
      })),
      messages: snapshot.messages, decisions: approvedCommits(run, snapshot.messages), stages: workflow.stages, profiles: workflow.profiles.filter(p => p.used_by.length), notes
    };
  }

  // The intent survives a stopped daemon between applying the Git effect and replacing the ticket.
  function finish(intent: Intent, workspace: Workspace, record: RecordFile, worktree: string, permitWrite: boolean) {
    const { key, signature, run } = intent;
    const id = run.ticket;
    check(record);
    const mirror = read(id);
    let bytes = exported(run);
    if (worktree !== intent.worktree || (digest(record.raw) !== intent.previous && record.raw !== intent.ticket)
        || (digest(mirror) !== intent.oldRun && mirror !== bytes)) throw new Problem('labChanged');
    applyCommit(workspace, intent.parent, run.head);
    if (intent.effect) {
      finishDelivery(project.repo, owner.root, run, intent.effect, permitWrite);
      // Persist actual verification timestamps with the intent before writing either mirror.
      if (intent.effect === 'deploy' && run.deployments) {
        bytes = exported(run);
        db.prepare('UPDATE print_runs SET intent=? WHERE id=?').run(JSON.stringify(intent), id);
      }
    }
    const writeMessages = (after: boolean) => {
      const timeline = thread(db, project, id, owner.id);
      for (const [i, message] of intent.messages.entries()) {
        if (!!message.after !== after) continue;
        const messageKey = digest(JSON.stringify(['print-message', id, key, i]));
        const entry = message.approved ? timeline.recordApprovedCommit(messageKey, message.text, message.approved)
          : timeline.append(message.author, { text: message.text }, messageKey, timeline.snapshot.revision);
        if (message.specAnswer && !run.spec_answers?.includes(entry.id)) (run.spec_answers ??= []).push(entry.id);
      }
    };
    writeMessages(false);
    // Link the actual human replies by stable message ID. Notes and decisions stay in the thread.
    if (intent.messages.some(message => message.specAnswer)) {
      bytes = exported(run);
      db.prepare('UPDATE print_runs SET intent=? WHERE id=?').run(JSON.stringify(intent), id);
    }
    if (mirror !== bytes) writeAtomic(file(id), bytes);
    if (record.raw !== intent.ticket) {
      if (loadTicket(project, id).raw !== record.raw) throw new Problem('labChanged');
      if (intent.branch) renameSpecBranch(project, owner.root, workspace, record, worktree, intent.branch, intent.ticket);
      else writeAtomic(join(project.knowledge, 'tickets', id, 'ticket.md'), intent.ticket);
    }
    if (intent.entered) thread(db, project, id, owner.id)
      .recordStageEntry(digest(JSON.stringify(['print-stage-entered', id, key])));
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
    const { run, messages, branch } = step;
    const moved = run.stage !== record.ticket.stage;
    run.sequence++;
    const ticket = record.render({
      stage: run.stage, status: status(run), workflow_progress: run.sequence,
      specs: [specification], requirements, spec_revisions: { [specification]: run.revision + (run.spec ? 1 : 0) },
      ...(moved && { visit_id: 'visit-' + randomUUID(), context_id: null })
    }, branch ? namedBranch(record.ticket, branch) : {});
    const previousStage = record.ticket.stage;
    const effect = moved && ((previousStage === 'merge' && run.stage === 'deploy') ||
      (previousStage === 'deploy' && run.stage === 'done')) ? previousStage : undefined;
    const intent: Intent = { key, signature, worktree, parent, previous: digest(record.raw), ticket,
      oldRun: digest(read(run.ticket)), run, messages, effect, branch, ...(moved && { entered: true }) };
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

  // Persist the reservation, then release the workspace lock during each isolated script.
  // Never publish the next step from an old worker, plan, target or approval.
  async function deploy(id: string, key: string, signature: string, revision: string, run: Run, plan: Plan) {
    const { repo } = project;
    const home = owner.root;
    const deployment = reserveDeployment(plan, run, revision, owner.id);
    function checkpoint(start: boolean, last: boolean, error?: unknown) {
      return withWorkspace(project, id, home, 'inspect', (workspace, record, _, worktree) => {
        const current = state(record);
        if (!current || current.sequence !== run.sequence || current.stage !== 'deploy' || current.head !== run.head ||
            current.blocked || row.get(id)?.worktree !== worktree || workspace.base !== run.base ||
            (start ? reviewRevision(record.raw, current, plan) !== revision :
              current.deployments?.at(-1)?.id !== deployment.id)) throw new Problem('concurrentEdit');
        clean(workspace, run.head);
        const step: Step = { run, workspace, workflow: check(record), home, messages: [] };
        if (start) {
          eligible(repo, run);
          checkTarget(repo, home, run, 'deploy', false);
          checkPlan(repo, plan.digest);
          step.messages.push({ author: viewerAuthor, text: format('deploy.started', {
            digest: plan.digest.slice(0, 12), commit: run.head.slice(0, 12)
          }) });
        } else {
          try {
            if (error) throw error;
            checkPlan(repo, plan.digest);
            checkTarget(repo, home, run, 'deploy', false);
            if (last) confirmDelivery(repo, step, 'deploy', revision);
          } catch (issue) {
            const reason = issue instanceof Problem ? issue.message : text['error.printScriptFailed'];
            const name = failDeployment(deployment, reason);
            step.messages.push({ author: 'worker:print', text: format('deploy.stopped', { step: name, reason }) });
          }
        }
        const internal = digest(JSON.stringify([id, deployment.id, run.sequence]));
        const final = last || deployment.status === 'failed';
        return save(final ? key : internal, final ? signature : internal, step, record, worktree, run.head);
      });
    }
    let result = checkpoint(true, false);
    for (let i = 0; i < plan.steps.length - 2; i++) {
      let failure;
      try { await executeScript(repo, plan, run, deployment, i); }
      catch (error) { failure = error; }
      result = checkpoint(false, i === plan.steps.length - 3, failure);
      if (deployment.status === 'failed') break;
    }
    return result;
  }

  async function command(id: string, key: string, revision: string, data: Record<string, unknown>) {
    if (data.action === 'approveEpic') {
      checkFields(data, 'children', 'color');
      const result = withTicketLock(owner.root, id, () => approveEpic(db, project, id, key, revision, data.children, data.color, () => {
        const current = view(id);
        if (current.revision !== revision || current.stage !== 'design' || current.pending || !current.epic_proposal || !current.run?.epic_architecture) {
          throw new Problem('reviewChanged');
        }
        return { ticketRevision: digest(loadTicket(project, id).raw), proposal: revision, architecture: current.run.epic_architecture };
      }));
      notify();
      return result;
    }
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
    if (initial.ticket.kind === 'epic') throw new Problem('labStage');
    if (initial.ticket.stage === 'abandoned') throw new Problem('ticketAbandonStage');
    const prior = state(initial);
    const { workflow, revision: configured, notes } = settings.resolve(check(initial), prior);
    const plan = prior?.stage === 'deploy' && workflow.revision === 'standard-sdd@7' ? deploymentPlan(project.repo) : undefined;
    const ticketRevision = reviewRevision(initial.raw, prior, plan, configured);
    const access = provider?.reviewAccess(workflow, prior, ticketRevision);
    if (revision !== (access?.revision ?? ticketRevision)) throw new Problem(plan ? 'printPlanChanged' : 'concurrentEdit');
    if (prior?.deployments?.at(-1)?.status === 'running') throw new Problem('labPending');
    if (faults.has(id) && data.action !== 'retry') throw new Problem('labPending');
    const starting = data.action === 'start';
    const exercise = data.exercise === undefined ? 'standard' : data.exercise;
    if (starting === !!prior || (starting && (Object.keys(data).some(k => !['action', 'exercise', 'auto_discuss'].includes(k))
        || !exercises.includes(exercise as Exercise) || (data.auto_discuss !== undefined && data.auto_discuss !== true)))) throw new Problem('labStage');
    if (starting && provider && exercise !== 'standard') throw new Problem('labStage');
    const run = prior ?? begin(project.repo, id, localBranch(project.repo, 'main'), workflow, exercise as Exercise, !!provider);
    if (starting && provider) {
      // Only a seed or a completed local integration can become provider input.
      checkFiles(project.repo, run.base);
      if (run.base !== seedCommit && !db.prepare('SELECT id FROM print_runs WHERE intent IS NULL AND ' +
        "json_extract(state, '$.integration.head') = ?").get(run.base)) throw new Problem('labChanged');
    } else if (starting) {
      checkFiles(project.repo, run.base);
      const layout = fileAt(project.repo, run.base, layoutFile);
      if (layout === layoutSource(run.original, { simplified: true })) run.simplified = true;
      else if (layout !== layoutSource(run.original)) throw new Problem('labMismatch');
    }
    if (data.action === 'deploy' && plan) {
      if (Object.keys(data).length !== 1) throw new Problem('labStage');
      if ('blocked' in plan) throw new Problem('printPlan');
      return deploy(id, key, signature, revision, run, plan);
    }
    let replacement: Run['showcase'];
    if (data.action === 'tryPrint' || data.action === 'recapture') {
      const trial = data.action === 'tryPrint';
      checkFields(data, ...(trial ? ['args'] : []));
      if (!prior || run.stage !== 'human_validation' || run.blocked || run.live?.needsGrant || run.live?.pending) {
        throw new Problem('labStage');
      }
      verifiedShowcase(run);
      eligible(project.repo, run);
      const verify = () => withWorkspace(project, id, owner.root, 'inspect', (workspace, record, _, worktree) => {
        check(record);
        if (row.get(id)?.worktree !== worktree || localBranch(project.repo, 'main') !== run.base ||
            fingerprint(record.raw, state(record)) !== revision) throw new Problem('concurrentEdit');
        clean(workspace, run.head);
      });
      verify();
      if (trial) {
        const sample = await renderPage(project.repo, owner.root, run, example(data.args));
        verify();
        return sample;
      }
      if (!('blocked' in images.preview(run))) throw new Problem('labStage');
      replacement = await images.capture(project.repo, owner.root, run);
      verify();
    }
    return withWorkspace(project, id, owner.root, starting ? 'open' : 'inspect', (workspace, _, __, worktree) => {
      const record = loadTicket(project, id);
      if (prior && (record.raw !== initial.raw || row.get(id)?.worktree !== worktree)) throw new Problem('labChanged');
      if (workspace.base !== run.base) throw new Problem('labChanged');
      if (starting && record.ticket.stage === 'design') {
        if (!provider || !record.ticket.parent || !taskEntry(project, record, owner).direct) throw new Problem('labStage');
        run.stage = 'design';
        run.technical = { parent: record.ticket.parent, scope: record.ticket.title + '\n' + record.body };
      }
      const parent = run.head;
      clean(workspace, parent);
      if (localBranch(project.repo, 'main') !== (run.integration?.head ?? run.base)) throw new Problem('labChanged');
      const step: Step = { run, messages: [], workspace, home: owner.root, workflow, notes };
      if (data.action === 'discuss' && !run.discussion && configured) run.agent_plan = configured;
      if (starting) {
        const grant = data.auto_discuss ? provider?.reviewAccess(workflow, run, revision) : undefined;
        step.messages.push({ author: provider ? 'worker:print' : viewerAuthor,
          text: text[grant?.approved ? 'agents.branchReady' : provider ? 'agents.prepared' : 'lab.started'] });
        if (data.auto_discuss) {
          const request = record.ticket.title + '\n' + record.body;
          const enter = { action: 'discuss' };
          if (!provider) manualStep(step, enter, revision, request);
          else if (grant?.approved) {
            if (configured) run.agent_plan = configured;
            try { provider.manual(step, worktree, enter, revision, request, grant); }
            catch (error) {
              if (!(error instanceof Problem)) throw error;
              run.blocked = error.message;
              step.messages.push({ author: 'worker:print', text: error.message });
            }
          }
        }
      } else if (data.action === 'retry' && !run.exhausted && Object.keys(data).length === 1 &&
          (faults.has(id) || (run.blocked && !run.live?.needsGrant))) {
        if (!run.live?.needsGrant) delete run.blocked;
      }
      else if (replacement) {
        run.showcase = replacement;
        step.messages.push({ author: 'worker:print', text: text['validation.regenerated'] });
      } else if (data.action === 'validate' || data.action === 'returnToDev') {
        if (run.stage !== 'human_validation') throw new Problem('labStage');
        eligible(project.repo, run);
        if (data.action === 'validate') images.read(run);
        decide(step, data, revision);
      }
      else if (data.action === 'revise' && Object.keys(data).length === 1) requestRevision(project.repo, step, revision);
      else if ((data.action === 'merge' || data.action === 'deploy') && Object.keys(data).length === 1) {
        confirmDelivery(project.repo, step, data.action, revision);
      } else if (provider) provider.manual(step, worktree, data, revision, record.ticket.title + '\n' + record.body, access!);
      else manualStep(step, data, revision, record.ticket.title + '\n' + record.body);
      if (run.stage === 'spec' && data.action === 'message') step.messages[0]!.specAnswer = true;
      return save(key, signature, step, record, worktree, parent);
    });
  }

  // Release the checkout lock during a test subprocess. Verify every input again before publishing the result.
  async function advance(id: string) {
    const ticket = loadTicket(project, id).ticket;
    if (ticket.stage === 'abandoned' || ticket.kind === 'epic') return;
    const start = withWorkspace(project, id, owner.root, 'inspect', (workspace, record, _, worktree) => {
      const run = state(record);
      if (!run || !automatic(run)) return;
      const { workflow, notes } = settings.resolve(check(record), run);
      if (row.get(id)?.worktree !== worktree || localBranch(project.repo, 'main') !== run.base) throw new Problem('labChanged');
      clean(workspace, run.head);
      const step: Step = { run, workspace, workflow, notes, home: owner.root, messages: [] };
      if (provider && run.live && run.stage !== 'global_test') {
        let call;
        try { call = provider.reserve(step, worktree, record.ticket.source.spec_branch?.named === false); }
        catch (error) {
          const failure = error instanceof Problem ? error : new Problem('providerFailed');
          if (failure.code === 'labLimit') run.exhausted = true;
          else if (failure.code !== 'printContext') run.live.needsGrant = true;
          run.blocked = failure.code === 'reviewChanged' ? text['agents.reset'] : failure.message;
          step.messages.push({ author: 'worker:print', text: run.blocked });
          const key = digest('grant-failed-' + id + '-' + run.sequence);
          save(key, key, step, record, worktree, run.head);
          return;
        }
        const key = activeAttempt(run)!.id;
        save(key, key, step, record, worktree, run.head);
        return { step, prior: structuredClone(run), initial: loadTicket(project, id).raw, worktree, call };
      }
      return { step, prior: structuredClone(run), initial: record.raw, worktree };
    });
    if (!start) return;
    const { step, prior, initial } = start;
    try {
      const output = start.call && await start.call();
      if (output) {
        const branch = output.branch_name === undefined ? undefined
          : chooseSpecBranch(project.repo, output.branch_name, id, step.workspace.branch);
        await applyAnswer(step, output);
        step.branch = branch;
      } else if (provider) await globalTests(step);
      else await executeStep(step);
      if (guidedReview(step.run) && prior.stage === 'dev' && step.run.stage === 'review') {
        delete step.run.showcase;
        step.run.showcase = await images.capture(step.workspace.path, owner.root, step.run, output);
        step.run.history.at(-1)!.artifacts = references(step.run.showcase);
      }
    } catch (error) {
      const failure = error instanceof Problem ? error : new Problem('labCheck');
      const attempt = activeAttempt(prior);
      if (attempt) {
        attempt.status = failure.code === 'agentStopped' ? 'cancelled' : 'failed';
        attempt.reason = failure.code;
        attempt.finished = new Date().toISOString();
        attempt.verified = step.run.live?.attempts.at(-1)?.verified;
      }
      step.run = { ...prior, blocked: failure.message, ...(failure.code === 'labLimit' && { exhausted: true }) };
      step.messages = [{ author: 'worker:print', text: failure.message }];
    } finally { provider?.phase(id); }
    withWorkspace(project, id, owner.root, 'inspect', (workspace, record, _, worktree) => {
      check(record);
      const current = state(record);
      if (!current) throw new Problem('labChanged');
      if (start.call) {
        if (activeAttempt(current)?.id !== prior.live?.attempts.at(-1)?.id || current.head !== prior.head ||
            current.stage !== prior.stage) throw new Problem('labChanged');
        // A note or one queued clarification can arrive during inference. Neither changes the active input.
        step.run.sequence = current.sequence;
        const live = step.run.live!;
        if (current.live?.queued) {
          if (step.run.blocked) live.queued = current.live.queued;
          else {
            live.request = current.live.queued;
            live.pending = true;
            delete live.queued;
            delete live.proposal;
            delete live.epic;
          }
        }
      } else if (current.sequence !== prior.sequence || record.raw !== initial) return;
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
      const id = String(entry.id);
      if (faults.has(id)) continue;
      try {
        const record = loadTicket(project, id);
        const scope = threadScope(project, id, record.ticket.source.repository);
        if (db.prepare('SELECT 1 FROM ticket_updates WHERE scope = ?').get(scope)) thread(db, project, id, owner.id);
        const ticket = loadTicket(project, id).ticket;
        if (ticket.stage === 'abandoned' || ticket.kind === 'epic') continue;
      } catch { faults.set(id, text['error.labChanged']); continue; }
      const run: Run = JSON.parse(String(entry.state));
      const attempt = activeAttempt(run);
      const deployment = run.deployments?.at(-1);
      if (deployment?.status === 'running') {
        try {
          withWorkspace(project, id, owner.root, 'inspect', (workspace, record, _, worktree) => {
            if (state(record)?.deployments?.at(-1)?.id !== deployment.id || row.get(id)?.worktree !== worktree) throw new Problem('labChanged');
            const reason = text['error.printDeploymentInterrupted'];
            failDeployment(deployment, reason, true);
            const key = digest('interrupted-' + deployment.id);
            save(key, key, { run, workspace, workflow: check(record), home: owner.root,
              messages: [{ author: 'worker:print', text: reason }] }, record, worktree, run.head);
          });
        } catch { faults.set(id, text['error.labChanged']); }
      } else if (attempt) {
        // A stopped process cannot prove that a reserved turn was never sent.
        try {
          withWorkspace(project, id, owner.root, 'inspect', (workspace, record, _, worktree) => {
            if (activeAttempt(state(record)!)?.id !== attempt.id || row.get(id)?.worktree !== worktree) throw new Problem('labChanged');
            attempt.status = 'interrupted';
            attempt.finished = new Date().toISOString();
            run.blocked = text['error.agentInterrupted'];
            const key = digest('interrupted-' + attempt.id);
            save(key, key, { run, workspace, workflow: check(record), home: owner.root,
              messages: [{ author: 'worker:print', text: run.blocked }] }, record, worktree, run.head);
          });
        } catch { faults.set(id, text['error.labChanged']); }
      } else if (automatic(run)) schedule(id);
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
            documents.get(run.spec) !== digest(run.live ? fileAt(project.repo, run.spec, specFile) : specSource(run.settings, run.revision + 1))) continue;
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
    if (!run?.history.some(entry => entry.head === hash && (entry.files || (entry.actor === viewerAuthor &&
          entry.reviewed && ['accepted', 'merged', 'verified'].includes(entry.outcome))))) throw new Problem('labStage');
    const patch = inspect(project.repo, ['show', '--no-ext-diff', '--no-textconv', '--format=fuller', hash, '--']);
    return { patch };
  }
  function projectAccess(ticket?: string, command?: Parameters<ReturnType<typeof agents>['projectAccess']>[1]) {
    if (!provider) throw new Problem('providerDisabled');
    const base = checkedRoute(project, true).workflow;
    const run = ticket ? state(loadTicket(project, ticket)) : undefined;
    const { workflow, notes } = settings.resolve(base, run);
    return { ...provider.projectAccess(workflow, command), notes, stages: workflow.stages };

  }
  return { view, verifyAbandon, projectAccess, editor: settings.editor, rememberModels: settings.rememberModels, command, resume, commit, history, faults, activity: provider?.activity,
    close() { closing = true; provider?.close(); return running; } };
}

export type PrintView = ReturnType<ReturnType<typeof printWorker>['view']>;
