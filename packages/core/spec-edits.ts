import { randomUUID } from 'node:crypto';
import { markerBook, type MarkerBook } from './marker-book.js';
import { markerKey } from './markers.js';
import type { Project } from './tickets.js';
import { lstatSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { parseDocument } from 'yaml';
import { digest } from './board.js';
import { changes } from './checkpoint.js';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import { fingerprint } from './fingerprint.js';
import { git } from './git.js';
import { exclusion, hasFilters } from './inventory.js';
import { agentTool, type projectSources } from './project-sources.js';
import { criteria, specSource } from './requirements.js';
import { markdownDiff, requirementChanges } from './spec-history.js';
import { specTree } from './spec-tree.js';
import type { Workspace } from './worktrees.js';

const string = { type: 'string' };
const edit = agentTool('edit_specification',
  'Draft one change under .vibe/docs/specs/. Existing file: replace one unique literal before in the Markdown body with after. Revision and draft status are automatic. New file: use empty before and complete Markdown in after with YAML id, title, revision: 1, status: draft and optional parent. For a new document use id: SPEC-NEW-DOMAIN.TOPIC and # [SPEC-NEW-DOMAIN.TOPIC] Title. For new rules use ## [REQ-NEW-DOMAIN.TOPIC:ACTION.CASE] — Title. Topic and case are optional. Propose uppercase English names separated by hyphens. The worker assigns numbers. Preserve existing numeric prefixes across renames. Repeat for each file or fragment. Only edits from this turn accompany a proposal.',
  { path: string, before: string, after: string }, ['path','before','after']);

type Edits = { path: string; spec: string; requirements: string[]; raw: string; patch: string }[];
const invalid = (): never => { throw new Problem('invalidChange'); };
const permitted = (path: string) => /^\.vibe\/docs\/specs\/(?:[\w-]+\/)*[\w-][\w.-]*\.md$/.test(path)
  && !exclusion(path, 0) && !sensitive(path);

export function specEditor(sources: ReturnType<typeof projectSources>, project?: Project, db?: DatabaseSync) {
  let book: MarkerBook | undefined;
  const issued = new Set<string>();
  const names = new Map<string, string>();
  function assign(text: string) {
    if (!project || !db || !text.includes('-NEW-')) return text;
    book ??= markerBook(db, project, sources.paths.filter(p => p.startsWith('.vibe/docs/specs/') && p.endsWith('.md')).map(p => sources.read(p)));
    const result = text.replace(/\b(SPEC|REQ)-NEW-([A-Z0-9.:-]+)/g, (original, kind, path) => {
      const value = names.get(original) ?? book!(kind, path, randomUUID());
      names.set(original, value);
      issued.add(markerKey(value));
      return value;
    });
    // Store numeric keys in YAML. Descriptive names live in the Markdown.
    return result.replace(/^(id|parent): (SPEC-\d{4,}-[A-Z0-9.-]+)$/gm, (_, field, name) => field + ': ' + markerKey(name));
  }
  const drafts = new Map<string, string>();
  const failed = new Set<unknown>();
  function call(name: string, args: Record<string, unknown>) {
    const { path, before, after } = args;
    if (name === 'read_source' && typeof path === 'string' && drafts.has(path)) {
      return sources.call(name, args, drafts.get(path));
    }
    if (name !== edit.name) return sources.call(name, args);
    failed.add(path);
    if (typeof path !== 'string' || !permitted(path) || typeof before !== 'string' || typeof after !== 'string'
        || Object.keys(args).length !== 3 || before === after || sensitive(before + '\n' + after)
        || after.includes('\0') || after.length > 128000) return invalid();
    const original = sources.paths.includes(path) ? sources.read(path) : undefined;
    const previous = drafts.get(path) ?? original;
    const replacement = assign(after);
    let raw = replacement;
    if (previous !== undefined) {
      const current = specSource(path, previous);
      if (!current || !before || !current.body.includes(before) || current.body.indexOf(before) !== current.body.lastIndexOf(before)) return invalid();
      const header = parseDocument(previous.slice(4, previous.indexOf('\n---\n', 4)));
      if (!drafts.has(path)) {
        header.set('revision', Number(current.header.revision) + 1);
        header.set('status', 'draft');
        header.delete('approval');
      }
      raw = '---\n' + header.toString() + '---\n' + current.body.replace(before, () => replacement);
      const old = [...criteria(current.body)];
      const ids = new Set([...criteria(raw)].map(r => r.id));
      if (old.some(r => !ids.has(r.id))) return invalid();
    } else if (before) return invalid();
    const next = specSource(path, raw);
    if (!next || next.header.status !== 'draft' || next.header.approval != null || !next.body.trim()
        || (!original && next.header.revision !== 1) || sensitive(raw) || Buffer.byteLength(raw) > 512000) return invalid();
    if (project && db) {
      const prior = original ? specSource(path, original) : undefined;
      const known = new Set(prior ? [...criteria(prior.body)].map(r => r.id) : []);
      if (!prior && /^SPEC-\d{4,}$/.test(String(next.header.id)) && !issued.has(String(next.header.id))) return invalid();
      const heading = /^# \[(SPEC-\d{4,}-[^\]]+)\]/m.exec(next.body)?.[1];
      if (heading && markerKey(heading) !== next.header.id) return invalid();
      for (const rule of criteria(next.body)) {
        if (/^REQ-\d{4,}$/.test(rule.id) && !known.has(rule.id) && !issued.has(rule.id)) return invalid();
      }
    }
    drafts.set(path, raw);
    failed.delete(path);
    return { path, id: next.header.id, revision: next.header.revision, pending_review: true };
  }

  function save(db: DatabaseSync) {
    if (failed.size) return invalid();
    if (!drafts.size) return;
    const docs = new Map<string, NonNullable<ReturnType<typeof specSource>>>();
    for (const path of sources.paths) {
      if (!path.startsWith('.vibe/docs/specs/') || !path.endsWith('.md')) continue;
      const source = specSource(path, sources.read(path));
      if (source) docs.set(path, source);
    }
    const original = specTree(docs.values());
    for (const [path, raw] of drafts) docs.set(path, specSource(path, raw)!);
    const proposed = specTree(docs.values());
    const changes: Edits = [];
    for (const [path, raw] of drafts) {
      const spec = String(docs.get(path)!.header.id);
      const prior = original.docs.get(spec);
      const requirements = requirementChanges(prior ?? { requirements: [] }, proposed.show(spec)).map(r => r.id);
      const before = sources.local(path) ? '' : prior?.raw ?? '';
      const diff = markdownDiff(before, raw);
      const start = diff.indexOf('\n@@ ');
      if (start < 0) return invalid();
      const patch = ['diff --git a/' + path + ' b/' + path, ...(before ? [] : ['new file mode 100644']),
        '--- ' + (before ? 'a/' + path : '/dev/null'), '+++ b/' + path, diff.slice(start + 1)].join('\n');
      changes.push({ path, spec, raw, requirements, patch });
    }
    const data = JSON.stringify(changes);
    if (Buffer.byteLength(data) > 2 * 1024 * 1024) return invalid();
    const key = digest(data);
    db.exec('CREATE TABLE IF NOT EXISTS spec_edits (digest TEXT PRIMARY KEY, drafts TEXT NOT NULL)');
    db.prepare('INSERT OR IGNORE INTO spec_edits VALUES (?, ?)').run(key, data);
    return key;
  }
  return { tools: [...sources.tools, edit], call, save };
}

function load(db: DatabaseSync, key: string): Edits {
  const data = db.prepare('SELECT drafts FROM spec_edits WHERE digest = ?').get(key)?.drafts;
  if (typeof data !== 'string' || digest(data) !== key) throw new Problem('reviewChanged');
  return JSON.parse(data);
}

export function previewEdits(db: DatabaseSync, key: string) {
  return load(db, key).map(({ raw, ...view }) => view);
}

// The agent cannot write a ref. Build the exact tree in a private index after the owner's decision.
export function commitEdits(db: DatabaseSync, key: string, workspace: Workspace, expected: string) {
  const root = workspace.path;
  const edits = load(db, key);
  const stale = (): never => { throw new Problem('reviewChanged'); };
  const clean = () => {
    if (git(root, ['rev-parse', 'HEAD']) !== expected || git(root, ['symbolic-ref', 'HEAD']) !== 'refs/heads/' + workspace.branch ||
        changes(workspace, expected).workspace_state !== 'clean' || hasFilters(root)) stale();
  };
  clean();
  const temp = mkdtempSync(join(tmpdir(), 'dotvibe-spec-'));
  const index = join(temp, 'index');
  try {
    if (git(root, ['read-tree', expected], { index }) === null) stale();
    for (const { path, raw } of edits) {
      if (!permitted(path)) return invalid();
      let full = root;
      for (const part of path.split('/')) {
        full = join(full, part);
        const stat = lstatSync(full, { throwIfNoEntry: false });
        if (stat && (full === join(root, path) ? !stat.isFile() : !stat.isDirectory())) stale();
      }
      const entry = git(root, ['ls-tree', expected, '--', path]);
      if (entry === null || (entry ? !entry.startsWith('100644 blob ') : lstatSync(full, { throwIfNoEntry: false }))) stale();
      const blob = git(root, ['hash-object', '-w', '--stdin'], { input: raw })?.trim();
      if (!blob || git(root, ['update-index', '--add', '--cacheinfo', '100644', blob, path], { index }) === null) stale();
    }
    const tree = git(root, ['write-tree'], { index })?.trim() || stale();
    const trailers = edits.flatMap(e => ['Spec: ' + e.spec, ...e.requirements.map(id => 'Requirement: ' + id)]);
    const message = ['docs(spec): update requirements for ' + workspace.id, '',
      'Record the specification changes reviewed by the ticket owner.', '', 'Ticket: ' + workspace.id, ...trailers].join('\n');
    const commit = git(root, ['-c', 'user.name=dotvibe', '-c', 'user.email=dotvibe@localhost',
      'commit-tree', tree, '-p', expected, '-m', message], {})?.trim() || stale();
    clean();
    if (git(root, ['read-tree', '-m', '-u', expected, commit], {}) === null) stale();
    if (git(root, ['update-ref', 'refs/heads/' + workspace.branch, commit, expected], {}) === null) {
      git(root, ['read-tree', '-m', '-u', commit, expected], {});
      stale();
    }
    return { commit, workspace_digest: digest(JSON.stringify(fingerprint(workspace))) };
  } finally { rmSync(temp, { recursive: true, force: true }); }
}
