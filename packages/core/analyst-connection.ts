import { configHome } from './paths.js';
import { parseDocument } from 'yaml';
import { delimiter, isAbsolute, join } from 'node:path';
import { digest } from './board.js';
import { inspectCodex } from './codex.js';
import { codexProgram } from './codex-process.js';
import { Problem } from './errors.js';
import { executable, withProgram, type Settings } from './provider-process.js';
import { writeAtomic, type Project } from './tickets.js';
import { readKnowledge } from './workflow.js';

// Only the daemon chooses a binary. A viewer can choose an advertised model, never a path or command.
export function analystConnection(project: Project, home: string, offline: boolean) {
  function info() {
    const raw = readKnowledge(configHome(home), 'worker.yaml');
    const doc = parseDocument(raw);
    if (doc.errors.length) throw new Problem('workerHome');
    const saved = doc.toJS({ maxAliasCount: 0 }).runners?.codex as Settings | undefined;
    const paths = saved ? [saved.executable] : offline ? [] :
      (process.env.PATH ?? '').split(delimiter).filter(isAbsolute).map(dir => join(dir, 'codex'));
    let found: { path: string; identity: string } | undefined;
    for (const file of paths) {
      try {
        const path = executable(project, home, file);
        found = withProgram(path, (_, identity) => ({ path, identity }));
        break;
      } catch { /* Missing or untrusted executable. */ }
    }
    const config = saved ?? { enabled: true, executable: found?.path, allow_network: true, use_cli_login: true, models: [] };
    const view = { revision: digest(JSON.stringify([raw, found])), path: found?.path, network: !!config.allow_network,
      local: !!config.use_cli_login, enabled: !!found && !!config.enabled && !(offline && config.allow_network) };
    return { doc, saved, config, view };
  }
  let checked: { revision: string; models: string[]; program: string } | undefined;
  async function change(revision: string, data: Record<string, unknown>, permitted: () => boolean) {
    const { view, doc, config, saved } = info();
    if (revision !== view.revision) throw new Problem('reviewChanged');
    if (!view.enabled) throw new Problem('providerDisabled');
    const program = codexProgram(project, home, undefined, offline, config);
    const binding = digest(JSON.stringify(program));
    if (data.action === 'inspect') {
      const models = (await inspectCodex(program)).catalog;
      if (!models.length) throw new Problem('modelUnavailable');
      if (!permitted() || info().view.revision !== revision) throw new Problem('reviewChanged');
      checked = { revision, models, program: binding };
      return { ...view, models };
    }
    if (data.action !== 'enable' || typeof data.model !== 'string' || !/^[\w][\w.:/-]{0,159}$/.test(data.model)
        || checked?.revision !== revision || checked.program !== binding || !checked.models.includes(data.model)) {
      throw new Problem('modelUnavailable');
    }
    const models = [...new Set([...(config.models ?? []), data.model])];
    if (saved) doc.setIn(['runners', 'codex', 'models'], models);
    else doc.setIn(['runners', 'codex'], { ...config, models });
    if (!permitted() || info().view.revision !== revision) throw new Problem('reviewChanged');
    writeAtomic(join(configHome(home), 'worker.yaml'), doc.toString());
    checked = undefined;
    return { ...info().view, models };
  }
  return { view: () => info().view, change };
}
