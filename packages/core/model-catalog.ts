import { configHome } from './paths.js';
import { join } from 'node:path';
import { parseDocument } from 'yaml';
import { digest } from './board.js';
import type { ModelCatalog, ProviderModels } from './agent-options.js';
import { claudeProgram, inspectClaude } from './claude.js';
import { inspectCodex } from './codex.js';
import { codexProgram } from './codex-process.js';
import { Problem } from './errors.js';
import { writeAtomic, type Project } from './tickets.js';
import { readKnowledge } from './workflow.js';

export type ModelCatalogView = ModelCatalog & { revision: string };

export function modelDiscovery(home: string, offline: boolean) {
  async function report(inspect: () => Promise<ProviderModels['models']>): Promise<ProviderModels> {
    try {
      const models = await inspect();
      return models.length ? { models } : { models, issue: 'empty' };
    } catch (e) {
      return { models: [], issue: e instanceof Problem ? e.code : 'providerFailed' };
    }
  }

  let pending: { project: Project; result: Promise<ModelCatalog> } | undefined;
  async function discover(project: Project): Promise<ModelCatalog> {
    if (pending?.project.repo === project.repo && pending.project.knowledge === project.knowledge) return pending.result;
    const result = Promise.all([
      report(async () => (await inspectCodex(codexProgram(project, home, undefined, offline))).options),
      report(() => inspectClaude(claudeProgram(project, home, undefined, offline)))
    ]).then(([codex, claude]) => ({ codex, claude }));
    pending = { project, result };
    try { return await result; }
    finally { if (pending?.result === result) pending = undefined; }
  }
  async function view(project: Project, change?: { runner: unknown; model: unknown; revision: string },
    permitted = () => true): Promise<ModelCatalogView> {
    const file = 'worker.yaml';
    const raw = readKnowledge(configHome(home), file);
    const revision = digest(raw);
    if (change && change.revision !== revision) throw new Problem('concurrentEdit');
    const catalog = await discover(project);
    if (!change || !permitted()) return { ...catalog, revision };

    const { runner, model } = change;
    if ((runner !== 'codex' && runner !== 'claude') || typeof model !== 'string') throw new Problem('invalidRequest');
    const choice = catalog[runner].models.find(entry => entry.model === model);
    if (!choice) throw new Problem('modelUnavailable');
    if (readKnowledge(configHome(home), file) !== raw) throw new Problem('concurrentEdit');
    if (choice.allowed) return { ...catalog, revision };
    const settings = parseDocument(raw);
    const path = ['runners', runner, 'models'];
    if (settings.hasIn(path)) settings.addIn(path, model);
    else settings.setIn(path, [model]);
    const updated = settings.toString();
    writeAtomic(join(configHome(home), file), updated);
    return { ...catalog, [runner]: { models: catalog[runner].models.map(entry =>
      entry === choice ? { ...entry, allowed: true } : entry) }, revision: digest(updated) };
  }
  return view;
}
