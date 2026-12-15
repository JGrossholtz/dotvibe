import { lstatSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { digest } from './board.js';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import { git } from './git.js';
import { exclusion, type Asset, type Inventory } from './inventory.js';
import { specifications } from './requirements.js';
import type { Project } from './tickets.js';

const string = { type: 'string' };
const offset = { type: 'integer', minimum: 0 };
export function agentTool(name: string, description: string, properties: object, required: string[]) {
  return { type: 'function', name, description, inputSchema: { type: 'object', additionalProperties: false, properties, required } };
}
const tools = [
  agentTool('project_files', 'List project text files, including specifications and submodules. Filter by path substring or literal file contents (contains). Use next as offset for more paths.',
    { path: string, contains: string, offset }, []),
  agentTool('read_source', 'Read a project file by exact project_files path. Use next as character offset to continue.',
    { path: string, offset }, ['path'])
];

const limit = { maxBuffer: 64 * 1024 * 1024 };
const deny = (): never => { throw new Problem('providerScope'); };
type File = { repo: string; oid: string; text?: string };

// Only immutable blobs travel across the provider boundary. Never resolve a model-supplied path on disk.
export function projectSources(project: Project, revision: string) {
  const files = new Map<string, File>();
  const unavailable: string[] = [];
  const repositories = new Map<string, { prefix: string; commit: string }>();
  const root = realpathSync(project.repo);
  function collect(repo: string, prefix: string, commit: string) {
    const raw = git(repo, ['ls-tree', '-rlz', commit], limit);
    if (raw === null) throw new Problem('inventoryRead');
    repositories.set(repo, { prefix, commit });
    for (const entry of raw.split('\0')) {
      if (!entry) continue;
      const match = /^(\d+) \w+ ([a-f0-9]+)\s+(-|\d+)\t(.+)$/s.exec(entry);
      if (!match) throw new Problem('inventoryRead');
      const [, mode, oid, bytes, name] = match;
      const path = prefix + name;
      if (/[\x00-\x1f\\:\ufffd]/.test(path) || path.split('/').some(s => !s || s === '.' || s === '..' || s === '.git')
          || sensitive(path) || (name!.startsWith('.vibe/') && !/^\.vibe\/(docs|tests)\//.test(name!))) continue;
      if (mode === '160000') {
        const dir = join(root, path);
        if (!lstatSync(dir, { throwIfNoEntry: false })?.isDirectory() || realpathSync(dir) !== dir ||
            !lstatSync(join(dir, '.git'), { throwIfNoEntry: false }) ||
            git(dir, ['rev-parse', '--show-toplevel']) !== dir.replaceAll('\\', '/') ||
            git(dir, ['cat-file', '-t', oid!]) !== 'commit') unavailable.push(path);
        else collect(dir, path + '/', oid!);
      } else if ((mode === '100644' || mode === '100755') && !exclusion(path, Number(bytes))) {
        files.set(path, { repo, oid: oid! });
      }
    }
  }
  collect(root, '', revision);
  // A freshly initialized project may keep its specifications outside the target commit.
  for (const source of specifications(project.knowledge)) {
    const path = '.vibe/' + source.file;
    if (!files.has(path) && !exclusion(path, Buffer.byteLength(source.raw)) && !sensitive(path + '\n' + source.raw)) {
      files.set(path, { repo: root, oid: source.sha256, text: source.raw });
    }
  }
  const paths = [...files.keys()].sort();
  const scope = { revision, files: paths.length, unavailable,
    digest: digest(JSON.stringify(paths.map(path => [path, files.get(path)!.oid]))) };

  function read(path: string) {
    const file = files.get(path);
    if (!file) return deny();
    const raw = file.text ?? git(file.repo, ['cat-file', 'blob', file.oid], limit);
    if (raw === null || /[\0\ufffd]/.test(raw) || sensitive(raw)) return deny();
    return raw;
  }
  return { scope, ...sourceTools(paths, files, repositories, unavailable, read), read, paths,
    local: (path: string) => files.get(path)?.text !== undefined };
}

// Discovery must honor the original selection, even when the working tree or submodule HEAD has moved.
export function auditSources(project: Project, inventory: Inventory, content: (file: Asset) => string | undefined,
  reopen: string[] = []) {
  const extra = new Set(reopen);
  const selected = new Map(inventory.files.filter(f => f.oid && !sensitive(f.path)
    && (!f.excluded || (f.excluded === 'omitted' && extra.has(f.path) && !exclusion(f.path, f.bytes)))).map(f => [f.path, f]));
  const files = new Map<string, File>();
  const root = realpathSync(project.repo);
  const repositories = new Map([[root, { prefix: '', commit: inventory.head! }]]);
  for (const module of inventory.modules) {
    if (!module.selected || !module.inspected) continue;
    const repo = join(root, module.path);
    if (realpathSync(repo) !== repo) throw new Problem('unsafePath');
    repositories.set(repo, { prefix: module.path + '/', commit: module.inspected });
  }
  for (const [path, file] of selected) files.set(path, { repo: join(root, file.module), oid: file.oid! });
  return sourceTools([...files.keys()].sort(), files, repositories, [], path => {
    const file = selected.get(path);
    return file ? content(file) ?? deny() : deny();
  });
}

function sourceTools(paths: string[], files: Map<string, File>, repositories: Map<string, { prefix: string; commit: string }>,
  unavailable: string[], read: (path: string) => string) {
  // A content match is also a disclosure. Check each matching blob against the read policy.
  const readable = new Map<string, boolean>();
  function canMatch(path: string) {
    if (!readable.has(path)) {
      try { read(path); readable.set(path, true); }
      catch (error) {
        if (!(error instanceof Problem) || error.code !== 'providerScope') throw error;
        readable.set(path, false);
      }
    }
    return readable.get(path);
  }

  function search(needle: string) {
    const matches = new Set<string>();
    for (const [repo, { prefix, commit }] of repositories) {
      if (realpathSync(repo) !== repo) return deny();
      // Git returns 1 for a successful search with no matches.
      const names = git(repo, ['grep', '-IilzF', '--no-textconv', '-e', needle, commit, '--'], { ...limit, noMatch: true });
      if (names === null) throw new Problem('inventoryRead');
      for (const name of names.split('\0')) {
        if (!name.startsWith(commit + ':')) continue;
        const path = prefix + name.slice(commit.length + 1);
        if (files.get(path)?.repo === repo) matches.add(path);
      }
    }
    for (const [path, file] of files) if (file.text?.toLowerCase().includes(needle.toLowerCase())) matches.add(path);
    return matches;
  }
  function call(name: string, args: Record<string, unknown>, draft?: string) {
    const { path = '', offset = 0, contains = '' } = args;
    if (typeof path !== 'string' || typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset < 0 ||
        typeof contains !== 'string' || contains.length > 256 || contains.includes('\0') ||
        Object.keys(args).some(key => !['path','offset','contains'].includes(key))) return deny();
    if (name === 'read_source' && !contains) {
      const content = draft ?? read(path);
      const text = content.slice(offset, offset + 16000);
      return { path, text, next: offset + text.length < content.length ? offset + text.length : null };
    }
    if (name !== 'project_files') return deny();
    const matches = contains ? search(contains) : undefined;
    const page: string[] = [];
    let skipped = 0;
    for (const p of paths) {
      if (!p.includes(path) || (matches && (!matches.has(p) || !canMatch(p)))) continue;
      if (skipped++ < offset) continue;
      if (page.length === 100) return { paths: page, next: offset + page.length, unavailable };
      page.push(p);
    }
    return { paths: page, next: null, unavailable };
  }
  return { tools, call };
}
