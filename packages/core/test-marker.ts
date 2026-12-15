import { markerKey } from './markers.js';
import { chmodSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { Problem } from './errors.js';
import { git, repositoryRoot } from './git.js';
import { category } from './inventory.js';
import { currentSpecs } from './spec-tree.js';
import { exists, writeAtomic, type Project } from './tickets.js';

// Only a caller-selected test may change. Never derive a write path from a model response.
export function markTest(project: Project, requirement: string, path: string, apply: boolean) {
  requirement = markerKey(requirement);
  const owner = currentSpecs(project).owners.get(requirement);
  if (!owner) throw new Problem('missingRequirements');
  const root = repositoryRoot(project.repo);
  if (/[\x00-\x1f\\:]/.test(path) || path.split('/').some(s => !s || s === '.' || s === '..' || s === '.git')) {
    throw new Problem('unsafePath');
  }
  const file = join(root, path);
  const ext = extname(path).toLowerCase();
  const prefix = ['.py', '.sh', '.rb'].includes(ext) ? '#'
    : /^\.(?:[mc]?[jt]sx?|java|kt|cs|swift|c|cc|cpp|h|hpp|rs|go)$/.test(ext) ? '//' : null;
  if (!prefix || category(path) !== 'tests' || !exists(file, 'file') || realpathSync(file) !== file
      || git(root, ['ls-files', '-z', '--', ':(literal)' + path], {}) !== path + '\0') throw new Problem('unsafePath');
  const { mode, size } = statSync(file);
  if (size > 8 * 1024 * 1024) throw new Problem('invalidTest');
  const raw = readFileSync(file, 'utf8');
  if (/[\0\ufffd]/.test(raw)) throw new Problem('invalidTest');
  const rule = owner.requirements.find(item => item.id === requirement)!;
  const name = /^## \[([^\]]+)\]/.exec(rule.text)?.[1] ?? requirement;
  const spec = owner.marker ?? owner.id;
  const comment = prefix + ' [' + spec + '] [' + name + ']';
  const bom = raw.startsWith('\ufeff') ? '\ufeff' : '';
  const lines = raw.slice(bom.length).split(/\r?\n/);
  const present = lines.some(line => line.trim() === comment);
  if (apply && !present) {
    const newline = raw.includes('\r\n') ? '\r\n' : '\n';
    let index = lines[0]!.startsWith('#!') ? 1 : 0;
    // Keep an encoding declaration on the first or second line.
    if (prefix === '#') {
      for (let n = 0; n < 2; n++) if (/^\s*#.*coding[:=]/.test(lines[n] ?? '')) index = n + 1;
    }
    const offset = index ? raw.split('\n', index).join('\n').length + 1 : bom.length;
    const updated = raw.slice(0, offset) + (offset > raw.length ? newline : '') + comment + newline + raw.slice(offset);
    if (realpathSync(file) !== file || readFileSync(file, 'utf8') !== raw) throw new Problem('concurrentEdit');
    writeAtomic(file, updated);
    chmodSync(file, mode & 0o777);
  }
  return { path, comment, present, changed: apply && !present };
}
