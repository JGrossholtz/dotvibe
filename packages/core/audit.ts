import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { parse, stringify } from 'yaml';
import type { Effort } from './agent-options.js';
import { auditPrompts, legacyAuditPrompts, type AnalystParts } from './audit-prompt.js';
import { auditHistory, type Change, type HistoryStatus } from './audit-history.js';
import { digest } from './board.js';
import { sensitive, startCodex, type CodexRequest } from './codex.js';
import { Problem } from './errors.js';
import { consolidate, type Consolidation } from './functional.js';
import { auditSources } from './project-sources.js';
import { criteria, specSource } from './requirements.js';
import { readKnowledge } from './workflow.js';
import { git } from './git.js';
import type { Asset, Inventory } from './inventory.js';
import type { Languages } from './languages.js';
import { exists, prepareTask, type Project } from './tickets.js';

const fields = ['specifications', 'architecture', 'tests', 'conflicts', 'gaps'] as const;
type Report = Record<typeof fields[number] | 'message', string>;
export type Plan = { branch: string; path: string; target: string | null };
export type Job = Plan & {
  state: 'running' | 'paused' | 'completed'; phase: 'reading' | 'synthesis' | 'functional' | 'writing';
  effort?: Effort; promptHash?: string;
  previousAnalysts?: { model: string; effort: Effort | 'default'; throughReport: number }[];
  measurements?: { candidates: number; located: number; calls: number; providerMs: number };
  model: string; binding: string; revision: string; head: string; languages: Languages;
  done: number; total: number; skipped: number; ticket: string; outputs: string[];
  reason?: string; summary?: Report;
  sources?: boolean; history?: boolean; histories?: HistoryStatus[];
  consolidation?: Consolidation; sourceAudit?: string;
  comparisons?: { done: number; total: number };
  recent?: string[]; active?: string[]; batches?: number;
  partial?: { specifications: string; architecture: string; batch: number }[];
};
type Saved = { summary: Report; unlocated: number[] };
export type Checkpoint = { job: Job; brief?: string; parts?: AnalystParts; saved?: Saved; reports: Record<string, Report>; inventory?: Inventory };
export const defaultBrief = readFileSync(new URL('../../../templates/agents/project_init.agent.md', import.meta.url), 'utf8').trimEnd();

export function pinnedPrompts({ job, brief, parts }: Checkpoint) {
  const policy = auditPrompts(job.languages, !!job.history, brief ?? defaultBrief, parts, job.sources);
  if (job.promptHash === digest(JSON.stringify(policy))) return policy;
  const legacy = legacyAuditPrompts(job.languages, !!job.history);
  if (job.promptHash === digest(JSON.stringify(legacy))) return legacy;
}

export function verifyCheckout(job: Job) {
  if (realpathSync(job.path) !== job.path || git(job.path, ['rev-parse', '--show-toplevel']) !== job.path.replaceAll('\\', '/') ||
      git(job.path, ['branch', '--show-current']) !== job.branch || git(job.path, ['rev-parse', 'HEAD']) !== job.head) {
    throw new Problem('workspaceMismatch');
  }
}

function read(project: Project, file: Asset) {
  const dir = join(project.repo, file.module);
  if (realpathSync(dir) !== dir) throw new Problem('unsafePath');
  const data = git(dir, ['cat-file', 'blob', file.oid!], { maxBuffer: 9 * 1024 * 1024 });
  if (data === null) throw new Problem('inventoryRead');
  if (data.includes('\0') || data.includes('\ufffd')) return { excluded: 'binary' };
  if (sensitive(data) || /AIza[\w-]{30,}|AKIA[A-Z0-9]{16}|eyJ[\w-]{12,}\.[\w-]+\.[\w-]+|(?:password|api[_-]?key|access[_-]?token|client_secret)\s*[:=]\s*["']?[\w./+-]{6,}|:\/\/[^/\s]+:[^/\s]+@/i.test(data)) return { excluded: 'private' };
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
export function previewDraft(root: string, checkpoint: Checkpoint) {
  const { job } = checkpoint;
  const { branch, head } = job;
  const key = /^dotvibe\/audit-([a-f0-9]{12})$/.exec(branch)?.[1];
  if (!key || job.state !== 'completed' || job.path !== join(root, key)) throw new Problem('auditConflict');
  verifyCheckout(job);
  const suffix = key.toUpperCase();
  const id = 'SPEC-AUDIT-' + suffix;
  const file = 'docs/specs/audit-' + suffix + '.md';
  if (!job.outputs.includes('.vibe/' + file)) throw new Problem('auditConflict');
  const spec = specSource(file, readKnowledge(join(job.path, '.vibe'), file));
  if (spec?.header.id !== id || spec.header.status !== 'draft' || !spec.body.includes('Draft from ' + head + '.')) {
    throw new Problem('auditConflict');
  }

  const functional = !!job.consolidation;
  const legacy = functional ? undefined : savedFindings(checkpoint);
  const unlocated = new Set(legacy?.saved.unlocated);
  const statementsById = legacy && [...new Set(Object.values(legacy.reports).flatMap(statements))];
  const entries = [...criteria(spec.body)].map((rule, index) => {
    const n = index + 1;
    const prefix = '## [' + rule.id + '] — ';
    if (rule.id !== 'REQ-AUDIT' + suffix + '-' + n || !rule.text.startsWith(prefix)) throw new Problem('auditConflict');
    const value = rule.text.slice(prefix.length);
    if (functional) {
      const areaEnd = value.indexOf(' · ');
      const sourceStart = value.indexOf('\n\nSources: ');
      if (areaEnd < 1 || sourceStart <= areaEnd + 3) throw new Problem('auditConflict');
      return { id: rule.id, area: value.slice(0, areaEnd), title: value.slice(areaEnd + 3, sourceStart),
        source: value.slice(sourceStart + '\n\nSources: '.length), unlocated: false };
    }
    if (statementsById?.[index] !== value) throw new Problem('auditConflict');
    const split = value.lastIndexOf(' | ');
    return { id: rule.id, area: '', title: split < 0 ? value : value.slice(0, split),
      source: split < 0 ? '' : value.slice(split + 3), unlocated: unlocated.has(n) };
  });
  if (entries.length !== (job.consolidation?.requirements ?? statementsById?.length)) throw new Problem('auditConflict');
  return { id, branch, head, functional, entries };
}

async function functionalDraft(id: string, parts: Report[], summary: Report, located: Set<string>, inventory: Inventory,
  ask: (batch: unknown[]) => Promise<Report>, progress: (state: Consolidation) => void) {
  const sources = new Set(inventory.files.filter(f => !f.excluded && f.kind === 'source').map(f => f.path));
  const observations = [...new Set(parts.flatMap(statements))].map((statement, i) => ({
    id: i + 1, statement, located: located.has(statement), requirements: [] as string[]
  }));
  const input = observations.filter(o => o.located && sources.has(/ \| (.+):[1-9]\d*$/.exec(o.statement)?.[1] ?? ''))
    .map(o => ({ id: o.id, observation: o.statement }));
  const outcomes = await consolidate(input, async batch => (await ask(batch)).specifications, progress);
  const requirements = outcomes.map(({ ids, area, outcome }, i) => {
    const marker = '[REQ-AUDIT' + id + '-' + (i + 1) + ']';
    const locations = new Set<string>();
    for (const n of ids) {
      const row = observations[n - 1]!;
      row.requirements.push(marker);
      locations.add(row.statement.slice(row.statement.lastIndexOf(' | ') + 3));
    }
    return '## ' + marker + ' — ' + area + ' · ' + outcome + '\n\nSources: ' + [...locations].join(', ');
  });
  const links = new Map(observations.map(o => [o.statement, o.requirements]));
  const sections = parts.map((p, i) => {
    const refs = new Set(statements(p).flatMap(line => links.get(line)!));
    return (parts.length === 1 ? '' : '### Batch ' + (i + 1) + '\n\n') + p.architecture +
      (refs.size ? '\n\nRelated requirements: ' + [...refs].join(' ') : '');
  });
  if (parts.length > 1) sections.unshift(summary.architecture);
  const preview = outcomes.slice(0, 20).map(o => o.area + ' · ' + o.outcome).join('\n');
  return { requirements, architecture: sections.join('\n\n') + '\n', observations, preview };
}

export async function analyze(project: Project, inventory: Inventory, checkpoint: Checkpoint, program: CodexRequest['program'],
  save: () => void, signal: AbortSignal) {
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
  if (job.history && !job.sourceAudit) {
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
  const tools = job.sources ? auditSources(project, inventory, file => read(project, file).data) : undefined;
  const parts: Report[] = [];
  async function ask(evidence: unknown[]) {
    check();
    const input = JSON.stringify({ stage: 'discovery', phase: job.phase, revision: job.head, evidence });
    const key = digest(input);
    if (reports[key]) return reports[key];
    if (sensitive(input)) throw new Problem('inventoryRead');
    const started = performance.now();
    const instructions = job.phase === 'functional' ? functional! : job.phase === 'reading' ? reading : synthesis;
    const call = startCodex({ program, project: tools, model: job.model, effort: job.effort, input, timeoutMs: 900000, instructions,
      contract: { actions: ['report'], fields } }, () => {});
    signal.addEventListener('abort', call.cancel, { once: true });
    const outcome = await call.done;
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
        const markers = file.kind === 'tests' ? [...new Set(data.match(/\b(?:REQ|SPEC)-[A-Z0-9_-]+/g) ?? [])] : undefined;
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
  let summary: Report;
  if (job.sourceAudit) {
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
    }, state => { job.consolidation = state; save(); });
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
  const spec = 'SPEC-AUDIT-' + id;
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
  const header = 'Draft from ' + job.head + '. Requires human review. No tests were run.\n\n';
  function section(field: typeof fields[number]) {
    return summary[field] + (parts.length === 1 ? '' : '\n\n' + parts.map((p, i) => '### Batch ' + (i + 1) + '\n\n' + p[field]).join('\n\n')) + '\n';
  }
  const { requirements, architecture } = draft ?? auditMarkers(id, summary, parts);
  write('docs/specs/audit-' + id + '.md', '---\n' + stringify({ id: spec, title: 'Observed behavior', status: 'draft',
    parent: null, revision: 1, locale: job.languages.code === 'fr' ? 'fr-FR' : 'en-US' }) + '---\n\n# [' + spec + '] Observed behavior\n\n' + header + requirements.join('\n\n') + '\n');
  write('docs/arch/audit-' + id + '.md', '# [' + spec + '] Architecture\n\n' + header + architecture);
  write('docs/audit-' + id + '.md', '# Consistency review\n\n' + header + summary.message + '\n\n## Discrepancies\n\n' +
    section('conflicts') + '\n## Test coverage\n\n' + section('tests') + '\n## Possible gaps\n\n' + section('gaps'));
  write('trace/audit-' + id + '.yaml', stringify({ revision: job.head, model: job.model, draft: spec, modules: inventory.modules,
    effort: job.effort ?? 'default', previous_analysts: job.previousAnalysts, prompt_sha256: job.promptHash, measurements: metrics,
    unlocated: checkpoint.saved?.unlocated ?? [...candidates].flatMap((line, i) =>
      located.has(line) ? [] : ['[REQ-AUDIT' + id + '-' + (i + 1) + ']']),
    source_access: job.sources, source_audit: job.sourceAudit, observations: draft?.observations, consolidation: job.consolidation,
    history: job.history && !job.sourceAudit ? [...histories.values()].map(h => ({ ...h.record, ...h.status() })) : undefined,
    files: job.sourceAudit ? undefined : coverage.map(file => file.markers && [summary, ...parts].some(p => p.tests.includes(file.path))
      ? { ...file, proposed_specs: [spec] } : file), suggested_test_links: summary.tests }, { aliasDuplicateObjects: false }));
  if (summary.gaps.trim() && job.target) {
    // Defer workflow snapshot creation until adoption. The original knowledge store stays read-only.
    const { ticket, body } = prepareTask(project, { type: 'technical', branch: job.target, title: 'Review missing tests for ' + spec,
      description: header + summary.gaps }, job.ticket, null, [], true);
    write('tickets/' + job.ticket + '/ticket.md', '---\n' + stringify({ ...ticket, specs: [spec] }) + '---\n' + body);
  }
  delete job.partial;
  if (draft) summary = { ...summary, specifications: draft.preview };
  Object.assign(job, { outputs, summary, state: 'completed' });
  save();
}

export function newJob(plan: Plan, head: string, revision: string, model: string, binding: string, languages: Languages, total: number,
  history: boolean, brief: string, effort?: Effort, parts?: AnalystParts, sources = false): Job {
  return { ...plan, head, revision, model, binding, languages, total, history, effort, sources,
    promptHash: digest(JSON.stringify(auditPrompts(languages, history, brief, parts, sources))),
    measurements: { candidates: 0, located: 0, calls: 0, providerMs: 0 }, state: 'running', phase: 'reading', done: 0,
    skipped: 0, outputs: [], ticket: 'DV-' + randomUUID() };
}
