import { checkCandidate, commitDraft, reviewDocuments } from './document-review.js';
import { technical as design } from './documentation.js';
import { sandboxSettings } from './sandbox.js';
import { commitGuide, documentationGuide } from './commit-guide.js';
import { analysisBrief, outlinePrompts } from './audit-prompt.js';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { parse, stringify } from 'yaml';
import { supportsEffort, type Effort } from './agent-options.js';
import { analyze, defaultBrief, newJob, pinnedPrompts, previewDraft, savedFindings, verifyCheckout, type Checkpoint } from './audit.js';
import { browserPath, previewApps } from './audit-browser.js';
import { defaultParts, type AnalystParts } from './audit-prompt.js';
import { digest } from './board.js';
import { inspectCodex, sensitive } from './codex.js';
import { codexProgram } from './codex-process.js';
import { Problem } from './errors.js';
import { git } from './git.js';
import { categories, hasFilters, inventory, type Category, type Inventory } from './inventory.js';
import { languages } from './languages.js';
import { exists, writeAtomic, type Project } from './tickets.js';
import { privateDirectory } from './worker.js';

type Link = { path: string; kind: Category };
type Settings = { modules: string[]; links: Link[]; omit: string[] };
const hash = (value: unknown) => digest(JSON.stringify(value));
function settings(value: unknown): Settings {
  const { modules, links, omit } = (value ?? {}) as Settings;
  const paths = (list: unknown) => {
    if (!Array.isArray(list) || list.some(p => typeof p !== 'string')) throw new Problem('invalidRequest');
    return [...new Set<string>(list)].sort();
  };
  if (!Array.isArray(links) || links.some(l => !l || !categories.includes(l.kind) || typeof l.path !== 'string')
      || new Set(links.map(l => l.path)).size !== links.length) throw new Problem('invalidRequest');
  return { modules: paths(modules), links: links.map(({ path, kind }) => ({ path, kind })), omit: paths(omit ?? []) };
}

// Overview and groups are saved sequentially. A report may be on disk before
// validation, so count only the groups confirmed by the progress checkpoint.
function outlineCounts({job,reports}:Checkpoint) {
  if (!job.structuredOutline || job.phase!=='functional' || !job.consolidation) return;
  const {done,total}=job.consolidation;
  const groups=Object.values(reports).slice(1,done+1);
  if (groups.length!==done) return;
  let children=0;
  for (const group of groups) children+=JSON.parse(group.specifications).length;
  return {main:total,children};
}

export function discovery(db: DatabaseSync, project: Project, home: string, offline: boolean) {
  const sandbox = sandboxSettings(db,project,home);
  const key = hash([project.repo, project.knowledge]);
  const root = join(home, 'audits');
  const file = join(project.knowledge, 'discovery.yaml');
  db.exec('CREATE TABLE IF NOT EXISTS project_discovery (project TEXT PRIMARY KEY, checkpoint TEXT)');
  db.exec('CREATE TABLE IF NOT EXISTS discovery_analysts (project TEXT PRIMARY KEY, model TEXT NOT NULL, effort TEXT)');
  const analyst = () => db.prepare('SELECT model, effort FROM discovery_analysts WHERE project=?').get(key) as { model: string; effort: Effort | null } | undefined;
  const previous = db.prepare('SELECT checkpoint FROM project_discovery WHERE project=?').get(key);
  let current: Checkpoint | undefined = previous && JSON.parse(String(previous.checkpoint));
  function persist() {
    db.prepare('INSERT OR REPLACE INTO project_discovery VALUES (?, ?)').run(key, JSON.stringify(current));
  }
  if (current?.job.reviewing) {
    delete current.job.reviewing;
    current.job.reviewError = new Problem('docsInterrupted').message;
    persist();
  }
  if (current?.job.state === 'running') { current.job.state = 'paused'; persist(); }
  let controller: AbortController | undefined;
  let running: Promise<void> | undefined;
  let cache: Inventory | undefined;
  let selection: string[] | undefined;
  let id = randomBytes(6).toString('hex');
  const agents = join(project.knowledge, 'agents');
  const instructions = join(agents, 'project_init.agent.md');
  function validateBrief(value: unknown) {
    if (typeof value !== 'string' || value.length > 12000 || !value.trim() || value.includes('\0')) throw new Problem('invalidPrompt');
    if (sensitive(value)) throw new Problem('privateInput');
    return value.replaceAll('\r\n', '\n').trimEnd();
  }
  // Keep the brief and phase overrides in one atomic project file. Plain briefs remain valid.
  const header = '---\ndotvibe_analyst: 1\n';
  function validateParts(value: unknown, base = defaultParts): AnalystParts {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Problem('invalidPrompt');
    const parts = { ...base };
    for (const [key, text] of Object.entries(value)) {
      if (!Object.hasOwn(parts, key)) throw new Problem('invalidPrompt');
      parts[key as keyof AnalystParts] = validateBrief(text);
    }
    return parts;
  }
  function readInstructions() {
    const raw = exists(agents, 'directory') && exists(instructions, 'file')
      ? readFileSync(instructions, 'utf8').replaceAll('\r\n', '\n') : defaultBrief;
    if (!raw.startsWith(header)) return { brief: validateBrief(raw), parts: defaultParts };
    const end = raw.indexOf('\n---\n', header.length);
    if (end < 0) throw new Problem('invalidPrompt');
    const overrides = parse(raw.slice(header.length, end), { maxAliasCount: 0 });
    return { brief: validateBrief(raw.slice(end + 5)), parts: validateParts(overrides) };
  }
  function configuration() {
    if (!exists(project.knowledge, 'directory')) throw new Problem('invalidProject');
    if (!exists(file, 'file')) return;
    const value = parse(readFileSync(file, 'utf8'), { maxAliasCount: 0 });
    if (value?.version !== 1) throw new Problem('invalidRequest');
    return settings(value);
  }
  function view(refresh = false) {
    const saved = configuration();
    // Only a local owner gesture may expand analysis to a submodule.
    selection ??= saved?.modules ?? [];
    if (!cache || refresh) cache = inventory(project, selection);
    const modules = cache.modules.filter(m => m.selected).map(m => m.path);
    const plan = { path: join(root, id), branch: 'dotvibe/audit-' + id, target: git(project.repo, ['branch', '--show-current']) || null };
    const prefs = languages(db, project) ?? { chat: 'en', code: 'en' } as const;
    const links = saved?.links ?? [];
    const omit = saved?.omit ?? [];
    const fingerprint = hash([cache, modules, saved, prefs, plan.target]);
    const job = current?.job;
    const profile = analyst();
    if (job?.review?.validated) {
      try { checkCandidate(job); }
      catch { delete job.review.validated; persist(); }
    }
    const upgradeOverview = !!(current && job?.outline && !job.structuredOutline &&
      job.state === 'paused' && job.phase === 'reading' && job.reason && !job.outputs.length &&
      !Object.keys(current.reports).length && pinnedPrompts(current));
    const canConsolidate = !!(job?.state === 'completed' && !job.outline && job.measurements?.candidates && current?.inventory && job.batches);
    const { brief, parts } = readInstructions();
    const savedPaths = canConsolidate ? current!.inventory!.files.filter(f => !f.excluded && f.oid && !sensitive(f.path)).map(f => f.path) : [];
    const omitted = canConsolidate ? current!.inventory!.files.filter(f => f.excluded === 'omitted' && f.oid && !sensitive(f.path)) : [];
    const omittedPaths = omitted.map(f => f.path);
    const omittedTests = omitted.filter(f => f.kind === 'tests').map(f => f.path);
    const browser = !!browserPath();
    const apps = browser ? previewApps(cache.files) : [];
    const savedApps = browser && canConsolidate ? previewApps(current!.inventory!.files) : [];
    return { outlineCounts:current && outlineCounts(current), upgradeOverview, outlineReady: !!sandbox.current(), commitGuide, documentationGuide, apps, savedApps, savedPaths, omittedPaths, omittedTests, brief, parts, defaultBrief, pinned: current && pinnedPrompts(current), canConsolidate, analyst: profile, inventory: cache, modules, links, omit, ...prefs, plan, job, fingerprint, configured: !!saved,
      revision: hash([fingerprint, sandbox.current(), id, job?.branch, job?.state, job?.outputDigest, job?.discussion, job?.review, job?.reviewing, profile, brief, parts, documentationGuide]) };
  }
  async function verifyAnalyst(program: ReturnType<typeof codexProgram>, model: string, effort?: Effort | null) {
    const option = (await inspectCodex(program)).options.find(entry => entry.model === model && entry.allowed);
    if (!option) throw new Problem('modelUnavailable');
    if (effort && !option.efforts?.includes(effort)) throw new Problem('invalidEffort');
  }
  async function saveAnalyst(revision: string, data: Record<string, unknown>, permitted: () => boolean) {
    const { model, effort } = data;
    if (typeof model !== 'string' || (effort !== null && !supportsEffort('codex', effort))
        || Object.keys(data).length !== 3) throw new Problem('invalidRequest');
    if (view(true).revision !== revision) throw new Problem('reviewChanged');
    const program = codexProgram(project, home, model, offline);
    await verifyAnalyst(program, model, effort);
    if (!permitted() || view(true).revision !== revision
        || hash(codexProgram(project, home, model, offline)) !== hash(program)) throw new Problem('reviewChanged');
    db.prepare('INSERT OR REPLACE INTO discovery_analysts VALUES (?, ?, ?)').run(key, model, effort);
    return view();
  }
  async function command(revision: string, data: Record<string, unknown>, permitted: () => boolean) {
    const { action, model } = data;
    const live = view(action !== 'stop' && !running);
    if (revision !== live.revision) throw new Problem('reviewChanged');
    if (action === 'stop' && controller) {
      controller.abort();
      return view();
    }
    if (action === 'save_prompt') {
      if (!permitted() || Object.keys(data).some(k => !['action', 'brief', 'parts'].includes(k))
          || !exists(agents, 'directory')) throw new Problem('invalidRequest');
      const brief = validateBrief(data.brief);
      const parts = data.parts === undefined ? live.parts : validateParts(data.parts, live.parts);
      const overrides = Object.fromEntries(Object.entries(parts).filter(([k, v]) => v !== defaultParts[k as keyof AnalystParts]));
      const metadata = Object.keys(overrides).length || brief.startsWith(header)
        ? header + stringify(overrides, { lineWidth: 0 }) + '---\n' : '';
      writeAtomic(instructions, metadata + brief);
      return view();
    }
    if (running) throw new Problem('concurrentEdit');
    if (action === 'validate_docs' || action === 'review_docs') {
      if (!current || !permitted() || data.candidate !== (current.job.review?.candidate ?? null)) throw new Problem('reviewChanged');
      const job = current.job;
      checkCandidate(job);
      if (action === 'validate_docs') {
        if (!job.review) commitDraft(current,home,data.draft);
        if (!job.review || job.review.validated) throw new Problem('reviewChanged');
        delete job.reviewError;
        job.review.validated = job.review.candidate;
        job.review.history.at(-1)!.validatedAt = new Date().toISOString();
        persist();
        return view();
      }
      const feedback = data.feedback;
      const question = data.question === true;
      if (typeof feedback !== 'string' || feedback.length>6000 || sensitive(feedback) ||
          (data.question !== undefined && typeof data.question !== 'boolean') ||
          ((job.review || data.question !== undefined) && !feedback.trim()) || !job.documents?.length) throw new Problem('invalidRequest');
      if ((job.discussion?.length || (job.review && !job.review.unchanged)) && !current.documentationSession) throw new Problem('sessionConflict');
      const scope = sandbox.current();
      const program = codexProgram(project,home,job.model,offline);
      const unchanged = () => digest(JSON.stringify(sandbox.current() ?? null)) === job.sandboxDigest &&
        hash(codexProgram(project,home,job.model,offline)) === job.binding;
      if (!scope || !unchanged()) throw new Problem('reviewChanged');
      const control = controller = new AbortController();
      delete job.reviewError;
      job.reviewing = true;
      persist();
      running = reviewDocuments(project,current,program,scope,feedback,question,control.signal,unchanged)
        .catch(error=>{ job.reviewError = (error instanceof Problem ? error : new Problem('storage')).message; })
        .finally(()=>{ delete job.reviewing; controller=undefined; running=undefined; persist(); });
      return view();
    }
    if (action === 'select') {
      selection = settings({ links: [], modules: data.modules }).modules;
      if (selection.some(p => !live.inventory.modules.some(m => m.path === p && m.head && m.state !== 'inconsistent'))) {
        selection = live.modules;
        throw new Problem('invalidRequest');
      }
      return view(true);
    }
    if (action === 'save') {
      const chosen = settings({ modules: live.modules, links: data.links, omit: data.omit });
      const paths = new Set(live.inventory.files.map(f => f.path));
      if (chosen.links.some(l => !paths.has(l.path)) || chosen.omit.some(p => !paths.has(p))) throw new Problem('invalidRequest');
      if ((data.chat !== 'fr' && data.chat !== 'en') || (data.code !== 'fr' && data.code !== 'en')) throw new Problem('invalidRequest');
      writeAtomic(file, stringify({ version: 1, ...chosen }));
      languages(db, project, data);
      return view(true);
    }
    if (data.outline === true && (action !== 'run' || data.sources !== true || !live.outlineReady)) throw new Problem('reviewChanged');
    if (action === 'resume' && current?.job.outline && (!live.outlineReady ||
        current.job.sandboxDigest !== digest(JSON.stringify(sandbox.current())))) throw new Problem('reviewChanged');
    const reuse = action === 'consolidate';
    if (reuse && !live.canConsolidate) throw new Problem('auditConflict');
    if (!reuse && action !== 'run' && action !== 'resume') throw new Problem('invalidRequest');
    const resuming = action === 'resume';
    const explicit = resuming && model !== undefined;
    const chosen = resuming && !explicit ? current?.job.model : model;
    const frozen = resuming || reuse ? current?.inventory : undefined;
    if (typeof chosen !== 'string' || (!frozen && (!live.inventory.head || !live.plan.target))) throw new Problem('invalidRequest');
    if (hasFilters(project.repo)) throw new Problem('auditFilter');
    const program = codexProgram(project, home, chosen, offline);
    const binding = hash(program);
    const types = new Map(live.links.map(l => [l.path, l.kind]));
    const omit = new Set(live.omit);
    const files = live.inventory.files.map(f => ({ ...f, kind: types.get(f.path) ?? f.kind,
      excluded: f.excluded ?? (omit.has(f.path) ? 'omitted' : undefined) }));
    const input = frozen ?? { ...live.inventory, files };
    if (!input.files.some(f => !f.excluded)) throw new Problem('auditEmpty');
    const reopen = data.reopen;
    if (reopen !== undefined && (!reuse || data.sources !== true || !Array.isArray(reopen)
        || reopen.length > live.omittedPaths.length || reopen.some(path => !live.omittedPaths.includes(path)))) {
      throw new Problem('invalidRequest');
    }
    const app = data.app;
    if (data.appInputs === true && !app) throw new Problem('invalidRequest');
    if (app !== undefined && (resuming || typeof app !== 'string' || data.sources !== true
        || !previewApps(input.files).includes(app) || !browserPath())) throw new Problem('invalidRequest');
    if (action === 'resume') {
      if (!current || current.job.state !== 'paused'
          || (frozen ? frozen.head !== current.job.head : current.job.revision !== live.fingerprint)
          || (!explicit && current.job.binding !== binding)) throw new Problem('auditConflict');
      if (explicit) {
        const { effort } = data;
        if (current.job.phase === 'writing' && (current.job.model !== chosen || current.job.effort !== (effort ?? undefined))) {
          throw new Problem('auditConflict');
        }
        if (effort !== null && !supportsEffort('codex', effort)) throw new Problem('invalidEffort');
        await verifyAnalyst(program, chosen, effort);
        if (!permitted() || running || view(true).revision !== revision
            || hash(codexProgram(project, home, chosen, offline)) !== binding) throw new Problem('reviewChanged');
        verifyCheckout(current.job);
        const job = current.job;
        if (job.model !== chosen || job.effort !== (effort ?? undefined)) {
          (job.previousAnalysts ??= []).push({ model: job.model, effort: job.effort ?? 'default',
            throughReport: Object.keys(current.reports).length });
        }
        Object.assign(job, { model: chosen, effort: effort ?? undefined, binding });
      }
      verifyCheckout(current.job);
      // Upgrade only a rejected first pass, on an explicit resume. Keep accepted
      // reports and partially completed runs bound to their original format.
      const prior = current.job;
      if (live.upgradeOverview) {
        const policy = outlinePrompts(prior.languages, current.brief ?? defaultBrief,
          (current.parts ?? defaultParts).role, commitGuide);
        prior.promptHash = digest(JSON.stringify(policy));
        prior.structuredOutline = true;
      }
      current.inventory = input;
      delete current.job.reason;
      current.job.state = 'running';
    } else {
      if (data.effort !== undefined && !supportsEffort('codex', data.effort)) throw new Problem('invalidRequest');
      const source = reuse ? current : undefined;
      const prior = source?.job;
      const effort = data.effort as Effort | undefined;
      if (source) {
        await verifyAnalyst(program, chosen, effort);
        if (!permitted() || running || view(true).revision !== revision ||
            hash(codexProgram(project, home, chosen, offline)) !== binding) throw new Problem('reviewChanged');
      }
      const cached = source ? savedFindings(source) : { reports: {} };
      privateDirectory(root);
      const brief = analysisBrief(live.brief, live.documentationGuide);
      const job = newJob(live.plan, input.head!, prior?.revision ?? live.fingerprint, chosen, binding,
        { chat: live.chat, code: live.code }, input.files.length, prior ? !!prior.history : data.history === true, brief, effort, live.parts, data.sources === true, app, data.appInputs === true);
      if (data.outline === true) {
        job.outline = true;
        job.structuredOutline = true;
        job.sandboxDigest = digest(JSON.stringify(sandbox.current()));
        job.promptHash = digest(JSON.stringify(outlinePrompts(job.languages, brief, live.parts.role, commitGuide)));
        job.total = 1;
      }
      if (Array.isArray(reopen) && reopen.length) job.reopen = [...new Set<string>(reopen)];
      if (prior) Object.assign(job, {
        sourceAudit: prior.sourceAudit ?? prior.branch, phase: 'functional', target: prior.target,
        done: prior.done, skipped: prior.skipped, batches: prior.batches, histories: prior.histories
      });
      if (git(project.repo, ['worktree', 'add', '-b', job.branch, job.path, job.head], {}) === null) throw new Problem('workspaceMismatch');
      verifyCheckout(job);
      current = { job, ...cached, inventory: input, brief, parts: live.parts };
      id = randomBytes(6).toString('hex');
    }
    const checkpoint = current;
    persist();
    const control = controller = new AbortController();
    running = analyze(project, input, checkpoint, program, persist, control.signal, db)
      .catch(error => {
        checkpoint.job.state = 'paused';
        if (!control.signal.aborted) checkpoint.job.reason = (error instanceof Problem ? error : new Problem('storage')).message;
        persist();
      }).finally(() => { controller = undefined; running = undefined; });
    return { ...view(), plan: live.plan };
  }
  function specs() {
    return current?.job.state === 'completed' ? { state: 'completed' as const, draft: previewDraft(root, current) }
      : { state: current?.job.state };
  }
  function technical() {
    const job = current?.job;
    const projectDocs = design(project.knowledge).map(doc=>({...doc,branch:''}));
    if (!job || job.state !== 'completed') return projectDocs;
    verifyCheckout(job);
    const drafts = design(join(job.path,'.vibe')).filter(doc=>job.outputs.includes('.vibe/'+doc.file));
    return [...drafts.map(doc=>({...doc,branch:job.branch})),...projectDocs];
  }
  return { view, command, saveAnalyst, specs, technical, status: () => current?.job, configured: () => !!current,
    close() { controller?.abort(); return running; } };
}
