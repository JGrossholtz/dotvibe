import type { DatabaseSync } from 'node:sqlite';
import { Problem } from './errors.js';
import type { Project } from './tickets.js';

export type Languages = { chat: 'fr' | 'en'; code: 'fr' | 'en' };
export function languages(db: DatabaseSync, project: Project, update?: Record<string, unknown>) {
  const key = JSON.stringify([project.repo, project.knowledge]);
  db.exec('CREATE TABLE IF NOT EXISTS project_languages (project TEXT PRIMARY KEY, chat TEXT, code TEXT)');
  if (update) {
    const { chat, code } = update;
    if ((chat !== 'en' && chat !== 'fr') || (code !== 'en' && code !== 'fr')) throw new Problem('invalidRequest');
    db.prepare('INSERT OR REPLACE INTO project_languages VALUES (?, ?, ?)').run(key, chat, code);
  }
  return db.prepare('SELECT chat, code FROM project_languages WHERE project=?').get(key) as Languages | undefined;
}

export function languagePolicy(value?: Languages) {
  if (!value) return '';
  const names = { en: 'US English', fr: 'French' };
  return 'Use ' + names[value.chat] + ' for user-facing messages and explanations. Use ' + names[value.code] +
    ' for new code identifiers, comments and project documents. Preserve existing APIs, IDs, paths, syntax, response schemas and literal protocol values.';
}
