import { lstatSync, realpathSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { git } from './git.js';
import { Problem } from './errors.js';
import type { Project } from './tickets.js';

export const categories = ['specs', 'architecture', 'tests', 'docs', 'source'] as const;
export type Category = typeof categories[number];
export type Asset = { path: string; kind: Category; module: string; oid?: string; bytes: number; knowledge?: boolean; excluded?: string };
type Module = { path: string; pin: string; head?: string; inspected?: string; state: 'available' | 'missing' | 'modified' | 'different' | 'inconsistent'; selected: boolean };
const safe = (path: string) => !/[\x00-\x1f\\\ufffd]/.test(path) && !path.split('/').some(s => !s || s === '..' || s === '.' || s === '.git');
const limit = { maxBuffer: 64 * 1024 * 1024 };
export function category(path: string): Category {
  if (/(^|\/)(__tests__|tests?)\//i.test(path)) return 'tests';
  if (!/\.(md|rst|adoc|txt)$/i.test(path) &&
      /(^|\/)spec\/|(^|\/)test_|[._-](spec|tests?)\.[^/]+$|Test\.(java|kt|cs)$/.test(path)) return 'tests';
  if (/(^|\/)(specs?|specifications?|requirements?)([./_-]|$)/i.test(path)) return 'specs';
  if (/(^|\/)(arch|architecture|adr|detailed_design|design)([./_-]|$)|\.(puml|drawio|mmd)$/i.test(path)) return 'architecture';
  if (/^docs\/|\.(md|rst|txt|adoc)$/i.test(path)) return 'docs';
  return 'source';
}

export function exclusion(path: string, bytes: number) {
  if (/(^|\/)(\.env([.-]|$)|\.npmrc|\.netrc|\.ssh|\.aws|credentials?|secrets?|id_rsa|auth\.json)|\.(pem|key|p12|pfx|kdbx)$/i.test(path)) return 'private';
  if (/(^|\/)(?:exports?|backups?|dumps?|emulators?_data|\.firebase|\.claude|\.codex|\.ssh)(\/|$)|(?:service[-_]?account|google-services\.json|GoogleService-Info\.plist)|\.(?:log|csv|tsv|sql|db|sqlite3?|ndjson|jsonl|jks|keystore|mobileprovision|swp)$/i.test(path)) return 'private';
  if (/\.(png|jpe?g|gif|webp|pdf|zip|gz|class|exe|so|dll|woff2?|mp[34]|bin|wasm|otf|ttf|jar|aab|apk|dylib|ico)$/i.test(path)) return 'binary';
  if (bytes > 8 * 1024 * 1024) return 'large';
  return undefined;
}

// A configured clean or smudge command may execute during status or checkout.
export function hasFilters(repo: string) {
  const keys = git(repo, ['config', '--name-only', '--list', '-z'], limit);
  if (keys === null) throw new Problem('inventoryRead');
  return keys.split('\0').some(k => /^filter\..+\.(clean|smudge|process)$/i.test(k));
}

export function inventory(project: Project, selected: string[] = []) {
  const files: Asset[] = [], modules: Module[] = [];
  const head = git(project.repo, ['rev-parse', '--verify', 'HEAD']);
  const root = realpathSync(project.repo);
  function scan(repo: string, prefix: string, commit: string) {
    const tree = git(repo, ['ls-tree', '-rlz', commit], limit);
    if (tree === null) throw new Problem('inventoryRead');
    const config = git(repo, ['config', '--no-includes', '--blob', commit + ':.gitmodules', '-z', '--get-regexp', '^submodule\\..*\\.path$'], limit);
    const declared = new Set((config ?? '').split('\0').filter(Boolean).map(s => s.slice(s.indexOf('\n') + 1)));
    const full = (name: string) => prefix ? prefix + '/' + name : name;
    for (const row of tree.split('\0')) {
      if (!row) continue;
      const match = /^(\d+) \w+ ([a-f0-9]+)\s+(-|\d+)\t(.*)$/s.exec(row);
      if (!match) throw new Problem('inventoryRead');
      const [, mode, oid, size, name] = match;
      if (!safe(name!)) throw new Problem('inventoryRead');
      const path = full(name!);
      if (mode === '160000') {
        const module: Module = { path, pin: oid!, state: declared.delete(name!) ? 'missing' : 'inconsistent', selected: false };
        modules.push(module);
        const dir = join(root, path);
        if (module.state === 'inconsistent' || !lstatSync(dir, { throwIfNoEntry: false })?.isDirectory() ||
            realpathSync(dir) !== dir || !lstatSync(join(dir, '.git'), { throwIfNoEntry: false })) continue;
        const actual = git(dir, ['rev-parse', '--verify', 'HEAD']);
        if (!actual || git(dir, ['rev-parse', '--show-toplevel']) !== dir.replaceAll('\\', '/')) { module.state = 'inconsistent'; continue; }
        module.head = actual;
        const status = hasFilters(dir) ? null : git(dir, ['status', '--porcelain', '--ignore-submodules=all'], {});
        module.state = status === null ? 'inconsistent' : actual !== oid ? 'different' : status ? 'modified' : 'available';
        if (selected.includes(path) && module.state !== 'inconsistent') {
          module.selected = true;
          // Reproduce the parent commit without moving the developer's checkout or fetching a missing object.
          module.inspected = actual !== oid && git(dir, ['cat-file', '-t', oid!]) === 'commit' ? oid! : actual;
          scan(dir, path, module.inspected);
        }
        continue;
      }
      if (name!.startsWith('.vibe/') && !/^\.vibe\/(docs|tests)\//.test(name!)) continue;
      files.push({ path, kind: category(name!), module: prefix, oid, bytes: Number(size),
        excluded: mode !== '100644' && mode !== '100755' ? 'link' : exclusion(path, Number(size)) });
    }
    for (const name of declared) if (safe(name)) modules.push({ path: full(name), pin: '', state: 'inconsistent', selected: false });
    const extra = git(repo, ['ls-files', '--others', '--exclude-standard', '-z'], limit);
    if (extra === null) throw new Problem('inventoryRead');
    for (const name of extra.split('\0')) {
      if (!safe(name) || name.startsWith('.vibe/')) continue;
      const file = join(repo, name);
      const stat = lstatSync(file, { throwIfNoEntry: false });
      if (stat?.isFile() && realpathSync(file) === file) files.push({
        path: full(name), kind: category(name), module: prefix, bytes: stat.size, excluded: 'uncommitted'
      });
    }
  }
  if (head) scan(root, '', head);
  const known = new Set(files.map(item => item.path));
  // Local and external knowledge may have no source Git object. Inventory only, never implicit provider input.
  function inspect(name: string) {
    const path = join(project.knowledge, name);
    if (!lstatSync(path, { throwIfNoEntry: false })?.isDirectory() || realpathSync(path) !== resolve(path)) return;
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const file = name + '/' + entry.name;
      if (!safe(file)) continue;
      if (entry.isDirectory()) inspect(file);
      if (!entry.isFile()) continue;
      const key = (resolve(project.knowledge) === join(root, '.vibe') ? '.vibe/' : '@knowledge/') + file;
      if (!known.has(key)) files.push({ path: key, kind: category(file), module: '', bytes: 0, knowledge: true, excluded: 'uncommitted' });
    }
  }
  inspect('docs');
  inspect('tests');
  return { head, modules, files, dirty: hasFilters(root) || git(root, ['status', '--porcelain', '--ignore-submodules=all', '--untracked-files=no'], {}) !== '' };
}
export type Inventory = ReturnType<typeof inventory>;
