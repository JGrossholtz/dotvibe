import { configHome } from './paths.js';
import { mkdirSync, readFileSync, realpathSync, rmdirSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { parse, stringify } from 'yaml';
import { Problem } from './errors.js';
import { commonDir, git } from './git.js';
import { exists, type Project, validId, writeAtomic } from './tickets.js';
import { canonical, contains, privateDirectory } from './worker.js';

export type Storage = NonNullable<Project['storage']>;
export type Registration = {
  id: string; repository: string; common: string; storage: Storage; knowledge: string;
};

export function storageMode(value: string): Storage {
  if (value === 'embedded' || value === 'external-local' || value === 'external-git') return value;
  throw new Problem('storageMode');
}

function registrations(home: string): Registration[] {
  const path = join(configHome(home), 'projects.yaml');
  if (!exists(path, 'file')) return [];
  try {
    const data = parse(readFileSync(path, 'utf8'), { maxAliasCount: 0 });
    if (data?.schema_version === 1 && Array.isArray(data.projects)
        && data.projects.every((p: Registration) => typeof p.id === 'string' && validId(p.id)
          && [p.repository, p.common, p.knowledge].every(isAbsolute) && storageMode(p.storage))) {
      return data.projects;
    }
  } catch {
    // Invalid local state must not cause a fallback into the code repository.
  }
  throw new Problem('projectMismatch');
}

export function registration(home: string, repo: string) {
  const records = registrations(home);
  if (!records.length) return;
  const common = commonDir(repo);
  const matches = records.filter(p => p.common === common || p.repository === repo);
  if (!matches.length) return;
  const [record] = matches;
  if (!record || matches.length > 1 || record.common !== common || canonical(record.knowledge) !== record.knowledge
      || canonical(record.repository) !== record.repository || commonDir(record.repository) !== common) {
    throw new Problem('projectMismatch');
  }
  return record;
}

export function register(home: string, entry: Registration, initialize: () => void) {
  privateDirectory(home);
  privateDirectory(configHome(home));
  const file = join(configHome(home), 'projects.yaml');
  const lock = file + '.lock';
  try {
    mkdirSync(lock);
  } catch {
    throw new Problem('workspaceBusy');
  }
  try {
    const projects = registrations(home);
    if (projects.some(p => p.common === entry.common || p.knowledge === entry.knowledge)) {
      throw new Problem('projectMismatch');
    }
    initialize();
    writeAtomic(file, stringify({ schema_version: 1, projects: [...projects, entry] }));
  } finally {
    rmdirSync(lock);
  }
}

export function checkLocation(repo: string, knowledge: string, home: string, mode: Storage) {
  if (mode === 'embedded') {
    if (knowledge !== join(repo, '.vibe')) throw new Problem('projectMismatch');
    return;
  }
  if ([repo, home, commonDir(repo)].some(dir => contains(dir, knowledge) || contains(knowledge, dir))) {
    throw new Problem('storageOverlap');
  }
  if (mode === 'external-git') {
    const docs = join(knowledge, '..');
    const root = git(docs, ['rev-parse', '--show-toplevel']);
    if (!root || realpathSync(root) !== docs || knowledge !== join(docs, '.vibe')
        || commonDir(docs) === commonDir(repo) || contains(docs, home) || contains(docs, repo)) {
      throw new Problem('knowledgeRepo');
    }
  }
}

export function resolveProject(repo: string, home: string, requested?: string): Project {
  const top = git(repo, ['rev-parse', '--show-toplevel']);
  if (!top) throw new Problem('invalidRepo');
  const checkout = realpathSync(top);
  const record = registration(home, checkout);
  if (!record) return { repo: checkout, knowledge: requested ?? join(checkout, '.vibe') };
  const { repository, knowledge, storage } = record;
  if (requested && canonical(requested) !== knowledge) throw new Problem('projectMismatch');
  checkLocation(repository, knowledge, canonical(home), storage);
  const file = join(knowledge, 'project.yaml');
  if (!exists(file, 'file')) throw new Problem('projectMismatch');
  try {
    const data = parse(readFileSync(file, 'utf8'), { maxAliasCount: 0 });
    if (data?.id === record.id && data.storage === storage && data.schema_version === 1) {
      if (storage === 'external-git') {
        const branch = git(knowledge, ['symbolic-ref', '-q', '--short', 'HEAD']);
        if (!branch || data.knowledge?.branch_mapping?.[data.source?.default_branch] !== branch) {
          throw new Problem('knowledgeBranch');
        }
      }
      return { repo: repository, knowledge, storage };
    }
  } catch (error) {
    if (error instanceof Problem) throw error;
    // Report the mismatch without printing the stored manifest.
  }
  throw new Problem('projectMismatch');
}
