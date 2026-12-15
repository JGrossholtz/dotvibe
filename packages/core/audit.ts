import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { stringify } from 'yaml';
import type { Effort } from './agent-options.js';
import { auditPrompts } from './audit-prompt.js';
import { auditHistory, type Change, type HistoryStatus } from './audit-history.js';
import { digest } from './board.js';
import { sensitive, startCodex, type CodexRequest } from './codex.js';
import { Problem } from './errors.js';
import { git } from './git.js';
import type { Asset, Inventory } from './inventory.js';
import type { Languages } from './languages.js';
import { exists, prepareTask, type Project } from './tickets.js';

const fields = ['specifications', 'architecture', 'tests', 'conflicts', 'gaps'] as const;
type Report = Record<typeof fields[number] | 'message', string>;
export type Plan = { branch: string; path: string; target: string | null };
export type Job = Plan & {
  state: 'running' | 'paused' | 'completed'; phase: 'reading' | 'synthesis' | 'writing';
  effort?: Effort; promptHash?: string;
  previousAnalysts?: { model: string; effort: Effort | 'default'; throughReport: number }[];
  measurements?: { candidates: number; located: number; calls: number; providerMs: number };
  model: string; binding: string; revision: string; head: string; languages: Languages;
  done: number; total: number; skipped: number; ticket: string; outputs: string[];
  reason?: string; summary?: Report;
  history?: boolean; histories?: HistoryStatus[];
  comparisons?: { done: number; total: number };
  recent?: string[]; active?: string[]; batches?: number;
  partial?: { specifications: string; architecture: string; batch: number }[];
};
export type Checkpoint = { job: Job; reports: Record<string, Report>; inventory?: Inventory };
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

export async function analyze(project: Project, inventory: Inventory, checkpoint: Checkpoint, program: CodexRequest['program'],
  save: () => void, signal: AbortSignal) {
  const { job, reports } = checkpoint;
  const prompts = auditPrompts(job.languages, !!job.history);
  if (!job.measurements || job.promptHash !== digest(JSON.stringify(prompts))) throw new Problem('auditConflict');
  const metrics = job.measurements;
  metrics.candidates = metrics.located = 0;
  const candidates = new Set<string>();
  const located = new Set<string>();
  const coverage: (Asset & { markers?: string[]; changes?: Change[]; historyPartial?: boolean })[] = [];
  const check = () => { if (signal.aborted) throw new Problem('providerFailed'); };
  const histories = new Map<string, ReturnType<typeof auditHistory>>();
  if (job.history) {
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
  const parts: Report[] = [];
  async function ask(evidence: unknown[]) {
    check();
    const input = JSON.stringify({ stage: 'discovery', phase: job.phase, revision: job.head, evidence });
    const key = digest(input);
    if (reports[key]) return reports[key];
    if (sensitive(input)) throw new Problem('inventoryRead');
    const started = performance.now();
    const instructions = job.phase === 'reading' ? prompts.reading : prompts.synthesis;
    const call = startCodex({ program, model: job.model, effort: job.effort, input, timeoutMs: 900000, instructions,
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
  check();
  job.phase = 'writing';
  save();
  verifyCheckout(job);
  const summary = level[0]!;
  const id = job.branch.split('-').at(-1)!.toUpperCase();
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
  const { requirements, definitions, architecture } = auditMarkers(id, summary, parts);
  write('docs/specs/audit-' + id + '.md', '---\n' + stringify({ id: spec, title: 'Observed behavior', status: 'draft',
    parent: null, revision: 1, locale: job.languages.code === 'fr' ? 'fr-FR' : 'en-US' }) + '---\n\n# [' + spec + '] Observed behavior\n\n' + header + requirements.join('\n\n') + '\n');
  write('docs/arch/audit-' + id + '.md', '# [' + spec + '] Architecture\n\n' + header + architecture);
  write('docs/audit-' + id + '.md', '# Consistency review\n\n' + header + summary.message + '\n\n## Discrepancies\n\n' +
    section('conflicts') + '\n## Test coverage\n\n' + section('tests') + '\n## Possible gaps\n\n' + section('gaps'));
  write('trace/audit-' + id + '.yaml', stringify({ revision: job.head, model: job.model, draft: spec, modules: inventory.modules,
    effort: job.effort ?? 'default', previous_analysts: job.previousAnalysts, prompt_sha256: job.promptHash, measurements: metrics,
    unlocated: [...definitions].filter(([line]) => !located.has(line)).map(([, marker]) => marker),
    history: job.history ? [...histories.values()].map(h => ({ ...h.record, ...h.status() })) : undefined,
    files: coverage.map(file => file.markers && [summary, ...parts].some(p => p.tests.includes(file.path))
      ? { ...file, proposed_specs: [spec] } : file), suggested_test_links: summary.tests }, { aliasDuplicateObjects: false }));
  if (summary.gaps.trim() && job.target) {
    // Defer workflow snapshot creation until adoption. The original knowledge store stays read-only.
    const { ticket, body } = prepareTask(project, { type: 'technical', branch: job.target, title: 'Review missing tests for ' + spec,
      description: header + summary.gaps }, job.ticket, null, [], true);
    write('tickets/' + job.ticket + '/ticket.md', '---\n' + stringify({ ...ticket, specs: [spec] }) + '---\n' + body);
  }
  delete job.partial;
  Object.assign(job, { outputs, summary, state: 'completed' });
  save();
}

export function newJob(plan: Plan, head: string, revision: string, model: string, binding: string, languages: Languages, total: number,
  history: boolean, effort?: Effort): Job {
  return { ...plan, head, revision, model, binding, languages, total, history, effort,
    promptHash: digest(JSON.stringify(auditPrompts(languages, history))),
    measurements: { candidates: 0, located: 0, calls: 0, providerMs: 0 }, state: 'running', phase: 'reading', done: 0,
    skipped: 0, outputs: [], ticket: 'DV-' + randomUUID() };
}
