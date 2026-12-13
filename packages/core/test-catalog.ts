import { hash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { digest } from './board.js';
import { Problem } from './errors.js';
import { git } from './git.js';
import { fullId } from './revisions.js';
import { exists, type Project, validId } from './tickets.js';
import { decode, readKnowledge } from './workflow.js';

type Kind = 'unit' | 'integration' | 'manual' | 'agentic';
export type Definition = {
  id: string; kind: Kind; title: string; revision: number | string; file: string;
  setup: string; steps: string[]; expected: string; evidence: string;
  requirements: string[]; contracts: string[]; pins: Record<string, number>;
  source: string | null; release: string | null; scope: 'task' | 'release' | 'experiment'; mandatory: boolean;
  missing_source: boolean; digest: string;
};

const invalid = () => new Problem('invalidTest');
const textValue = (value: unknown): value is string => typeof value === 'string' && !!value.trim();
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(textValue);
const ids = (value: unknown): value is string[] => strings(value) && value.every(validId) && new Set(value).size === value.length;

// Project-relative test and contract paths identify inputs only. Never execute them during inspection.
export function inputDigest(root: string, name: string, size?: number) {
  let path = root;
  const parts = name.split('/');
  if (/[\\:\x00-\x1f]/.test(name) || parts.some(s => !s || ['.', '..', '.git', '.local'].includes(s.toLowerCase()))) {
    throw new Problem('unsafePath');
  }
  for (const [i, part] of parts.entries()) {
    path = join(path, part);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (!stat) return null;
    if (i === parts.length - 1 ? !stat.isFile() : !stat.isDirectory()) throw new Problem('unsafePath');
  }
  const bytes = readFileSync(path);
  return size !== undefined && bytes.length !== size ? null : hash('sha256', bytes);
}

function registration(file: string, raw: string, kind: Kind): Omit<Definition, 'digest' | 'missing_source'> {
  const data = decode(raw);
  const { id, revision, requirements, contracts = [], steps = [], source = null, title = id,
    setup = '', expected = '', evidence = '', release = null, scope = 'task', mandatory = true,
    spec_revisions: pins = {} } = data;
  if (!textValue(id) || !validId(id) || !file.endsWith('/' + id + '.yaml') || data.kind !== kind
      || typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1
      || !textValue(title) || typeof setup !== 'string' || typeof expected !== 'string' || typeof evidence !== 'string'
      || !ids(requirements) || !requirements.length || !strings(steps) || !strings(contracts)
      || contracts.some(c => !c.startsWith('docs/')) || (source !== null && !textValue(source))
      || (!source && (!steps.length || !expected.trim())) || typeof mandatory !== 'boolean'
      || (release !== null && (!textValue(release) || !validId(release))) || (scope !== 'task' && scope !== 'release' && scope !== 'experiment')
      || !pins || typeof pins !== 'object' || Array.isArray(pins)
      || Object.entries(pins).some(([k, v]) => !validId(k) || !Number.isSafeInteger(v) || v < 1)) throw invalid();
  return { id, kind, title, revision, file, requirements, contracts, steps, setup, expected, evidence,
    source, release, scope, mandatory, pins: pins as Record<string, number> };
}

function* markdown(file: string, raw: string) {
  const defaults = { file, setup: '', expected: '', evidence: '', contracts: [], pins: {},
    mandatory: true, release: null, scope: 'task' as const };
  if (file.startsWith('tests/manual/')) {
    for (const line of raw.split('\n')) {
      const match = /^\| ([A-Z]+-[\w-]+) \| ([^|]+) \| (.+) \|$/.exec(line.trimEnd());
      if (!match) continue;
      const id = match[1]!, requirements = match[2]!.split(',').map(s => s.trim());
      if (!ids(requirements)) throw invalid();
      const kind: Kind = id.startsWith('UT-') ? 'unit' : 'manual';
      yield { ...defaults, kind, title: id, id, revision: digest(line), requirements, steps: [match[3]!], source: null };
    }
  } else if (file.startsWith('tests/unit/')) {
    for (const section of raw.split(/^## /m).slice(1)) {
      const [heading, ...lines] = section.trim().split('\n');
      const match = /^((?:U|I)T-[\w-]+) · (.+)$/.exec(heading!);
      if (!match) continue;
      const id = match[1]!, body = lines.join('\n').trim();
      const kind: Kind = id.startsWith('IT-') ? 'integration' : 'unit';
      const requirements = [...new Set(body.split('\n')[0]!.match(/\b(?:REQ|DV)-[A-Z0-9]+-\d+\b/g) ?? [])];
      const source = /\]\(\.\.\/\.\.\/\.\.\/((?:test|tools|ci)\/[^)]+)\)/.exec(body)?.[1] ?? null;
      yield { ...defaults, kind, id, title: match[2]!, revision: digest(section.trim()), requirements,
        steps: [body], source };
    }
  }
}

export function testCatalog(project: Project) {
  const tests = new Map<string, Definition>();
  const root = project.knowledge;
  if (!exists(join(root, 'tests'), 'directory')) return tests;
  for (const kind of ['unit', 'manual', 'agentic'] as const) {
    const dir = 'tests/' + kind;
    if (!exists(join(root, dir), 'directory')) continue;
    for (const name of readdirSync(join(root, dir)).sort()) {
      if (name === 'result-template.yaml' || !/\.(md|yaml)$/.test(name)) continue;
      const file = dir + '/' + name;
      const raw = readKnowledge(root, file);
      const yaml = name.endsWith('.yaml');
      for (const entry of yaml ? [registration(file, raw, kind)] : markdown(file, raw)) {
        if (tests.has(entry.id)) throw invalid();
        const source = entry.source ? inputDigest(project.repo, entry.source) : undefined;
        tests.set(entry.id, { ...entry, missing_source: source === null,
          digest: digest(JSON.stringify([yaml ? digest(raw) : entry.revision, source])) });
      }
    }
  }
  return tests;
}

export function definition(project: Project, id: string) {
  const item = testCatalog(project).get(id);
  if (!item) throw new Problem('missingTest');
  return item;
}

export function archivedDefinition(oid: string, repo: string, id: string) {
  if (!fullId(oid) || !validId(id)) throw new Problem('invalidTest');
  const read = (file: string) => git(repo, ['cat-file', 'blob', oid + ':.vibe/' + file], {});
  for (const kind of ['unit', 'manual', 'agentic'] as const) {
    const file = 'tests/' + kind + '/' + id + '.yaml';
    const raw = read(file);
    if (raw !== null) return registration(file, raw, kind);
  }
  const file = 'tests/unit/README.md';
  const raw = read(file);
  if (raw) for (const item of markdown(file, raw)) if (item.id === id) return item;
  return null;
}
