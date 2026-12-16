import { workerPaths, configHome } from './paths.js';
import { sandboxSettings } from './sandbox.js';
import { analystConnection } from './analyst-connection.js';
import { discovery } from './discovery.js';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync, statSync, unlinkSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import { parseDocument } from 'yaml';
import { pullReviews, type PullReview } from './pr-review.js';
import { drafts } from './draft-pr.js';
import { changeCommand, changes } from './doc-changes.js';
import { findings } from './findings.js';
import { previewChange } from './doc-preview.js';
import { selectionCommand, selectionView } from './selection.js';
import { traceReader, traceRoute } from './trace-worker.js';
import { attachmentStatus, receiveAttachment, serveAttachment } from './attachment-http.js';
import { inspected } from './attachment-format.js';
import { formatFor, formats } from './media.js';
import { attachments, limits, recoverAttachments, type Attachment } from './attachments.js';
import { assignments, refreshAssignments, selectIdentity } from './assignments.js';
import { modelDiscovery } from './model-catalog.js';
import { sensitive } from './codex.js';
import { pinnedWorkflow } from './workflow.js';
import { withTicketLock } from './worktrees.js';
import { checkScope, localActions, nextCheck } from './actions.js';
import { backlog, planCommand } from './backlog.js';
import { recoverPlan } from './planning-writes.js';
import { board, boardCommand } from './board.js';
import { jsonBody, viewerAsset, viewerGrants } from './viewer.js';
import { ticketContext } from './ticket-context.js';
import { printWorker } from './print/worker.js';
import { standardType } from './ticket-types.js';
import type { printProject } from './print/project.js';
import { openGraph, workflowEditor } from './drafts.js';
import { initPublications, projectAgents, previewPublication, publishWorkflow, recoverPublication } from './publication.js';
import { Problem } from './errors.js';
import { approveEpic, reviewEpic } from './epic-plans.js';
import { specification, approveSpecification } from './specification.js';
import { decisionInbox } from './inbox.js';
import { takeovers } from './takeover.js';
import { migrationView, migrate } from './migration.js';
import { migrationPlan, migrateWorkflow } from './workflow-migration.js';
import { liveEvents } from './events.js';
import { resolveProject } from './projects.js';
import { cliAuthor, initMessages, thread, threadScope, viewerAuthor } from './thread.js';
import { exists, loadTicket, type Project, readTicket, repository, validId, writeAtomic } from './tickets.js';
import { proposeTransition, transitionView } from './transitions.js';
import { localTurns, type Turn } from './turns.js';
import { inspectTools } from './tools.js';
import { privateDirectory, worker } from './worker.js';

const host = '127.0.0.1';
type Instance = { port: number; token: string; instance: string };
type Owner = ReturnType<typeof worker>;

function workerStatus(project: Project, owner: Owner, capabilities: string[], offline: boolean) {
  const file = join(configHome(owner.root), 'worker.yaml');
  const raw = readFileSync(file, 'utf8');
  const document = parseDocument(raw);
  if (document.errors.length) throw new Problem('workerHome');
  const data = document.toJS({ maxAliasCount: 0 });
  const existing = data.capabilities?.custom ?? [];
  const limit = data.max_concurrent_runs ?? 1;
  if (data.id !== owner.id || !Array.isArray(existing) || !Number.isSafeInteger(limit) || limit < 1) {
    throw new Problem('workerHome');
  }
  const declared = Array.from(new Set<string>([...existing, ...capabilities]));
  if (declared.some(name => typeof name !== 'string' || !/^[\w][\w.-]{0,79}$/.test(name))) {
    throw new Problem('capability');
  }
  if (capabilities.some(name => !existing.includes(name))) {
    document.setIn(['capabilities', 'custom'], declared);
    if (readFileSync(file, 'utf8') !== raw) throw new Problem('concurrentEdit');
    writeAtomic(file, document.toString());
  }
  // Node and Git have already run to resolve the current project.
  const detected = data.capabilities?.auto_detect === false ? [] : offline ? ['node', 'git']
    : inspectTools(false).filter(tool => tool.code.startsWith('tool.') && tool.status === 'ok')
      .map(tool => tool.code.slice('tool.'.length));
  const models: { runner: string; model: string }[] = [];
  for (const runner of ['codex', 'claude']) {
    const settings = data.runners?.[runner];
    if (!settings?.enabled || !Array.isArray(settings.models)) continue;
    for (const model of settings.models) {
      if (typeof model === 'string' && /^[\w][\w.:/-]*$/.test(model)) models.push({ runner, model });
    }
  }
  return {
    id: owner.id, declared, detected, max_concurrent_runs: limit,
    declared_models: models, available_models: [] as string[],
    paths: {
      repository: project.repo, knowledge: project.knowledge, workspaces: join(owner.root, 'workspaces'),
      artifacts: join(owner.root, 'artifacts'), logs: join(workerPaths(owner.root).state, 'logs')
    }
  };
}

function send(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(data));
}

function authorized(header: string | undefined, token: string) {
  const value = Buffer.from(header ?? '');
  const expected = Buffer.from('Bearer ' + token);
  return value.length === expected.length && timingSafeEqual(value, expected);
}

// The OS releases this lock even when the daemon is killed without a shutdown hook.
async function lease(dir: string) {
  const { DatabaseSync } = await import('node:sqlite');
  const file = join(dir, 'daemon.lock.sqlite');
  exists(file, 'file');
  const db = new DatabaseSync(file);
  try {
    db.exec('BEGIN EXCLUSIVE');
    return db;
  } catch {
    db.close();
    throw new Problem('workerBusy');
  }
}

async function runtime(project: Project, home: string) {
  const owner = worker(project, home);
  const paths = workerPaths(owner.root);
  const dir = paths.runtime;
  privateDirectory(dir);
  if (process.platform !== 'win32' && ((statSync(dir).mode & 0o077) || (statSync(owner.root).mode & 0o022))) {
    throw new Problem('workerHome');
  }
  const lock = await lease(paths.layout === 'xdg' ? owner.root : dir);
  const { DatabaseSync } = await import('node:sqlite');
  let db;
  try {
    const dbPath = paths.database;
    exists(dbPath, 'file');
    db = new DatabaseSync(dbPath);
    db.exec('CREATE TABLE IF NOT EXISTS commands(id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, result TEXT)');
    initMessages(db);
    initPublications(db);
    recoverPublication(db, project);
    recoverAttachments(db, project, owner);
    recoverPlan(db, project);
    return { db, lock, owner, dir };
  } catch (error) {
    db?.close();
    lock.close();
    throw error;
  }
}

export async function start(project: Project, home: string, capabilities: string[], offline: boolean,
  lab?: ReturnType<typeof printProject>) {
  if (lab && (!offline || lab.project !== project || lab.home !== home)) throw new Problem('labMismatch');
  const { db, lock, owner, dir } = await runtime(project, home);
  const viewers = viewerGrants();
  const events = liveEvents();
  const print = lab && printWorker(db, project, owner, () => events.publish({ type: 'board' }), lab.seedCommit);
  const file = join(dir, 'daemon.json');
  const instance = randomUUID();
  const token = randomBytes(32).toString('base64url');
  const snapshot = {
    instance, url: '', worker: workerStatus(project, owner, capabilities, offline),
    sync: { state: 'stale', last_success_at: null, offline }
  };
  const run = localActions(db, owner.root, snapshot.worker, offline);
  // A committed transition may still be waiting for its Markdown update after a crash.
  const interrupted = db.prepare(`SELECT scope,
    (SELECT json_extract(body, '$.ticket') FROM messages WHERE scope = u.scope ORDER BY sequence DESC LIMIT 1) AS ticket
    FROM ticket_updates u WHERE json_type(fields, '$.stage') IS NOT NULL
    UNION SELECT scope, ticket FROM integration_intents`);
  function activeProject() {
    const current = resolveProject(project.repo, owner.root, project.knowledge);
    recoverPublication(db, current);
    for (const row of interrupted.all()) {
      if (typeof row.ticket === 'string' && threadScope(current, row.ticket, repository(current)) === row.scope) {
        thread(db, current, row.ticket, owner.id);
      }
    }
    return current;
  }
  const running = new Set<Promise<unknown>>();
  let pending = false;
  function schedule() {
    if (pending || closing) return;
    pending = true;
    setImmediate(() => {
      pending = false;
      if (closing) return;
      try { turns.drain(activeProject()); }
      catch { /* A missing registration cannot authorize continuation. */ }
    });
  }
  const turns = localTurns(db, owner.root, snapshot.worker, offline,
    turn => events.publish({ type: 'turn', turn }, turn.ticket), (id, thread) => {
      events.publish({ type: 'snapshot', thread }, id);
      events.publish({ type: 'board' });
    }, schedule);
  const manual = takeovers(db, owner, turns, offline, snapshot.worker.max_concurrent_runs, (id, message, state) => {
    events.publish({ type: 'message', message, state }, id);
    events.publish({ type: 'board' });
  }, id => { events.publish({ type: 'ownership' }, id); schedule(); });
  const draftRequest = drafts(db, owner.root);
  const review = pullReviews(db, owner.root, offline);
  const readTrace = traceReader(project, owner.root);
  const connection = analystConnection(project, owner.root, offline);
  const sandbox = sandboxSettings(db,project,owner.root);
  const audit = discovery(db, project, owner.root, offline && !lab?.seedCommit);
  const discover = modelDiscovery(owner.root, offline && !lab?.seedCommit);
  const server = createServer({ requestTimeout: 10000, headersTimeout: 5000 }, async (req, res) => {
    const received = process.hrtime.bigint();
    const route = req.url ?? '';
    const forbidden = () => send(res, 403, { code: 'forbidden' });
    if ('http://' + req.headers.host !== snapshot.url || (req.headers.origin && req.headers.origin !== snapshot.url)) {
      return forbidden();
    }
    try {
      if (req.method === 'GET' && viewerAsset(route, res)) return;
      if (req.method === 'POST' && route === '/v1/session') {
        const { code } = await jsonBody(req);
        const session = typeof code === 'string' && viewers.exchange(code);
        return session ? send(res, 200, { token: session }) : forbidden();
      }
      const ownerRequest = authorized(req.headers.authorization, token);
      const active = () => ownerRequest || !!viewers.active(req.headers.authorization);
      if (!active()) return forbidden();
      const printRoute = /^\/v1\/tickets\/([\w-]+)\/workflow-run(?:\/commits\/([a-f0-9]{40,64}))?$/.exec(route);
      const printTicket = printRoute?.[1];
      const abandonId = /^\/v1\/tickets\/([\w-]+)\/abandon-ticket$/.exec(route)?.[1];
      const printAccess = () => !!print && viewers.active(req.headers.authorization, 'print');
      if (route === '/v1/sandbox') {
        const ownerView = () => viewers.active(req.headers.authorization,true) || printAccess();
        if (!ownerView()) return forbidden();
        if (req.method === 'GET') return send(res,200,sandbox.view());
        if (req.method !== 'POST' || !req.headers['idempotency-key']) return forbidden();
        const data = await jsonBody(req);
        if (!ownerView()) return forbidden();
        if (req.headers['if-match'] !== '"' + sandbox.view().revision + '"') throw new Problem('reviewChanged');
        sandbox.save(data.paths,data.extra);
        return send(res,200,sandbox.view());
      }
      if (route === '/v1/discovery/connection') {
        const permitted = () => !print && !closing && !res.destroyed && !!viewers.active(req.headers.authorization, true);
        if (!permitted()) return forbidden();
        if (req.method === 'GET') return send(res, 200, connection.view());
        if (req.method !== 'POST') return forbidden();
        const revision = /^"([a-f0-9]{64})"$/.exec(req.headers['if-match'] ?? '')?.[1];
        if (!revision || !req.headers['idempotency-key']) throw new Problem('invalidRequest');
        const data = await jsonBody(req);
        if (!permitted()) return forbidden();
        const result = await connection.change(revision, data, permitted);
        if (!permitted()) return forbidden();
        if (data.action === 'enable') {
          const worker = snapshot.worker;
          worker.declared_models = [...worker.declared_models.filter(entry => entry.runner !== 'codex'),
            ...result.models.map(model => ({ runner: 'codex', model }))];
          events.publish({ type: 'board' });
        }
        return send(res, 200, result);
      }
      if (route === '/v1/discovery' || route === '/v1/discovery/status' || route === '/v1/discovery/technical' || route === '/v1/discovery/specs') {
        const permitted = () => !ownerRequest && active() && !closing && (!print || printAccess());
        const canRun = () => !!(viewers.active(req.headers.authorization, true) || printAccess());
        if (!permitted()) return forbidden();
        if (route.endsWith('/technical')) return req.method === 'GET' ? send(res, 200, audit.technical()) : forbidden();
        if (route.endsWith('/specs')) return req.method === 'GET' ? send(res, 200, audit.specs()) : forbidden();
        if (req.method === 'GET') return send(res, 200, route.endsWith('/status')
          ? { job: audit.status() } : { ...audit.view(audit.status()?.state !== 'running'), canRun: canRun() });
        if (req.method !== 'POST' || route.endsWith('/status')) return forbidden();
        const revision = /^"([a-f0-9]{64})"$/.exec(req.headers['if-match'] ?? '')?.[1];
        if (!revision || !req.headers['idempotency-key']) throw new Problem('invalidRequest');
        const data = await jsonBody(req, 2 * 1024 * 1024);
        const ownerAction = data.action === 'review_docs' || data.action === 'validate_docs' || data.action === 'run' || data.action === 'consolidate' || data.action === 'save_prompt' || data.action === 'resume' || data.action === 'save_analyst';
        const authorized = () => permitted() && !res.destroyed && (!ownerAction || canRun());
        if (!authorized()) return forbidden();
        const result = data.action === 'save_analyst'
          ? await audit.saveAnalyst(revision, data, authorized) : await audit.command(revision, data, authorized);
        if (!authorized()) return forbidden();
        events.publish({ type: 'board' });
        return send(res, 200, { ...result, canRun: canRun() });
      }
      const agentAccess = /^\/v1\/agents\/access(?:\/([\w-]+))?$/.exec(route);
      if (route === '/v1/agents/models') {
        const permitted = () => !ownerRequest && active() && !closing && (!print || printAccess());
        if (!permitted() || !['GET', 'POST'].includes(req.method ?? '')) return forbidden();
        let change;
        if (req.method === 'POST') {
          const revision = /^"([a-f0-9]{64})"$/.exec(req.headers['if-match'] ?? '')?.[1];
          const data = await jsonBody(req);
          if (!permitted() || res.destroyed) return forbidden();
          if (!revision || Object.keys(data).length !== 2) throw new Problem('invalidRequest');
          change = { runner: data.runner, model: data.model, revision };
        }
        const models = await discover(activeProject(), change, () => permitted() && !res.destroyed);
        if (!permitted() || res.destroyed) return forbidden();
        print?.rememberModels(models);
        return send(res, 200, models);
      }
      if (route === '/v1/agents' || agentAccess) {
        if (agentAccess && !printAccess()) return forbidden();
        const permitted = () => !ownerRequest && active() && !closing && (!print || printAccess());
        if (!permitted()) return forbidden();
        if (req.method === 'GET') return send(res, 200, agentAccess ? print!.projectAccess(agentAccess[1]) : print ? print.editor() : projectAgents(db, activeProject()));
        if (req.method !== 'POST') return forbidden();
        const id = req.headers['idempotency-key'];
        const revision = /^"([a-f0-9]{64})"$/.exec(req.headers['if-match'] ?? '')?.[1];
        if (!revision || typeof id !== 'string' || !/^[\w-]{1,128}$/.test(id)) throw new Problem('invalidRequest');
        const body = await jsonBody(req);
        if (!permitted() || res.destroyed) return forbidden();
        const command = { id, revision, body };
        const result = agentAccess ? print!.projectAccess(agentAccess[1], command) : print ? print.editor(command) : projectAgents(db, activeProject(), command);
        events.publish({ type: 'board' });
        return send(res, 200, result);
      }
      if (printTicket && !printAccess()) return forbidden();
      if (printTicket && print && req.method === 'GET') {
        return send(res, 200, printRoute?.[2] ? print.commit(printTicket, printRoute[2]) : print.view(printTicket));
      }
      if (printRoute?.[2]) return forbidden();
      if (print && req.method === 'POST' && !ownerRequest
          && (!printAccess() || (!printTicket && !abandonId && route !== '/v1/tickets' && route !== '/v1/backlog'))) return forbidden();
      if (req.method === 'GET' && route === '/v1/events') return events.subscribe(res, active);
      const eventTicket = /^\/v1\/tickets\/([\w-]+)\/events(?:\?after=\d+)?$/.exec(route)?.[1];
      if (req.method === 'GET' && eventTicket) {
        const current = activeProject();
        // Initial connection and reconnect always replace the cursor with one consistent snapshot.
        const initial = thread(db, current, eventTicket, owner.id).snapshot;
        return events.subscribe(res, active, eventTicket, initial);
      }
      if (req.method === 'GET' && route === '/v1/status') return send(res, 200, snapshot);
      const query = req.method === 'GET' && traceRoute(route);
      if (query) {
        const result = await readTrace(query);
        if (!active()) return forbidden();
        if (query.kind === 'specHistory' && print && printAccess()) return send(res, 200, print.history(result));
        return send(res, 200, result);
      }
      if (req.method === 'GET' && route === '/v1/workflow/publish') {
        return send(res, 200, previewPublication(db, activeProject()));
      }
      if (req.method === 'GET' && route === '/v1/workflow') {
        return send(res, 200, workflowEditor(db, activeProject()));
      }
      if (req.method === 'GET' && route === '/v1/backlog/selection') {
        const current = activeProject();
        recoverPlan(db, current);
        return send(res, 200, await nextCheck(current, { ...snapshot.worker, root: owner.root }, backlog(current), run));
      }
      const assignee = /^\/v1\/backlog\?assignee=(me|unassigned)$/.exec(route)?.[1];
      if (req.method === 'GET' && (assignee || route === '/v1/backlog' || route === '/v1/board')) {
        const current = activeProject();
        recoverPlan(db, current);
        if (route === '/v1/backlog') return send(res, 200, backlog(current));
        if (assignee) return send(res, 200, assignments(db, current, offline).filter(backlog(current), assignee));
        const snapshot = board(current);
        if (ownerRequest) return send(res, 200, snapshot);
        const { identity, projectTicket } = assignments(db, current, offline);
        if (print) for (const card of snapshot.tickets) if (print.faults.has(card.id)) card.status = 'blocked';
        const job = audit.status();
        const analysis = job && { state: job.state, done: job.done, total: job.total, phase: job.phase, skipped: job.skipped, outline: job.outline, comparisons: job.comparisons, consolidation: job.consolidation };
        return send(res, 200, { ...snapshot, identity, analysis, sandbox_ready: !!sandbox.current(), discovery_ready: audit.configured(), allow_spec: viewers.active(req.headers.authorization, true),
          ...(print?.activity && { print_agents: 'codex', ...(printAccess() && { print_activity: Object.fromEntries(print.activity) }) }),
          ...(print && { print_lab: true, print_access: printAccess(), print_faults: Object.fromEntries(print.faults) }),
          tickets: snapshot.tickets.map(projectTicket),
          inbox: decisionInbox(db, current, owner, snapshot, turns.list, Date.now(), !!print) });
      }
      const context = /^\/v1\/tickets\/([\w-]+)\/context$/.exec(route)?.[1];
      if (context && req.method === 'GET') return send(res, 200, ticketContext(activeProject(), context, owner, turns.list(activeProject(), context)));
      const files = /^\/v1\/tickets\/([\w-]+)\/artifacts$/.exec(route)?.[1];
      if (files && req.method === 'GET') return send(res, 200, attachments(db, activeProject(), owner, files).list());
      const media = /^\/v1\/artifacts\/([\w-]+)\/content\?ticket=([\w-]+)(&download=1)?$/.exec(route);
      if (media && req.method === 'GET') {
        return serveAttachment(attachments(db, activeProject(), owner, media[2]!), media[1]!, !!media[3], req.headers.range, res);
      }
      const observations = /^\/v1\/tickets\/([\w-]+)\/findings$/.exec(route)?.[1];
      if (observations && req.method === 'GET') {
        const current = activeProject();
        return send(res, 200, findings(current, observations, thread(db, current, observations, owner.id).confirmed()));
      }
      const change = /^\/v1\/tickets\/([\w-]+)\/changes(\/preview)?$/.exec(route);
      if (change && !change[2] && req.method === 'GET') return send(res, 200, changes(db, activeProject(), change[1]!, owner.id));
      const selection = /^\/v1\/tickets\/([\w-]+)\/selection$/.exec(route)?.[1];
      if (selection && req.method === 'GET') return send(res, 200, selectionView(db, activeProject(), owner.root, selection));
      const reviewTicket = /^\/v1\/tickets\/([\w-]+)\/pr-review$/.exec(route)?.[1];
      if (reviewTicket && req.method === 'GET') return send(res, 200, await review(activeProject(), reviewTicket));
      const draft = /^\/v1\/tickets\/([\w-]+)\/draft-pr$/.exec(route)?.[1];
      if (draft) {
        if (!ownerRequest || (req.method !== 'GET' && req.method !== 'POST')) return forbidden();
        if (offline) throw new Problem('unverifiedTarget');
        let grant;
        if (req.method === 'POST') {
          grant = /^"([a-f0-9]{64})"$/.exec(req.headers['if-match'] ?? '')?.[1];
          if (!grant || grant !== req.headers['idempotency-key'] || Object.keys(await jsonBody(req)).length) {
            throw new Problem('invalidRequest');
          }
        }
        if (closing) throw new Problem('notRunning');
        const result = draftRequest(activeProject(), draft, grant);
        running.add(result);
        try {
          const receipt = await result;
          if (grant) events.publish({ type: 'board' });
          return send(res, 200, receipt);
        } finally { running.delete(result); }
      }
      const turnRoute = /^\/v1\/tickets\/([\w-]+)\/turns(?:\/(preview|run-[\w-]+\/cancel))?$/.exec(route);
      if (turnRoute) {
        const id = turnRoute[1]!;
        const operation = turnRoute[2];
        const current = activeProject();
        if (!operation && req.method === 'GET') return send(res, 200, turns.list(current, id));
        const discussion = !ownerRequest && !operation?.endsWith('/cancel');
        const canDiscuss = () => viewers.active(req.headers.authorization, true);
        if (req.method !== 'POST' || (discussion && !canDiscuss())) return forbidden();
        const data = await jsonBody(req);
        if (discussion && (!canDiscuss() || (data.discussion !== 'start' && typeof data.advice !== 'string') || Object.keys(data).length !== 1)) {
          return forbidden();
        }
        if (closing) throw new Problem('notRunning');
        const revision = /^"([a-f0-9]{64})"$/.exec(req.headers['if-match'] ?? '')?.[1];
        if (operation !== 'preview' && (!revision || !req.headers['idempotency-key'])) throw new Problem('invalidRequest');
        if (operation?.endsWith('/cancel')) {
          if (Object.keys(data).length) throw new Problem('invalidRequest');
          return send(res, 200, turns.cancel(current, id, operation.split('/')[0]!, revision!));
        }
        if (typeof data.advice === 'string') {
          if (Object.keys(data).length !== 1 || (!operation && req.headers['idempotency-key'] !== revision)) throw new Problem('invalidRequest');
          return send(res, operation ? 200 : 202, turns.ask(current, id, data.advice, operation ? undefined : revision, 'advice'));
        }
        const { discussion: action, observations } = data;
        const mode = action === 'start' || action === 'recover' || action === 'revise' ? action : 'review';
        const input = typeof data.text === 'string' ? data.text : undefined;
        if (observations !== undefined && (typeof input !== 'string' || !Array.isArray(observations)
            || !observations.every(id => typeof id === 'string' && validId(id)))) throw new Problem('invalidFinding');
        if ((mode === 'review') !== (input !== undefined) || Object.keys(data).length !== (observations ? 2 : 1)
            || (!operation && req.headers['idempotency-key'] !== revision)) throw new Problem('invalidRequest');
        return send(res, operation ? 200 : 202, turns.ask(current, id, input, operation ? undefined : revision,
          discussion ? 'viewer' : mode, observations));
      }
      const action = /^\/v1\/tickets\/([\w-]+)\/runs$/.exec(route)?.[1];
      if (action && (req.method === 'GET' || req.method === 'POST')) {
        if (!ownerRequest) return forbidden();
        let grant;
        if (req.method === 'POST') {
          grant = /^"([a-f0-9]{64})"$/.exec(req.headers['if-match'] ?? '')?.[1];
          if (!grant || grant !== req.headers['idempotency-key'] || Object.keys(await jsonBody(req)).length) {
            throw new Problem('invalidRequest');
          }
        }
        if (closing) throw new Problem('notRunning');
        const result = run(activeProject(), action, grant);
        running.add(result);
        try { return send(res, 200, await result); }
        finally { running.delete(result); schedule(); }
      }
      const revisionTicket = /^\/v1\/tickets\/([\w-]+)\/workflow-migration$/.exec(route)?.[1];
      if (revisionTicket && req.method === 'GET') return send(res, 200, migrationPlan(db, activeProject(), revisionTicket, manual));
      const migration = /^\/v1\/tickets\/([\w-]+)\/migration$/.exec(route)?.[1];
      if (migration && req.method === 'GET') return send(res, 200, migrationView(activeProject(), migration, manual));
      const terminalPreview = /^\/v1\/tickets\/([\w-]+)\/takeover\/preview$/.exec(route)?.[1];
      if (terminalPreview && req.method === 'GET') return send(res, 200, manual.preview(activeProject(), terminalPreview));
      const takeover = /^\/v1\/tickets\/([\w-]+)\/takeover$/.exec(route)?.[1];
      if (takeover && req.method === 'GET') return send(res, 200, manual.view(activeProject(), takeover));
      const proposal = /^\/v1\/tickets\/([\w-]+)\/transition-requests$/.exec(route)?.[1];
      if (proposal && req.method === 'GET') {
        const current = activeProject();
        return send(res, 200, transitionView(db, current, owner, proposal, thread(db, current, proposal, owner.id), turns.list));
      }
      const spec = /^\/v1\/tickets\/([\w-]+)\/specification$/.exec(route)?.[1];
      if (spec && req.method === 'GET') {
        const current = activeProject();
        const timeline = thread(db, current, spec, owner.id);
        return send(res, 200, specification(db, current, spec, owner, timeline, turns.list(current, spec)));
      }
      const conversation = /^\/v1\/tickets\/([\w-]+)\/messages$/.exec(route)?.[1];
      if (conversation && req.method === 'GET') {
        const current = activeProject();
        return send(res, 200, thread(db, current, conversation, owner.id).snapshot);
      }
      if (req.method === 'POST' && (route.startsWith('/v1/tickets') || route === '/v1/workflow/drafts'
        || route === '/v1/workflow/validate' || route === '/v1/workflow/publish' || route === '/v1/identity' || route === '/v1/backlog')) {
        const key = req.headers['idempotency-key'];
        const revision = /^"([a-f0-9]{64})"$/.exec(req.headers['if-match'] ?? '')?.[1];
        if (!revision || typeof key !== 'string' || !/^[\w-]{1,128}$/.test(key)) throw new Problem('invalidRequest');
        if (files) {
          const { file, reply } = await receiveAttachment(req, limits(activeProject()).max_file_bytes);
          if (!active() || closing || res.destroyed) return forbidden();
          const saved = attachments(db, activeProject(), owner, files).put(
            ownerRequest ? cliAuthor : viewerAuthor, key, revision, file, reply);
          send(res, 201, saved.item);
          if (saved.added) {
            events.publish({ type: 'message', message: saved.message, state: saved.state }, files);
            events.publish({ type: 'board' });
          }
          return;
        }
        if (route === '/v1/workflow/validate') {
          // A quoted JSON file may double in size when escaped for transport.
          const input = await jsonBody(req, 256 * 1024 + 16);
          if (!active() || closing) return forbidden();
          return send(res, 200, openGraph(db, activeProject(), revision, input));
        }
        const data = await jsonBody(req);
        if (printTicket && print) {
          if (!printAccess() || closing || res.destroyed) return forbidden();
          const command = print.command(printTicket, key, revision, data);
          running.add(command);
          try {
            const result = await command;
            return printAccess() ? send(res, 200, result) : forbidden();
          } finally { running.delete(command); }
        }
        if (print && route === '/v1/tickets' && (!printAccess() || closing || !standardType(data.type)
            || data.remote !== undefined || data.branch !== 'main')) return forbidden();
        const current = activeProject();
        if (abandonId) {
          if (ownerRequest || !active() || closing || res.destroyed || (print && !printAccess())) return forbidden();
          if (typeof data.reason !== 'string' || !data.reason.trim() || data.reason.length > 1000 || sensitive(data.reason) ||
              Object.keys(data).length !== 1) throw new Problem('invalidRequest');
          const reason = data.reason.trim();
          const saved = withTicketLock(owner.root, abandonId, () => {
            const timeline = thread(db, current, abandonId, owner.id);
            return timeline.abandon(key, revision, reason, () => {
              if (print) print.verifyAbandon(abandonId);
              else {
                const ticket = readTicket(current, abandonId);
                if (ticket.workflow_snapshot) {
                  const flow = pinnedWorkflow(current, ticket);
                  const stage = flow.stages.find(s => s.id === ticket.stage);
                  if (!stage || stage.mode === 'terminal' || (ticket.visit_id && ['fix', 'validation'].includes(stage.id))
                      || !flow.stages.some(s => s.id === 'abandoned' && s.mode === 'terminal' && s.resolution === 'abandoned')) {
                    throw new Problem('ticketAbandonStage');
                  }
                }
              }
              if (turns.list(current, abandonId).some(turn => ['running', 'cancelling', 'uncertain'].includes(turn.status))
                  || db.prepare("SELECT 1 FROM action_runs WHERE result IS NULL AND (scope = ? OR json_extract(request, '$.events[0].ticket') = ?)").get(checkScope(current, owner.id, abandonId), abandonId)) {
                throw new Problem('ticketAbandonBusy');
              }
            });
          });
          const timeline = thread(db, current, abandonId, owner.id);
          events.publish({ type: 'message', message: saved, state: timeline.state() }, abandonId);
          events.publish({ type: 'board' });
          return send(res, 200, saved);
        }
        const attach = /^\/v1\/tickets\/([\w-]+)\/takeover\/attach$/.exec(route)?.[1];
        if (attach) {
          if (!ownerRequest || closing || res.destroyed) return forbidden();
          const control = new AbortController();
          res.once('close', () => control.abort());
          const result = manual.attach(current, attach, revision, data, control.signal);
          running.add(result);
          try { return send(res, 200, await result); }
          finally { running.delete(result); }
        }
        const switching = migration ?? revisionTicket;
        if (switching) {
          if (ownerRequest || !active() || closing) return forbidden();
          const timeline = thread(db, current, switching, owner.id);
          const apply = migration ? migrate : migrateWorkflow;
          const saved = apply(db, current, owner.root, switching, manual, timeline, key, revision, data);
          send(res, 200, saved);
          if (saved.sequence > timeline.snapshot.messages.length) {
            events.publish({ type: 'message', message: saved, state: timeline.state() }, switching);
            events.publish({ type: 'board' });
          }
          return;
        }
        if (takeover) {
          if (ownerRequest || !active() || closing) return forbidden();
          const receipt = manual.command(current, takeover, key, revision, data);
          events.publish({ type: 'ownership' }, takeover);
          if (receipt.action === 'resume') schedule();
          return send(res, 200, receipt);
        }
        if (change) {
          if (!active() || closing) return forbidden();
          if (change[2]) {
            const confirmed = data.prototype === undefined ? undefined : thread(db, current, change[1]!, owner.id).confirmed();
            const plan = previewChange(current, change[1]!, data, confirmed);
            if ((plan.prototype?.parent?.sha256 ?? plan.base.sha256) !== revision) throw new Problem('staleChange');
            return send(res, 200, plan);
          }
          const result = changeCommand(db, current, change[1]!, owner.id, ownerRequest ? cliAuthor : viewerAuthor, key, revision, data);
          events.publish({ type: 'board' });
          return send(res, 200, result);
        }
        if (selection) {
          if (!active() || closing) return forbidden();
          const result = selectionCommand(db, current, owner.root, selection, ownerRequest ? cliAuthor : viewerAuthor,
            key, revision, data, offline, () => active() && !closing);
          running.add(result);
          try {
            const receipt = await result;
            events.publish({ type: 'board' });
            return active() ? send(res, 200, receipt) : forbidden();
          } finally { running.delete(result); }
        }
        if (proposal) {
          if (!active() || closing) return forbidden();
          const timeline = thread(db, current, proposal, owner.id);
          const saved = proposeTransition(db, current, owner, proposal, timeline, turns.list,
            ownerRequest ? cliAuthor : viewerAuthor, key, revision, data);
          send(res, 200, saved);
          if (saved.sequence > timeline.snapshot.messages.length) {
            events.publish({ type: 'message', message: saved, state: timeline.state() }, proposal);
            if (saved.transition?.outcome === 'applied' || saved.transition?.code === 'transitionLimit') events.publish({ type: 'board' });
          }
          return;
        }
        const readPull = /^\/v1\/tickets\/([\w-]+)\/pr-review\/refresh$/.exec(route)?.[1];
        if (readPull) {
          if (!active() || closing) return forbidden();
          if (Object.keys(data).length) throw new Problem('invalidRequest');
          const result = review(current, readPull, { key, revision });
          running.add(result);
          try {
            const observation = await result;
            return active() ? send(res, 200, observation) : forbidden();
          } finally { running.delete(result); }
        }
        const refresh = /^\/v1\/tickets\/([\w-]+)\/assignments\/refresh$/.exec(route)?.[1];
        if (refresh) {
          if (ownerRequest || !viewers.active(req.headers.authorization)) return forbidden();
          if (Object.keys(data).length || closing) throw new Problem('invalidRequest');
          const result = refreshAssignments(db, current, offline, refresh, key, revision);
          running.add(result);
          try { return send(res, 200, await result); }
          finally { running.delete(result); events.publish({ type: 'board' }); }
        }
        if (route === '/v1/identity') {
          if (ownerRequest || !viewers.active(req.headers.authorization)) return forbidden();
          const result = selectIdentity(db, current, key, revision, data);
          events.publish({ type: 'board' });
          return send(res, 200, result);
        }
        if (route === '/v1/backlog') {
          if (print && (!printAccess() || closing || res.destroyed || data.action !== 'create_version')) return forbidden();
          const result = planCommand(db, current, ownerRequest ? cliAuthor : viewerAuthor, key, revision, data);
          if ('current' in result) return send(res, 409, result);
          events.publish({ type: 'board' });
          return send(res, 200, result);
        }
        if (route === '/v1/workflow/publish') {
          if (ownerRequest || !active() || closing) return forbidden();
          const published = publishWorkflow(db, current, key, revision, data);
          events.publish({ type: 'board' });
          return send(res, 200, published);
        }
        if (route === '/v1/workflow/drafts') {
          return send(res, 200, workflowEditor(db, current, { id: key, revision, body: data }));
        }
        const epic = /^\/v1\/tickets\/([\w-]+)\/epic-plan$/.exec(route)?.[1];
        if (epic) {
          if (ownerRequest || !active() || closing || res.destroyed) return forbidden();
          const handoff = data.action === 'reviewEpic';
          if (Object.keys(data).some(field => field !== 'children' && field !== 'color' && !(handoff && field === 'action'))) {
            throw new Problem('invalidRequest');
          }
          const result = handoff
            ? reviewEpic(db, current, epic, key, revision, data.children, data.color, () => {
              const timeline = thread(db, current, epic, owner.id);
              const { latest, gate } = specification(db, current, epic, owner, timeline, turns.list(current, epic));
              if (gate !== 'awaiting_approval' || !latest.epic || latest.revision !== revision) throw new Problem('reviewChanged');
              const workflow = pinnedWorkflow(current, loadTicket(current, epic).ticket);
              if (!workflow.stages.some(s => s.id === 'spec' && s.transitions.approved === 'design') ||
                  !workflow.stages.some(s => s.id === 'design' && s.mode === 'manual')) throw new Problem('workflowSnapshot');
              return timeline.snapshot.revision;
            })
            : withTicketLock(owner.root, epic, () => approveEpic(db, current, epic, key, revision, data.children, data.color, () => {
              const { ticket } = loadTicket(current, epic);
              if (ticket.selected_worker !== owner.id || !ticket.epic_architecture) throw new Problem('reviewChanged');
              return { ticketRevision: revision, proposal: revision, architecture: ticket.epic_architecture };
            }));
          events.publish({ type: 'board' });
          return send(res, 200, result);
        }
        const approval = /^\/v1\/tickets\/([\w-]+)\/specification\/approve$/.exec(route)?.[1];
        if (approval) {
          if (ownerRequest || !viewers.active(req.headers.authorization)) return forbidden();
          const timeline = thread(db, current, approval, owner.id);
          const saved = approveSpecification(db, current, approval, owner, timeline, turns.list(current, approval),
            data, key, revision);
          send(res, 201, saved);
          if (saved.sequence > timeline.snapshot.messages.length) {
            events.publish({ type: 'message', message: saved, state: timeline.state() }, approval);
            events.publish({ type: 'board' });
          }
          return;
        }
        if (conversation) {
          const author = ownerRequest ? cliAuthor : viewerAuthor;
          const timeline = thread(db, current, conversation, owner.id, owner.root);
          const saved = timeline.append(author, data, key, revision);
          res.setHeader('X-Dotvibe-Received-Ns', String(received));
          send(res, 201, saved);
          if (saved.sequence > timeline.snapshot.messages.length) {
            events.publish({ type: 'message', message: saved, state: timeline.state() }, conversation);
            if (['question', 'answer', 'correction'].includes(saved.kind)) events.publish({ type: 'board' });
            if (saved.kind === 'answer') schedule();
          }
          return;
        }
        const result = boardCommand(db, current, owner.root, offline, route, key, revision, data);
        events.publish({ type: 'board' });
        return send(res, route === '/v1/tickets' ? 201 : 200, result);
      }
      const ticket = /^\/v1\/tickets\/([\w-]+)$/.exec(req.url ?? '')?.[1];
      if (req.method === 'GET' && ticket) {
        const current = activeProject();
        return send(res, 200, readTicket(current, ticket));
      }
      if (req.method === 'POST' && (route === '/v1/stop' || route === '/v1/view' || route === '/v1/view/spec' || (print && (route === '/v1/view/print' || route === '/v1/stop/print')))) {
        if (!ownerRequest) return forbidden();
        if (req.headers['if-match'] !== '"' + instance + '"' || !req.headers['idempotency-key']) {
          return send(res, 409, { code: 'staleInstance' });
        }
        if (route.startsWith('/v1/view')) return send(res, 200, { url: viewers.link(snapshot.url, route === '/v1/view/print' ? 'print' : route === '/v1/view/spec') });
        res.once('finish', stop);
        return send(res, 200, { stopped: true });
      }
      send(res, 404, { code: 'notFound' });
    } catch (error) {
      if (res.headersSent) { res.end(); return; }
      const problem = error instanceof Problem ? error : new Problem('storage');
      const status = attachmentStatus[problem.code];
      if (status) return send(res, status, { code: problem.code, message: problem.message });
      const badInput = ['invalidRevision', 'invalidRequest', 'invalidMessage', 'invalidTask', 'invalidTitle', 'invalidVersion', 'targetReason', 'missingReason'].includes(problem.code);
      send(res, ['missingTicket', 'missingTrace', 'missingTest', 'missingResult', 'missingSpec'].includes(problem.code) ? 404 : badInput ? 400 : 409, { code: problem.code, message: problem.message });
    }
  });
  let closing = false;
  function stop() {
    if (closing) return;
    closing = true;
    manual.stop();
    server.close(async () => {
      await Promise.allSettled([...running, turns.close(), print?.close(), audit.close()]);
      try {
        unlinkSync(file);
      } finally {
        db.close();
        lock.close();
      }
    });
    server.closeAllConnections();
  }
  try {
    server.listen(0, host);
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Problem('notRunning');
    const { port } = address;
    snapshot.url = 'http://' + host + ':' + port;
    writeAtomic(file, JSON.stringify({ port, token, instance }) + '\n');
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    print?.resume();
    schedule();
    return snapshot;
  } catch {
    server.close();
    db.close();
    lock.close();
    throw new Problem('listenFailed');
  }
}

function connection(home: string) {
  try {
    const file = join(workerPaths(home).runtime, 'daemon.json');
    if (!exists(file, 'file')) throw new Problem('notRunning');
    const { port, token, instance }: Instance = JSON.parse(readFileSync(file, 'utf8'));
    if (!Number.isInteger(port) || port < 1 || port > 65535 || !/^[\w-]{43}$/.test(token)) {
      throw new Problem('notRunning');
    }
    return { base: 'http://' + host + ':' + port + '/v1/', instance, token };
  } catch {
    throw new Problem('notRunning');
  }
}

export async function control(home: string, action: 'status' | 'stop' | 'stop/print' | 'view' | 'view/spec' | 'view/print') {
  const { base, token, instance } = connection(home);
  try {
    const result = await fetch(base + action, {
      method: action === 'status' ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
      headers: { authorization: 'Bearer ' + token, 'if-match': '"' + instance + '"', 'idempotency-key': randomUUID() }
    });
    if (result.ok) return await result.json();
  } catch {
    // A previous instance might have stopped abruptly. Never trust cached success.
  }
  throw new Problem('notRunning');
}

type Inventory = ReturnType<ReturnType<typeof attachments>['list']>;
type AttachmentRequest = { type: 'add'; file: ReturnType<typeof inspected>; key: string; message?: string }
  | { type: 'list' } | { type: 'read'; id: string };

export async function attachmentRequest(home: string, project: Project, ticket: string, command: AttachmentRequest, offline: boolean) {
  if (!validId(ticket) || (command.type === 'read' && !validId(command.id))) throw new Problem('invalidId');
  if (offline) {
    const { db, lock, owner } = await runtime(project, home);
    try {
      const store = attachments(db, project, owner, ticket);
      if (command.type === 'list') return store.list();
      if (command.type === 'read') return store.content(command.id);
      return store.put(cliAuthor, command.key, store.revision, command.file, command.message).item;
    } finally { db.close(); lock.close(); }
  }
  const client = await projectClient(home, project, '');
  const route = 'tickets/' + ticket + '/artifacts';
  if (command.type === 'list') return await client(route) as Inventory;
  if (command.type === 'add') {
    const { revision } = await client('tickets/' + ticket + '/messages');
    const { format, bytes, sha256 } = command.file;
    const result = await client.binary(route, {
      method: 'POST', headers: {
        'content-type': formats[format], 'x-dotvibe-format': format, 'x-dotvibe-sha256': sha256,
        'if-match': '"' + revision + '"', 'idempotency-key': command.key,
        ...(command.message !== undefined && { 'x-dotvibe-message': command.message })
      }, body: new Uint8Array(bytes)
    });
    return await result.json() as Attachment;
  }
  const inventory = await client(route) as Inventory;
  const item = inventory.artifacts.find(a => a.id === command.id);
  if (!item) throw new Problem('artifactDenied');
  const result = await client.binary('artifacts/' + command.id + '/content?ticket=' + ticket + '&download=1');
  const format = formatFor(item.media_type);
  if (!format || result.headers.get('x-dotvibe-sha256') !== item.sha256
      || Number(result.headers.get('content-length')) !== item.size_bytes) throw new Problem('artifactDigest');
  return { item, ...inspected(Buffer.from(await result.arrayBuffer()), format, item.sha256) };
}

export async function conversation(home: string, project: Project, ticket: string,
  body?: Record<string, unknown>, key: string = randomUUID(), offline = false) {
  if (!/^[\w-]{1,128}$/.test(key)) throw new Problem('invalidRequest');
  readTicket(project, ticket);
  if (offline) {
    const { db, lock, owner } = await runtime(project, home);
    try {
      const current = thread(db, project, ticket, owner.id, owner.root);
      return body ? current.append(cliAuthor, body, key, current.snapshot.revision) : current.snapshot;
    } finally {
      db.close();
      lock.close();
    }
  }
  const call = await projectClient(home, project, key, body);
  const route = 'tickets/' + ticket + '/messages';
  const snapshot = await call(route);
  return body ? call(route, snapshot.revision) : snapshot;
}

export async function graphRequest(home: string, project: Project, revision?: string, graph?: Record<string, unknown>, key: string = randomUUID()) {
  if (!/^[\w-]{1,128}$/.test(key) || (graph && (!revision || !/^[a-f0-9]{64}$/.test(revision)))) {
    throw new Problem('invalidRequest');
  }
  const client = await projectClient(home, project, key, graph ? { kind: 'graph', graph } : undefined);
  const state = await client(graph ? 'workflow/drafts' : 'workflow', revision) as ReturnType<typeof workflowEditor>;
  return { graph: state.graph, revision: state.revision, has_draft: state.has_draft, conflict: state.conflict };
}

export async function revisionPreview(home: string, project: Project, ticket: string) {
  readTicket(project, ticket);
  const client = await projectClient(home, project, randomUUID());
  return await client('tickets/' + ticket + '/workflow-migration') as ReturnType<typeof migrationPlan>;
}

export async function migrationPreview(home: string, project: Project, ticket: string) {
  readTicket(project, ticket);
  const client = await projectClient(home, project, randomUUID());
  return await client('tickets/' + ticket + '/migration') as ReturnType<typeof migrationView>;
}

export async function takeoverView(home: string, project: Project, ticket: string) {
  readTicket(project, ticket);
  const client = await projectClient(home, project, randomUUID());
  return await client('tickets/' + ticket + '/takeover') as ReturnType<ReturnType<typeof takeovers>['view']>;
}

export async function attachTerminal(home: string, project: Project, ticket: string, run: string) {
  if (!process.stdin.isTTY || !process.stdout.isTTY || !/^run-[\w-]+$/.test(run)) throw new Problem('terminalRequired');
  const current = await takeoverView(home, project, ticket);
  if (current.phase !== 'connecting' || current.run_id !== run) throw new Problem('takeoverUnavailable');
  const client = await projectClient(home, project, randomUUID(), { run, pid: process.pid }, 8 * 60 * 60 * 1000);
  await client('tickets/' + ticket + '/takeover/attach', current.revision);
}

export async function transitionRequest(home: string, project: Project, ticket: string,
  body?: Record<string, unknown>, key: string = randomUUID()) {
  readTicket(project, ticket);
  if (!/^[\w-]{1,128}$/.test(key)) throw new Problem('invalidRequest');
  const route = 'tickets/' + ticket + '/transition-requests';
  const client = await projectClient(home, project, key, body);
  const view = await client(route);
  return body ? client(route, view.revision) : view;
}

export async function findingRequest(home: string, project: Project, ticket: string): Promise<ReturnType<typeof findings>> {
  readTicket(project, ticket);
  const client = await projectClient(home, project, '');
  return client('tickets/' + ticket + '/findings');
}

export async function documentationRequest(home: string, project: Project, ticket: string, revision?: string,
  body?: Record<string, unknown>, key: string = revision ?? randomUUID(), preview = false) {
  readTicket(project, ticket);
  if (!/^[\w-]{1,128}$/.test(key) || (body && (!revision || !/^[a-f0-9]{64}$/.test(revision)))) {
    throw new Problem('invalidRequest');
  }
  const client = await projectClient(home, project, key, body);
  return client('tickets/' + ticket + '/changes' + (preview ? '/preview' : ''), revision);
}

export async function selectionRequest(home: string, project: Project, ticket: string, revision?: string,
  body?: Record<string, unknown>, key: string = randomUUID()) {
  readTicket(project, ticket);
  if (!/^[\w-]{1,128}$/.test(key) || (body && (!revision || !/^[a-f0-9]{64}$/.test(revision)))) {
    throw new Problem('invalidRequest');
  }
  const client = await projectClient(home, project, key, body, 60000);
  return client('tickets/' + ticket + '/selection', revision);
}

export async function reviewRequest(home: string, project: Project, ticket: string, refresh = false): Promise<PullReview> {
  readTicket(project, ticket);
  const route = 'tickets/' + ticket + '/pr-review';
  const client = await projectClient(home, project, randomUUID(), {}, 15000);
  const view = await client(route);
  return refresh ? client(route + '/refresh', view.revision) : view;
}

export async function draftRequest(home: string, project: Project, ticket: string, grant?: string) {
  readTicket(project, ticket);
  if (grant !== undefined && !/^[a-f0-9]{64}$/.test(grant)) throw new Problem('invalidRequest');
  const call = await projectClient(home, project, grant ?? '', {}, 130000);
  return call('tickets/' + ticket + '/draft-pr', grant);
}

export async function actionRequest(home: string, project: Project, ticket: string, grant?: string) {
  if (grant !== undefined && !/^[a-f0-9]{64}$/.test(grant)) throw new Problem('invalidRequest');
  const call = await projectClient(home, project, grant ?? '', {}, 65000);
  return call('tickets/' + ticket + '/runs', grant);
}

export async function turnCommand(home: string, project: Project, ticket: string, action: string,
  text?: string, grant?: string, run?: string, observations?: string[]) {
  readTicket(project, ticket);
  if (grant !== undefined && !/^[a-f0-9]{64}$/.test(grant)) throw new Problem('invalidRequest');
  const route = 'tickets/' + ticket + '/turns';
  const body = action === 'recover' || action === 'revise' ? { discussion: action }
    : action === 'discuss' ? { discussion: 'start' } : text === undefined ? {} : { text, observations };
  const client = await projectClient(home, project, grant ?? randomUUID(), body);
  if (['ask', 'discuss', 'recover', 'revise'].includes(action)) {
    return grant ? client(route, grant) : client(route + '/preview', undefined, true);
  }
  const runs: Turn[] = await client(route);
  if (action === 'runs') return runs;
  const item = runs.find(r => r.run_id === run);
  if (!item) throw new Problem('unknownTurn');
  return client(route + '/' + item.run_id + '/cancel', item.revision);
}

async function projectClient(home: string, project: Project, key: string, body?: Record<string, unknown>, timeout = 10000) {
  const { token, base } = connection(home);
  const headers = { authorization: 'Bearer ' + token };
  async function call(path: string, revision?: string, preview = false) {
    const post = !!revision || preview;
    const result = await fetch(base + path, {
      method: post ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(timeout),
      headers: post ? { ...headers, 'content-type': 'application/json',
        ...(revision ? { 'if-match': '"' + revision + '"', 'idempotency-key': key } : {}) } : headers,
      body: post ? JSON.stringify(body) : undefined
    }).catch(() => { throw new Problem('notRunning'); });
    const data = await result.json();
    if (!result.ok) throw new Problem(data.code ?? 'notRunning');
    return data;
  }
  const { paths } = (await call('status')).worker;
  if (paths.repository !== project.repo || paths.knowledge !== project.knowledge) throw new Problem('projectMismatch');
  async function binary(path: string, options: { method?: string; headers?: Record<string, string>; body?: Uint8Array<ArrayBuffer> } = {}) {
    const result = await fetch(base + path, { ...options, redirect: 'error', signal: AbortSignal.timeout(timeout),
      headers: { ...headers, ...options.headers } }).catch(() => { throw new Problem('notRunning'); });
    if (!result.ok) throw new Problem((await result.json()).code ?? 'notRunning');
    return result;
  }
  return Object.assign(call, { binary });
}
