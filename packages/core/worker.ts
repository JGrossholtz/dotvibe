import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parse, stringify } from 'yaml';
import { Problem } from './errors.js';
import { exists, type Project } from './tickets.js';

export function canonical(path: string): string {
  if (lstatSync(path, { throwIfNoEntry: false })) return realpathSync(path);
  if (dirname(path) === path) throw new Problem('unsafePath');
  return join(canonical(dirname(path)), basename(path));
}

export function contains(root: string, child: string): boolean {
  const part = relative(root, child);
  return part !== '..' && !part.startsWith('..' + sep) && !isAbsolute(part);
}

export function privateDirectory(path: string) {
  if (!exists(path, 'directory')) mkdirSync(path, { recursive: true, mode: 0o700 });
}

export function worker(project: Project, home: string) {
  const root = canonical(resolve(home));
  if (contains(realpathSync(project.repo), root) || contains(canonical(project.knowledge), root)) {
    throw new Problem('workerHome');
  }
  privateDirectory(root);
  const file = join(root, 'worker.yaml');
  if (!exists(file, 'file')) {
    const data = { schema_version: 1, id: 'worker-' + randomUUID() };
    writeFileSync(file, stringify(data), { flag: 'wx', mode: 0o600, flush: true });
  }
  try {
    const data = parse(readFileSync(file, 'utf8'), { maxAliasCount: 0 });
    if (data.schema_version === 1 && typeof data.id === 'string' && /^worker-[\w-]+$/.test(data.id)) {
      return { root, id: data.id as string };
    }
  } catch {
    // Never print private worker settings.
  }
  throw new Problem('workerHome');
}
