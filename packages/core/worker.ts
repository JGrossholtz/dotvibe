import { canonical, contains, configHome } from './paths.js';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse, stringify } from 'yaml';
import { Problem } from './errors.js';
import { exists, type Project } from './tickets.js';

export { canonical, contains } from './paths.js';

export function privateDirectory(path: string) {
  if (!exists(path, 'directory')) mkdirSync(path, { recursive: true, mode: 0o700 });
}

export function worker(project: Project, home: string) {
  const root = canonical(resolve(home));
  if (contains(realpathSync(project.repo), root) || contains(canonical(project.knowledge), root)) {
    throw new Problem('workerHome');
  }
  privateDirectory(root);
  privateDirectory(configHome(root));
  const file = join(configHome(root), 'worker.yaml');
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
