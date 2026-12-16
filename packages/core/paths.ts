import { hash } from 'node:crypto';
import { homedir } from 'node:os';
import { lstatSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { Problem } from './errors.js';
import { commonDir, git } from './git.js';

export function canonical(path: string): string {
  if (lstatSync(path, { throwIfNoEntry: false })) return realpathSync(path);
  if (dirname(path) === path) throw new Problem('unsafePath');
  return join(canonical(dirname(path)), basename(path));
}

export function contains(root: string, child: string): boolean {
  const part = relative(root, child);
  return part !== '..' && !part.startsWith('..' + sep) && !isAbsolute(part);
}

function base(name: string, fallback: string) {
  const value = process.env['XDG_' + name + '_HOME'];
  return canonical(value && isAbsolute(value) ? resolve(value) : join(homedir(), fallback));
}

function projects(root: string) {
  return join(root, 'dotvibe', 'projects');
}

export function projectHome(repo: string, override?: string) {
  if (override !== undefined || process.platform !== 'linux') return resolve(override ?? join(homedir(), '.dotvibe'));
  const checkout = git(repo, ['rev-parse', '--show-toplevel']);
  if (!checkout) throw new Problem('invalidRepo');
  const common = commonDir(repo);
  const name = basename(dirname(common)).replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 48) || 'project';
  const key = name + '-' + hash('sha256', common).slice(0,12);
  const data = join(projects(base('DATA','.local/share')),key);
  const {config,state,cache,runtime} = workerPaths(data);
  const roots = [common];
  if (basename(common) === '.git') roots.push(dirname(common));
  const dirs = [data, config, state, cache];
  if (runtime !== join(state, 'runtime')) dirs.push(runtime);
  if (dirs.some((dir, i) => dirs.some((other, j) => i !== j && contains(dir, other)))) {
    throw new Problem('workerHome');
  }
  for (const dir of new Set([...dirs, runtime])) {
    const stat = lstatSync(dir,{throwIfNoEntry:false});
    if (canonical(dir) !== dir || contains(realpathSync(checkout), dir) || roots.some(root=>contains(root,dir) || contains(dir,root)) ||
        (stat && (!stat.isDirectory() || stat.uid !== process.getuid!() || (stat.mode & 0o077)))) {
      throw new Problem('workerHome');
    }
  }
  return data;
}

// Explicit homes retain their historical, self-contained layout.
export function workerPaths(home: string) {
  const key = basename(home);
  if (process.platform !== 'linux' || !/-[a-f0-9]{12}$/.test(key) ||
      dirname(home) !== projects(base('DATA','.local/share'))) {
    const runtime = join(home,'runtime');
    return {layout:'custom', key, config:home, data:home, state:home, cache:join(home,'cache'), runtime,
      database:join(runtime,'runtime.sqlite')};
  }
  const config = join(projects(base('CONFIG','.config')),key);
  const state = join(projects(base('STATE','.local/state')),key);
  const cache = join(projects(base('CACHE','.cache')),key);
  const env = process.env.XDG_RUNTIME_DIR;
  const dir = env && isAbsolute(env) ? lstatSync(env,{throwIfNoEntry:false}) : undefined;
  const runtime = env && dir?.isDirectory() && dir.uid === process.getuid!() && !(dir.mode & 0o077)
    ? join(projects(realpathSync(env)),key) : join(state,'runtime');
  return {layout:'xdg', key, config, data:home, state, cache, runtime, database:join(home,'runtime.sqlite')};
}

export function configHome(home: string) {
  return workerPaths(home).config;
}
