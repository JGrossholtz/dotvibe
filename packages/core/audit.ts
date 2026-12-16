import { groupModules } from './technical-sections.js';
import { outputDigest, type Review } from './document-review.js';
import { checkNames, nameRules, outline } from './outline.js';
import { commitGuide } from './commit-guide.js';
import { sandboxSettings, workspaceTools, readMounts, populateModules } from './sandbox.js';
import type { DatabaseSync } from 'node:sqlite';
import { markerBook, type MarkerBook } from './marker-book.js';
import { fallbackPath, markerKey, requirementHeading } from './markers.js';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { parse, stringify } from 'yaml';
import type { Effort } from './agent-options.js';
import { defaultParts, legacyOutlinePrompts, outlinePrompts, auditPrompts, legacyAuditPrompts, type AnalystParts } from './audit-prompt.js';
import { auditHistory, type Change, type HistoryStatus } from './audit-history.js';
import { digest } from './board.js';
import { sensitive, startCodex, type CodexRequest } from './codex.js';
import { Problem } from './errors.js';
import { consolidate, type Consolidation } from './functional.js';
import { previewApp, previewTool } from './audit-browser.js';
import { agentTool, auditSources } from './project-sources.js';
import { criteria, specSource } from './requirements.js';
import { readKnowledge } from './workflow.js';
import { git } from './git.js';
import type { Asset, Inventory } from './inventory.js';
import type { Languages } from './languages.js';
import { exists, prepareTask, type Project } from './tickets.js';

const fields = ['specifications', 'architecture', 'tests', 'conflicts', 'gaps'] as const;
export type Report = Record<typeof fields[number] | 'message', string>;
export type Plan = { branch: string; path: string; target: string | null };
export type Job = Plan & {
  state: 'running' | 'paused' | 'completed'; phase: 'reading' | 'synthesis' | 'functional' | 'writing';
  effort?: Effort; promptHash?: string;
  previousAnalysts?: { model: string; effort: Effort | 'default'; throughReport: number }[];
  measurements?: { candidates: number; located: number; calls: number; providerMs: number };
  model: string; binding: string; revision: string; head: string; languages: Languages;
  done: number; total: number; skipped: number; ticket: string; outputs: string[];
  reason?: string; summary?: Report;
  discussion?: { feedback: string; reply: string; question: boolean; candidate?: string }[];
  review?: Review; reviewing?: boolean; reviewError?: string; outputDigest?: string;
  numbered?: boolean; reopen?: string[]; app?: string; appInputs?: boolean; splitDocuments?: boolean; sources?: boolean; history?: boolean; histories?: HistoryStatus[];
  documents?: { file: string; id: string; title: string; hash: string }[];
  consolidation?: Consolidation; sourceAudit?: string; outline?: boolean; sandboxDigest?: string;
  structuredOutline?: boolean; lastToolCalls?: number; outlineRetry?: { key: string; reason: string };
  comparisons?: { done: number; total: number };
  recent?: string[]; active?: string[]; batches?: number;
  partial?: { specifications: string; architecture: string; batch: number }[];
};
type Saved = { summary: Report; unlocated: number[] };
export type Checkpoint = { job: Job; documentationSession?: string; brief?: string; parts?: AnalystParts; saved?: Saved; reports: Record<string, Report>; inventory?: Inventory };
export const defaultBrief = readFileSync(new URL('../../../templates/agents/project_init.agent.md', import.meta.url), 'utf8').trimEnd();

export function pinnedPrompts({ job, brief, parts }: Checkpoint) {
  const policy = job.outline ? (job.structuredOutline ? outlinePrompts : legacyOutlinePrompts)(job.languages, brief ?? defaultBrief, (parts ?? defaultParts).role, commitGuide)
    : auditPrompts(job.languages, !!job.history, brief ?? defaultBrief, parts, job.sources, job.app, !!job.numbered);
  if (job.promptHash === digest(JSON.stringify(policy))) return policy;
  if (job.outline && job.structuredOutline) {
    for (const teachDocs of [true,false]) {
      const prior = outlinePrompts(job.languages, brief ?? defaultBrief, (parts ?? defaultParts).role, commitGuide, teachDocs, false);
      if (job.promptHash === digest(JSON.stringify(prior))) return prior;
    }
  }
  const legacy = legacyAuditPrompts(job.languages, !!job.history);
  if (job.promptHash === digest(JSON.stringify(legacy))) return legacy;
}

export function verifyCheckout(job: Job) {
  if (realpathSync(job.path) !== job.path || git(job.path, ['rev-parse', '--show-toplevel']) !== job.path.replaceAll('\\', '/') ||
      git(job.path, ['branch', '--show-current']) !== job.branch || git(job.path, ['rev-parse', 'HEAD']) !== (job.review?.candidate ?? job.head)) {
    throw new Problem('workspaceMismatch');
  }
}

function pinnedBlob(repo: string, file: Asset) {
  const dir = join(repo, file.module);
  if (realpathSync(dir) !== dir) throw new Problem('unsafePath');
  const blob = git(dir, ['cat-file', 'blob', file.oid!], { maxBuffer: 9 * 1024 * 1024 });
  if (blob === null) throw new Problem('inventoryRead');
  return blob;
}

// Checking a citation must never export blob text or rely on permission to send it.
export function checkoutCitations(repo: string, inventory: Inventory, checkout: string) {
  const files = new Map(inventory.files.filter(f=>f.oid && !f.excluded && !sensitive(f.path)).map(f=>[f.path,f]));
  const counts = new Map<string,number>();
  function check(input: unknown, line: unknown) {
    if (typeof input !== 'string' || typeof line !== 'number') return {valid:false};
    let path = input.trim();
    if (path.startsWith(checkout + '/')) path = path.slice(checkout.length + 1);
    else if (path.startsWith('/workspace/')) path = path.slice('/workspace/'.length);
    const file = files.get(path.replace(/^\.\//,''));
    if (!file) return {valid:false};
    let lines = counts.get(file.path);
    if (lines === undefined) {
      const blob = pinnedBlob(repo,file);
      lines = 0;
      if (blob && !blob.includes('\0') && !blob.includes('\ufffd')) {
        for (let i=0; i<blob.length; i++) if (blob[i]==='\n') lines++;
        if (!blob.endsWith('\n')) lines++;
      }
      counts.set(file.path,lines);
    }
    if (!lines) return {valid:false};
    return {file:file.path,lines,valid:Number.isSafeInteger(line) && line>0 && line<=lines};
  }
  function verify(path: string, line: number, item: number) {
    const result = check(path,line);
    if (!result.file) throw new Problem('outlineFile',[String(item)]);
    const source = result.file + ':' + line;
    if (!result.valid) throw new Problem('outlineRange',[String(item),source,'1–' + result.lines]);
    return source;
  }
  return {check,verify};
}

function read(project: Project, file: Asset, preview = false) {
  const blob = pinnedBlob(project.repo,file);
  // Mask literal client credentials for the disposable build. Type declarations and
  // variable references are not credentials. The model's source filter remains stricter.
  const data = preview ? blob.replace(/AIza[\w-]{30,}/g, 'demo-test-key')
    .replace(/((?:password|api[_-]?key|access[_-]?token|client_secret)\s*[:=]\s*)(["'])([^"'\r\n]+)\2/gi, "$1$2demo-test-key$2") : blob;
  if (data.includes('\0') || data.includes('\ufffd')) return { excluded: 'binary' };
  if (sensitive(data) || /AIza[\w-]{30,}|AKIA[A-Z0-9]{16}|eyJ[\w-]{12,}\.[\w-]+\.[\w-]+|:\/\/[^/\s]+:[^/\s]+@/i.test(data)
    || (!preview && /(?:password|api[_-]?key|access[_-]?token|client_secret)\s*[:=]\s*["']?[\w./+-]{6,}/i.test(data))) return { excluded: 'private' };
  return { data };
}

function statements(report: Report) {
  return report.specifications.split(/\r?\n/).map(line => line.replace(/^[\s#*>-]+/, '').trim()).filter(Boolean);
}

type Span = { path: string; text: string; offset: number; firstLine: number; kind: string; history?: unknown };

function inBatch(statement: string, batch: Span[]) {
  const match = / \| (.+):([1-9]\d*)$/.exec(statement);
  if (!match) return false;
  const line = Number(match[2]);
  return batch.some(s => s.path === match[1] && s.text && line >= s.firstLine &&
    line < s.firstLine + s.text.split('\n').length - Number(s.text.endsWith('\n')));
}

// IDs belong to the draft, never to the model. Reuse an ID wherever the same
// statement occurs, but keep the architecture references local to its report.
export function auditMarkers(id: string, summary: Report, parts: Report[]) {
  const definitions = new Map<string, string>();
  function block(report: Report) {
    const refs = new Set<string>();
    for (const statement of statements(report)) {
      const marker = definitions.get(statement) ?? '[REQ-AUDIT' + id + '-' + (definitions.size + 1) + ']';
      definitions.set(statement, marker);
      refs.add(marker);
    }
    return report.architecture + (refs.size ? '\n\nRelated requirements: ' + [...refs].join(' ') : '');
  }
  const overview = parts.length === 1 ? block(parts[0]!) : summary.architecture;
  const sections = parts.length === 1 ? [] : parts.map((p, i) => '### Batch ' + (i + 1) + '\n\n' + block(p));
  const requirements = [...definitions].map(([statement, marker]) => '## ' + marker + ' — ' + statement);
  return { requirements, definitions, architecture: [overview, ...sections].join('\n\n') + '\n' };
}

// Early checkpoints kept citation failures only in the local draft trace.
// Read just the header. Never use edited draft text as input to a provider.
export function savedFindings(checkpoint: Checkpoint) {
  const { job, reports } = checkpoint;
  if (job.state !== 'completed' || !job.summary || !job.measurements || !job.batches ||
      checkpoint.inventory?.head !== job.head) throw new Problem('auditConflict');
  const reading = Object.fromEntries(Object.entries(reports).slice(0, job.batches));
  const count = new Set(Object.values(reading).flatMap(statements)).size;
  if (Object.keys(reading).length !== job.batches || count !== job.measurements.candidates) throw new Problem('auditConflict');
  if (checkpoint.saved) return { reports: reading, saved: checkpoint.saved };
  const id = job.branch.split('-').at(-1)!.toUpperCase();
  const raw = readKnowledge(join(job.path, '.vibe'), 'trace/audit-' + id + '.yaml');
  const trace = parse(raw.split(/^(?:history|files):/m, 1)[0]!, { maxAliasCount: 0 });
  if (trace.revision !== job.head || trace.draft !== 'SPEC-AUDIT-' + id || trace.prompt_sha256 !== job.promptHash
      || !Array.isArray(trace.unlocated)) throw new Problem('auditConflict');
  const unlocated = trace.unlocated.map((marker: string) => {
    const n = Number(marker.slice(marker.lastIndexOf('-') + 1, -1));
    if (!Number.isInteger(n) || n < 1 || n > count || marker !== '[REQ-AUDIT' + id + '-' + n + ']') throw new Problem('auditConflict');
    return n;
  });
  if (new Set(unlocated).size !== count - job.measurements.located) throw new Problem('auditConflict');
  return { reports: reading, saved: { summary: job.summary, unlocated } };
}

// The explorer can read only the generated spec for the registered analysis.
// Keep these entries out of the project's ID map, history and approval checks.
export function previewDraft(root: string, checkpoint: Checkpoint, edits?: Map<string,string>) {
  const { job } = checkpoint;
  const { branch, head } = job;
  const key = /^dotvibe\/audit-([a-f0-9]{12})$/.exec(branch)?.[1];
  if (!key || job.state !== 'completed' || job.path !== join(root, key)) throw new Problem('auditConflict');
  verifyCheckout(job);
  const suffix = key.toUpperCase();
  const id = job.documents?.[0]?.id ?? 'SPEC-AUDIT-' + suffix;
  const file = 'docs/specs/audit-' + suffix + '.md';
  const documents = job.documents ?? [{ file, id, title: '', hash: '' }];
  const standalone = documents.length === 1;
  const rules = documents.flatMap(doc => {
    if (!job.outputs.includes('.vibe/' + doc.file) || !doc.file.startsWith('docs/specs/audit-' + suffix)) throw new Problem('auditConflict');
    const spec = specSource(doc.file, edits?.get(doc.file) ?? readKnowledge(join(job.path, '.vibe'), doc.file));
    if (spec?.header.id !== markerKey(doc.id) || spec.header.status !== 'draft' || !spec.body.includes('Draft from ' + head + '.')
        || (doc.hash && doc.hash !== spec.sha256)) throw new Problem('auditConflict');
    return [...criteria(spec.body)].map(rule => {
      const full = /^## \[([^\]]+)\]/.exec(rule.text)?.[1];
      if (!full || markerKey(full) !== rule.id) throw new Problem('auditConflict');
      return { ...rule, id: full, document: standalone && doc.id === id ? '' : doc.title };
    });
  });
  const numbered = !!job.numbered && !!job.consolidation;
  if (numbered) {
    if (!job.documents?.every(d => d.hash && markerKey(d.id) !== d.id)
        || new Set(rules.map(r => markerKey(r.id))).size !== rules.length) throw new Problem('auditConflict');
    rules.sort((a,b) => Number(a.id.split('-')[1]) - Number(b.id.split('-')[1]));
  } else if (job.documents) rules.sort((a, b) => Number(a.id.split('-').at(-1)) - Number(b.id.split('-').at(-1)));
  const functional = !!job.consolidation;
  const legacy = functional ? undefined : savedFindings(checkpoint);
  const unlocated = new Set(legacy?.saved.unlocated);
  const statementsById = legacy && [...new Set(Object.values(legacy.reports).flatMap(statements))];
  const entries = rules.map((rule, index) => {
    const n = index + 1;
    const prefix = '## [' + rule.id + '] — ';
    if ((numbered ? markerKey(rule.id) === rule.id : rule.id !== 'REQ-AUDIT' + suffix + '-' + n) || !rule.text.startsWith(prefix)) throw new Problem('auditConflict');
    const value = rule.text.slice(prefix.length);
    if (functional) {
      const split = job.outline ? value.indexOf('\n\n') : -1;
      const named = split>0 && split<value.indexOf(' · ');
      const heading = named ? value.slice(0,split) : job.outline ? requirementHeading(rule.id) : '';
      if (heading.trim().split(/\s+/).length>10) throw new Problem('auditConflict');
      const areaEnd = value.indexOf(' · ');
      const sourceStart = value.indexOf('\n\nSources: ');
      if (areaEnd < 1 || sourceStart <= areaEnd + 3) throw new Problem('auditConflict');
      return { id: rule.id, document: rule.document, heading, area: value.slice(named ? split+2 : 0, areaEnd), title: value.slice(areaEnd + 3, sourceStart),
        source: value.slice(sourceStart + '\n\nSources: '.length), unlocated: false };
    }
    if (statementsById?.[index] !== value) throw new Problem('auditConflict');
    const split = value.lastIndexOf(' | ');
    return { id: rule.id, document: rule.document, area: '', title: split < 0 ? value : value.slice(0, split),
      source: split < 0 ? '' : value.slice(split + 3), unlocated: unlocated.has(n) };
  });
  if (entries.length !== (job.consolidation?.requirements ?? statementsById?.length)) throw new Problem('auditConflict');
  const domains = Object.fromEntries(documents.slice(1).filter(d=>d.id.match(/^SPEC-\d+-/))
    .map(d=>[d.id.replace(/^SPEC-\d+-/,''),markerKey(d.id)]));
  return { id, domains, branch, head, candidate: job.review?.candidate, functional, outline: job.outline, entries };
}

// A shared outcome stays at the root. A module links to that definition without claiming ownership.
function subprojects(inventory: Inventory) {
  const names = inventory.modules.filter(m => m.selected && m.inspected).map(m => m.path);
  for (const f of inventory.files) {
    if (!f.excluded && !f.module && /^[^/]+\/(package\.json|pyproject\.toml|Cargo\.toml|go\.mod)$/.test(f.path)) {
      names.push(f.path.split('/')[0]!);
    }
  }
  return [...new Set(names)].sort((a, b) => b.length - a.length || a.localeCompare(b, 'en'));
}

async function functionalDraft(id: string, parts: Report[], summary: Report, located: Set<string>, inventory: Inventory,
  ask: (batch: unknown[]) => Promise<Report>, progress: (state: Consolidation) => void, book?: MarkerBook,
  tree?: Awaited<ReturnType<typeof outline>>) {
  const sources = new Set(inventory.files.filter(f => !f.excluded && f.kind === 'source').map(f => f.path));
  const observations = tree ? tree.entries.map((g,i) => ({
    id: i+1, statement: g.outcome + ' | ' + g.source, located: true, requirements: [] as string[]
  })) : [...new Set(parts.flatMap(statements))].map((statement, i) => ({
    id: i + 1, statement, located: located.has(statement), requirements: [] as string[]
  }));
  const input = observations.filter(o => o.located && sources.has(/ \| (.+):[1-9]\d*$/.exec(o.statement)?.[1] ?? ''))
    .map(o => ({ id: o.id, observation: o.statement }));
  const outcomes = tree ? tree.entries.map((g,i) => ({...g, ids: [i+1]})) : await consolidate(input, async batch => (await ask(batch)).specifications, progress);
  const projects = subprojects(inventory);
  const owners: Set<string>[] = [];
  const markers = outcomes.map(({area, outcome, path}, i) => book
    ? book('REQ', path ?? fallbackPath(area, outcome), tree ? 'path:' + path : 'outcome:' + outcome.toLowerCase().replace(/\s+/g,' ').replace(/[.]$/, ''))
    : 'REQ-AUDIT' + id + '-' + (i + 1));
  const domains = new Map<string, { marker: string; refs: number[] }>();
  for (const [i, outcome] of outcomes.entries()) {
    if (!book || !outcome.path) continue;
    const path = outcome.path.split(':')[0]!;
    for (const part of new Set([path.split('.')[0]!, path])) {
      if (!domains.has(part)) domains.set(part, { marker: book('SPEC', part, 'domain:' + part), refs: [] });
      if (part === path) domains.get(part)!.refs.push(i);
    }
  }
  const requirements = outcomes.map(({ ids, area, outcome }, i) => {
    const marker = '[' + markers[i] + ']';
    const locations = new Set<string>();
    for (const n of ids) {
      const row = observations[n - 1]!;
      row.requirements.push(marker);
      locations.add(row.statement.slice(row.statement.lastIndexOf(' | ') + 3));
    }
    owners.push(new Set([...locations].map(path => projects.find(p => path.startsWith(p + '/')) ?? '')));
    const title = tree ? requirementHeading(markers[i]!) + '\n\n' : '';
    return '## ' + marker + ' — ' + title + area + ' · ' + outcome + '\n\nSources: ' + [...locations].join(', ');
  });
  const links = new Map(observations.map(o => [o.statement, o.requirements]));
  const sections = parts.map((p, i) => {
    const refs = new Set(statements(p).flatMap(line => links.get(line)!));
    return (parts.length === 1 ? '' : '### Batch ' + (i + 1) + '\n\n') + p.architecture +
      (refs.size ? '\n\nRelated requirements: ' + [...refs].join(' ') : '');
  });
  if (tree) {
    // A report describes one mechanism and may cover several child outcomes.
    const chapters = new Map<string,{refs:Set<string>; blocks:string[]}>();
    const reports = new Map<Report,{module:string; content:string; refs:string[]}>();
    for (const [i,entry] of tree.entries.entries()) {
      const spec = domains.get(entry.path.split(':')[0]!)!.marker;
      let part = reports.get(entry.report);
      if (!part) {
        const content = entry.report.architecture.trim();
        const header = /^##[ \t]+([^\n]+)/.exec(content);
        const module = header?.[1]?.trim() || entry.source.replace(/:\d+$/,'');
        part = {module,content:content.slice(header?.[0].length ?? 0).trim(),refs:['['+spec+']']};
        reports.set(entry.report,part);
      }
      part.refs.push('['+markers[i]+'] '+entry.source);
    }
    for (const {module,content,refs} of reports.values()) {
      const chapter = chapters.get(module) ?? {refs:new Set<string>(),blocks:[]};
      for (const ref of refs) chapter.refs.add(ref);
      chapter.blocks.push(content);
      chapters.set(module,chapter);
    }
    for (const [module,{refs,blocks}] of chapters) {
      sections.push(['## '+module,[...refs].join(' · '),...blocks].join('\n\n'));
    }
  }
  if (tree || parts.length > 1) sections.unshift(summary.architecture);
  const preview = outcomes.slice(0, 20).map(o => o.area + ' · ' + o.outcome).join('\n');
  const architecture = sections.join('\n\n') + '\n';
  return { requirements, projects, owners, markers, domains, architecture: tree ? groupModules(architecture) : architecture, observations, preview };
}

export async function analyze(project: Project, inventory: Inventory, checkpoint: Checkpoint, program: CodexRequest['program'],
  save: () => void, signal: AbortSignal, db: DatabaseSync) {
  const { job, reports } = checkpoint;
  const policy = pinnedPrompts(checkpoint);
  if (!job.measurements || !policy) throw new Problem('auditConflict');
  const { reading, synthesis } = policy;
  const functional = 'functional' in policy && typeof policy.functional === 'string' ? policy.functional : undefined;
  const metrics = job.measurements;
  metrics.candidates = metrics.located = 0;
  const candidates = new Set<string>();
  const located = new Set<string>();
  const coverage: (Asset & { markers?: string[]; changes?: Change[]; historyPartial?: boolean })[] = [];
  const check = () => { if (signal.aborted) throw new Problem('providerFailed'); };
  const histories = new Map<string, ReturnType<typeof auditHistory>>();
  if (job.history && !job.sourceAudit && !job.outline) {
    job.histories = [];
    for (const [module, revision] of [['', job.head] as const, ...inventory.modules
      .filter(m => m.selected && m.inspected).map(m => [m.path, m.inspected!] as const)]) {
      await setImmediate();
      check();
      const history = auditHistory(project.repo, module, revision);
      histories.set(module, history);
      job.histories.push(history.status());
      save();
    }
  }
  const sandbox = job.outline ? sandboxSettings(db,project,program.home).current() : undefined;
  if (job.outline) {
    if (!sandbox || digest(JSON.stringify(sandbox)) !== job.sandboxDigest) throw new Problem('reviewChanged');
    verifyCheckout(job);
    populateModules(project.repo,job.path,new Set(inventory.modules.filter(m=>m.selected).map(m=>m.path)));
  }
  const citations = job.outline ? checkoutCitations(project.repo,inventory,job.path) : undefined;
  let lastKey = '';
  const tools = job.sources ? auditSources(project, inventory, file => read(project, file).data, job.reopen) : undefined;
  const parts: Report[] = [];
  async function ask(evidence: unknown[], parent?:string) {
    check();
    const payload = { stage: 'discovery', phase: job.phase, revision: job.head, evidence };
    const key = digest(JSON.stringify(payload));
    lastKey = key;
    if (reports[key]) return reports[key];
    // Augment the request only after computing the original report key.
    const retry = job.outlineRetry?.key === key ? job.outlineRetry.reason : undefined;
    const names = job.outline && job.structuredOutline;
    const input = JSON.stringify({ ...payload,
      ...(names && { nameRules:nameRules(parent) }),
      ...(retry && { retry:retry + (names ? ' Check the complete group with check_requirement_names.' : '') +
        ' Check each file and line with check_source_location before resubmitting. Use project_files to find eligible paths. Keep the line number separate from the path.' })
    });
    if (sensitive(input)) throw new Problem('inventoryRead');
    const started = performance.now();
    const instructions = job.phase === 'functional' ? functional! : job.phase === 'reading' ? reading : synthesis;
    const stop = new AbortController();
    const app = job.app;
    const projectTools = tools && app ? {
      tools: [...tools.tools, previewTool],
      call: (name: string, args: Record<string, unknown>) => name === 'preview_app'
        ? previewApp(project.repo, inventory, app, args, file => read(project, file, true).data, AbortSignal.any([signal, stop.signal]), job.appInputs)
        : tools.call(name, args)
    } : tools;
    const columns: Record<string, 'string' | 'integer'> = {
      name: 'string', area: 'string', outcome: 'string', file: 'string', line: 'integer'
    };
    if (job.phase === 'reading') columns.domain = 'string';
    const access: CodexRequest['project'] = sandbox ? workspaceTools(sandbox,job.path,project.repo,projectTools) : projectTools;
    if (citations && access) {
      access.tools.push(agentTool('check_source_location',
        'Before submitting each requirement, check its checkout-relative file and one-based line against the pinned revision. Returns valid and, for eligible text, the path and line count only. If invalid, inspect the source and correct the citation.',
        {file:{type:'string'},line:{type:'integer'}},['file','line']));
      if (names) {
        const properties = {name:{type:'string'}, ...(!parent && {domain:{type:'string'}})};
        access.tools.push(agentTool('check_requirement_names',nameRules(parent),
          {items:{type:'array',items:{type:'object',additionalProperties:false,properties,required:Object.keys(properties)}}},['items']));
      }
      job.lastToolCalls = 0;
      const call = access.call;
      access.call = (name,args) => {
        job.lastToolCalls = (job.lastToolCalls ?? 0) + 1;
        if (names && name==='check_requirement_names') return checkNames(args.items,parent);
        if (name==='check_source_location') return citations.check(args.file,args.line);
        return call(name,args);
      };
    }
    const call = startCodex({ program, mounts: sandbox && readMounts(project.repo,job.path),
      project: access, model: job.model, effort: job.effort, input, timeoutMs: 900000, instructions,
      contract: { actions: ['report'], fields, list: job.structuredOutline ? { field: 'specifications', columns } : undefined } }, () => {});
    signal.addEventListener('abort', call.cancel, { once: true });
    const outcome = await call.done;
    stop.abort();
    metrics.providerMs += Math.round(performance.now() - started);
    metrics.calls++;
    signal.removeEventListener('abort', call.cancel);
    check();
    const result = outcome.output?.fields as Report | undefined;
    if (outcome.status !== 'completed' || !result) throw new Problem(outcome.reason ?? 'providerFailed');
    reports[key] = result;
    save();
    return result;
  }

  async function collect() {
    delete job.comparisons;
    job.phase = 'reading';
    job.skipped = job.done = 0;
    job.recent = [];
    job.batches = 0;
    job.partial = [];
    // Give individual rules more of the report budget when investigating history.
    const large = !job.history && inventory.files.length >= 100;
    const spanSize = large ? 60000 : 24000;
    const batchSize = large ? 150000 : 42000;
    let batch: Span[] = [], length = 0;
    async function flush() {
      if (!batch.length) return;
      const paths = [...new Set(batch.map(s => s.path))];
      job.active = paths.slice(-8);
      save();
      const report = await ask(batch);
      for (const statement of statements(report)) {
        candidates.add(statement);
        if (inBatch(statement, batch)) located.add(statement);
      }
      metrics.candidates = candidates.size;
      metrics.located = located.size;
      parts.push(report);
      job.batches = parts.length;
      job.active = [];
      job.recent = [...new Set([...paths.reverse(), ...(job.recent ?? [])])].slice(0, 15);
      job.partial = [{ batch: parts.length, specifications: report.specifications, architecture: report.architecture },
        ...(job.partial ?? [])].slice(0, 5);
      batch = [];
      length = 0;
      save();
    }
    let lastModule: string | undefined;
    // Start with implementation evidence. Preserve the inventory's order within each group.
    const files = [...inventory.files].sort((a, b) => Number(b.kind === 'source') - Number(a.kind === 'source'));
    for (const file of files) {
      await setImmediate();
      check();
      const result = file.excluded ? { excluded: file.excluded } : read(project, file);
      const data = result.data;
      if (data === undefined) {
        coverage.push({ ...file, excluded: result.excluded });
        job.skipped++;
      } else {
        const markers = file.kind === 'tests' ? [...new Set(data.match(/\b(?:REQ|SPEC)-[A-Z0-9_-]+(?:\.[A-Z0-9-]+)?(?::[A-Z0-9-]+(?:\.[A-Z0-9-]+)?)?/g) ?? [])] : undefined;
        if (job.history && lastModule !== file.module) await flush();
        lastModule = file.module;
        const source = histories.get(file.module);
        const history = source?.inspect(file, data);
        coverage.push({ ...file, markers, changes: history?.changes, historyPartial: history?.partial || undefined });
        let firstLine = 1;
        for (let offset = 0; offset < Math.max(1, data.length); offset += spanSize) {
          const text = data.slice(offset, offset + spanSize);
          const breaks = text.split('\n').length - 1;
          const lastLine = firstLine + breaks - Number(text.endsWith('\n'));
          const evidence = history?.span(firstLine, lastLine, offset === 0);
          const span = { path: file.path, kind: file.kind, offset, firstLine, text, history: evidence };
          firstLine += breaks;
          const size = JSON.stringify(span).length;
          if (length + size > batchSize) await flush();
          batch.push(span);
          length += size;
        }
        if (source) job.histories = [...histories.values()].map(h => h.status());
      }
      job.done++;
      if (job.done % 100 === 0) save();
    }
    await flush();
    if (!parts.length) throw new Problem('auditEmpty');
    job.phase = 'synthesis';
    // Each group of two or three produces a report. A lone report carries to the next level.
    job.comparisons = { done: 0, total: 0 };
    for (let n = parts.length; n > 1; n = Math.ceil(n / 3)) job.comparisons.total += Math.floor((n + 1) / 3);
    save();
    let level = parts;
    while (level.length > 1) {
      const next: Report[] = [];
      for (let i = 0; i < level.length; i += 3) {
        const group = level.slice(i, i + 3);
        if (group.length === 1) next.push(group[0]!);
        else {
          next.push(await ask(group));
          job.comparisons.done++;
          save();
        }
      }
      level = next;
    }
    return level[0]!;
  }
  const root = join(job.path, '.vibe');
  const outputs: string[] = [];
  function write(relative: string, content: string) {
    verifyCheckout(job);
    let dir = job.path;
    for (const part of ['.vibe', ...relative.split('/').slice(0, -1)]) {
      dir = join(dir, part);
      if (!exists(dir, 'directory')) mkdirSync(dir);
    }
    const path = join(root, relative);
    if (!exists(path, 'file')) writeFileSync(path, content, { flag: 'wx', mode: 0o600, flush: true });
    else if (readFileSync(path, 'utf8') !== content) throw new Problem('concurrentEdit');
    outputs.push('.vibe/' + relative);
  }
  let summary: Report;
  let tree: Awaited<ReturnType<typeof outline>> | undefined;
  if (job.outline) {
    job.phase = 'reading';
    const file = 'docs/arch/overview-' + job.branch.split('-').at(-1) + '.md';
    try {
      tree = await outline(scope => ask([scope],scope.parent), citations!.verify, text => {
        write(file, '# Architecture overview\n\n' + text + '\n');
        return '.vibe/' + file;
      }, (done,total) => {
        job.phase = 'functional';
        job.consolidation = { done, total, requirements: 0, rejected: 0 };
        save();
      }, job.structuredOutline);
      delete job.outlineRetry;
    } catch (error) {
      if (error instanceof Problem && error.code.startsWith('outline') && reports[lastKey]) {
        delete reports[lastKey];
        job.outlineRetry = { key: lastKey, reason: error.message };
      }
      throw error;
    }
    summary = tree.summary;
    metrics.candidates = metrics.located = tree.entries.length;
    job.done = job.total = tree.entries.length;
    job.consolidation!.requirements = tree.entries.length;
  } else if (job.sourceAudit) {
    if (!checkpoint.saved) throw new Problem('auditConflict');
    parts.push(...Object.values(reports).slice(0, job.batches));
    const missing = new Set(checkpoint.saved.unlocated);
    for (const line of parts.flatMap(statements)) {
      if (candidates.has(line)) continue;
      candidates.add(line);
      if (!missing.has(candidates.size)) located.add(line);
    }
    metrics.candidates = candidates.size;
    metrics.located = located.size;
    summary = checkpoint.saved.summary;
  } else {
    summary = await collect();
  }
  const id = job.branch.split('-').at(-1)!.toUpperCase();
  check();
  const reserve = functional && job.numbered ? markerBook(db, project) : undefined;
  // Replaying the same observations preserves the assigned IDs. A new audit has
  // its own lineage and must not redefine a previously adopted draft.
  const book: MarkerBook | undefined = reserve && ((kind, path, identity) =>
    reserve(kind, path, (job.sourceAudit ?? job.branch) + ':' + identity));
  const spec = book ? book('SPEC','PROJECT','index') : 'SPEC-AUDIT-' + id;
  let draft;
  if (functional) {
    job.phase = 'functional';
    const findings = { tests: new Set<string>(), conflicts: new Set<string>(), gaps: new Set<string>() };
    draft = await functionalDraft(id, parts, summary, located, inventory, async batch => {
      const report = await ask(batch);
      if (job.sources) {
        for (const key of ['tests', 'conflicts', 'gaps'] as const) {
          for (const line of report[key].split('\n')) if (line.trim()) findings[key].add(line.trim());
        }
      }
      return report;
    }, state => { job.consolidation = state; save(); }, book, tree);
    checkpoint.saved = { summary, unlocated: draft.observations.filter(o => !o.located).map(o => o.id) };
    summary = { ...summary };
    for (const key of ['tests', 'conflicts', 'gaps'] as const) {
      if (findings[key].size) summary[key] = [...new Set([summary[key], ...findings[key]])].filter(Boolean).join('\n');
    }
  }
  check();
  job.phase = 'writing';
  save();
  verifyCheckout(job);
  const header = 'Draft from ' + job.head + '. Requires human review. No tests were run.\n\n';
  function section(field: typeof fields[number]) {
    return summary[field] + (parts.length === 1 ? '' : '\n\n' + parts.map((p, i) => '### Batch ' + (i + 1) + '\n\n' + p[field]).join('\n\n')) + '\n';
  }
  const { requirements, architecture } = draft ?? auditMarkers(id, summary, parts);
  const index = 'audit-' + id + '.md';
  const locale = job.languages.code === 'fr' ? 'fr-FR' : 'en-US';
  function document(filename: string, key: string, title: string, introduction: string, definitions: string[], parent = spec) {
    const file = 'docs/specs/' + filename;
    const raw = '---\n' + stringify({ id: markerKey(key), title, status: 'draft', parent: key === spec ? null : markerKey(parent), revision: 1, locale })
      + '---\n\n# [' + key + '] ' + title + '\n\n' + header + introduction + definitions.join('\n\n') + '\n';
    write(file, raw);
    return { file, id: key, title, hash: digest(raw) };
  }
  if (job.splitDocuments && draft && (book || draft.projects.length)) {
    const { projects, owners } = draft;
    const ownDomain = (i:number) => tree && owners[i]!.size===1 && owners[i]!.has('');
    const children = projects.map(name => {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) + '-' + digest(name).slice(0, 8);
      const shared = owners.flatMap((set, i) => set.size > 1 && set.has(name) ? ['[' + draft.markers[i] + ']'] : []);
      const intro = '[Project index](' + index + ')\n\n' + (shared.length ? 'Shared requirements: ' + shared.join(' ') + '\n\n' : '');
      const key = book ? book('SPEC','PROJECT.' + fallbackPath(name.replaceAll('/', '-'), '').split(':')[0], 'module:' + name)
        : spec + '-' + slug.toUpperCase();
      return document('audit-' + id + '-' + slug + '.md', key, name, intro,
        requirements.filter((_, i) => owners[i]!.size === 1 && owners[i]!.has(name)));
    });
    // Functional paths cross repository boundaries. Link back to the single owning definition.
    const areas = [...draft.domains].map(([path, {marker, refs}]) => {
      const parent = path.includes('.') ? draft.domains.get(path.split('.')[0]!)!.marker : spec;
      const topics = [...draft.domains].filter(([key])=>key.startsWith(path+'.'))
        .map(([key,d])=>'- ['+key+'](audit-'+id+'-'+markerKey(d.marker)+'.md)');
      const body = [...topics,...refs.filter(i=>!ownDomain(i)).map(i => {
        const ref = draft.markers[i]!;
        const owner = owners[i]!;
        const doc = owner.size === 1 ? children.find(c => owner.has(c.title)) : undefined;
        return '- [' + ref + '](' + (doc?.file.split('/').at(-1) ?? index) + '#' + markerKey(ref) + ')' + (tree ? ' — ' + tree.entries[i]!.outcome : '');
      })].join('\n');
      return document('audit-' + id + '-' + markerKey(marker) + '.md', marker, path, body + '\n\n',
        refs.filter(ownDomain).map(i=>requirements[i]!), parent);
    });
    const links = [...children, ...areas.filter(d=>!d.title.includes('.'))].map(child => '- [' + child.title.replace(/[^a-zA-Z0-9._/ -]/g, '_') + '](' + child.file.split('/').at(-1) + ')').join('\n');
    const root = document(index, spec, 'Project and shared behavior', links + '\n\n',
      requirements.filter((_, i) => !ownDomain(i) && (owners[i]!.size > 1 || owners[i]!.has(''))));
    job.documents = [root, ...children, ...areas];
  } else document(index, spec, 'Observed behavior', '', requirements);
  write('docs/arch/audit-' + id + '.md', (tree ? '# Architecture\n\n[' + spec + ']\n\n' : '# [' + spec + '] Architecture\n\n') + header + (draft && !tree ? [...draft.domains.values()].map(d => '[' + d.marker + ']\n').join('') : '') + architecture);
  write('docs/audit-' + id + '.md', '# Consistency review\n\n' + header + summary.message + '\n\n## Discrepancies\n\n' +
    section('conflicts') + '\n## Test coverage\n\n' + section('tests') + '\n## Possible gaps\n\n' + section('gaps'));
  write('trace/audit-' + id + '.yaml', stringify({ revision: job.head, model: job.model, draft: spec, modules: inventory.modules,
    effort: job.effort ?? 'default', previous_analysts: job.previousAnalysts, prompt_sha256: job.promptHash, measurements: metrics,
    unlocated: checkpoint.saved?.unlocated ?? [...candidates].flatMap((line, i) =>
      located.has(line) ? [] : ['[REQ-AUDIT' + id + '-' + (i + 1) + ']']),
    reopened_paths: job.reopen, preview_app: job.app, preview_inputs: job.appInputs, documents: job.documents, source_access: job.sources, source_audit: job.sourceAudit, observations: draft?.observations, consolidation: job.consolidation,
    history: job.history && !job.sourceAudit && !job.outline ? [...histories.values()].map(h => ({ ...h.record, ...h.status() })) : undefined,
    files: job.sourceAudit ? undefined : coverage.map(file => file.markers && [summary, ...parts].some(p => p.tests.includes(file.path))
      ? { ...file, proposed_specs: [markerKey(spec)] } : file), suggested_test_links: summary.tests }, { aliasDuplicateObjects: false }));
  if (summary.gaps.trim() && job.target) {
    // Defer workflow snapshot creation until adoption. The original knowledge store stays read-only.
    const { ticket, body } = prepareTask(project, { type: 'technical', branch: job.target, title: 'Review missing tests for ' + spec,
      description: header + summary.gaps }, job.ticket, null, [], true);
    write('tickets/' + job.ticket + '/ticket.md', '---\n' + stringify({ ...ticket, specs: [markerKey(spec)] }) + '---\n' + body);
  }
  delete job.partial;
  if (draft) summary = { ...summary, specifications: draft.preview };
  Object.assign(job, { outputs, summary, state: 'completed' });
  if (job.outline) job.outputDigest = outputDigest(job);
  save();
}

export function newJob(plan: Plan, head: string, revision: string, model: string, binding: string, languages: Languages, total: number,
  history: boolean, brief: string, effort?: Effort, parts?: AnalystParts, sources = false, app?: string, appInputs = false): Job {
  return { ...plan, head, revision, model, binding, languages, total, history, effort, sources, app, appInputs, splitDocuments: true, numbered: true,
    promptHash: digest(JSON.stringify(auditPrompts(languages, history, brief, parts, sources, app))),
    measurements: { candidates: 0, located: 0, calls: 0, providerMs: 0 }, state: 'running', phase: 'reading', done: 0,
    skipped: 0, outputs: [], ticket: 'DV-' + randomUUID() };
}
