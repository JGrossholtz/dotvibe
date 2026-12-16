import { configHome } from '../paths.js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { stringify } from 'yaml';
import { agentText, agentView, configureAgent, type AgentView } from '../agent-settings.js';
import { digest } from '../board.js';
import type { ModelCatalog } from '../agent-options.js';
import { claudeModel } from '../claude.js';
import { Problem } from '../errors.js';
import { exists, type Project } from '../tickets.js';
import { decode, loadWorkflow, readKnowledge, sources, type Workflow, type WorkflowSource } from '../workflow.js';
import type { Run } from './flow.js';
import { checkedRoute } from './project.js';
import { roles, type Role } from './roles.js';

// A stage keeps its output schema and scope even when a different profile supplies its instructions.
export const stageRoles: Record<string, Role> = {
  spec: 'analyst', design: 'designer', test_definition: 'test-author', dev: 'developer',
  review: 'reviewer', human_validation: 'developer'
};

function initial(project: Project): WorkflowSource {
  const raw = sources(project);
  const registry = decode(raw.registry);
  const documents: Record<string, string> = {};
  for (const p of registry.profiles as Record<string, string>[]) {
    const path = 'agents/' + p.id + '.agent.md';
    p.instructions = path;
    documents[path] = '# ' + p.name + '\n\nUse concise, concrete examples. Preserve existing behavior beyond the approved change.\n';
  }
  const route = decode(raw.workflow);
  for (const s of route.stages as Record<string, string>[]) {
    const role = stageRoles[s.id!];
    if (role) s.prompt = s.id === 'human_validation'
      ? 'Guide the user through the tested change. Explain what to try and what to expect in product language.'
      : roles[role].task;
  }
  return { workflow: stringify(route), registry: stringify(registry), documents };
}

export function printSettings(db: DatabaseSync, project: Project, home: string, live: boolean) {
  const folder = join(dirname(project.repo), 'agents');
  const scope = live ? 'live' : 'practice';
  db.exec('CREATE TABLE IF NOT EXISTS print_agent_settings (id INTEGER PRIMARY KEY CHECK(id=1), revision TEXT NOT NULL)');
  let catalog: ModelCatalog | undefined;
  function rememberModels(models: ModelCatalog) { catalog = models; }
  const latest = () => db.prepare('SELECT revision FROM print_agent_settings WHERE id=1').get()?.revision as string | undefined;

  function read(revision: string) {
    if (!/^[a-f0-9]{64}$/.test(revision) || !exists(folder, 'directory')) throw new Problem('workflowSnapshot');
    const copy = { ...project, knowledge: join(folder, revision) };
    const raw = { workflow: readKnowledge(copy.knowledge, 'workflow.yaml'), registry: readKnowledge(copy.knowledge, 'agents/index.yaml') };
    const workflow = loadWorkflow(copy, raw);
    if (workflow.digest !== revision) throw new Problem('workflowSnapshot');
    return { copy, raw, workflow };
  }

  // Commit an immutable copy before switching the private pointer. Never modify the sample Git tree.
  function persist(source: WorkflowSource, workflow: Workflow, copy: Project) {
    const root = join(folder, workflow.digest);
    for (const dir of [folder, root, join(root, 'agents'), join(root, 'agents/revisions')]) {
      if (!exists(dir, 'directory')) mkdirSync(dir, { mode: 0o700 });
    }
    const save = (path: string, content: string) => {
      const file = join(root, path);
      if (!exists(file, 'file')) writeFileSync(file, content, { flag: 'wx', mode: 0o600, flush: true });
      if (readKnowledge(root, path) !== content) throw new Problem('workflowSnapshot');
    };
    save('workflow.yaml', source.workflow);
    save('agents/index.yaml', source.registry);
    for (const p of workflow.profiles) save(p.instructions, agentText(copy, source, p));
    return read(workflow.digest);
  }

  function editor(command?: { body: Record<string, unknown>; id: string; revision: string }): AgentView {
    const { workflow: base } = checkedRoute(project, live);
    const key = latest();
    const saved = key && read(key);
    const copy = saved ? saved.copy : project;
    const raw = saved ? saved.raw : initial(project);
    const flow = saved ? saved.workflow : loadWorkflow(project, raw);
    const revision = digest(JSON.stringify([base.digest, key ?? null, flow.digest]));
    if (!command) return agentView(copy, scope, raw, flow, revision);
    const signature = digest(JSON.stringify(['agents', command.revision, command.body]));
    const prior = db.prepare('SELECT fingerprint,result FROM commands WHERE id=?').get(command.id);
    if (prior) {
      if (prior.fingerprint !== signature) throw new Problem('requestConflict');
      if (!prior.result) throw new Problem('uncertainCommand');
      return JSON.parse(String(prior.result));
    }
    if (revision !== command.revision) throw new Problem('concurrentEdit');
    const next = configureAgent(raw, flow, flow, command.body, true);
    const changed = loadWorkflow(copy, next);
    const settings = decode(readKnowledge(configHome(home), 'worker.yaml')).runners as Record<string, { enabled?: boolean; models?: string[] }> | undefined;
    for (const p of changed.profiles) {
      const known = (runner: 'codex' | 'claude') =>
        flow.profiles.some(prior => prior.runner === runner && prior.model === p.model)
        || catalog?.[runner].models.some(option => option.model === p.model);
      if (!live) {
        if (p.runner !== 'local' || p.model !== 'print-rules-v1') throw new Problem('invalidProfile');
      } else if (p.runner === 'claude') {
        const runner = settings?.claude;
        if (!p.read_only || p.allowed_roles.join() !== 'reviewer' || p.used_by.some(stage => stage !== 'review')) {
          throw new Problem('profileRole');
        }
        if (p.provider !== 'anthropic' || !p.model || !claudeModel(p.model) ||
            runner?.enabled !== true || (!(Array.isArray(runner.models) && runner.models.includes(p.model)) && !known('claude'))) {
          throw new Problem('claudeModel');
        }
      } else {
        const runner = settings?.codex;
        if (p.runner !== 'codex' || p.provider !== 'openai' || !p.model || runner?.enabled !== true ||
            (!(Array.isArray(runner.models) && runner.models.includes(p.model)) && !known('codex'))) throw new Problem('modelUnavailable');
      }
    }
    persist(next, changed, copy);
    db.exec('BEGIN IMMEDIATE');
    try {
      if (latest() !== key) throw new Problem('concurrentEdit');
      db.prepare('INSERT OR REPLACE INTO print_agent_settings VALUES(1,?)').run(changed.digest);
      const result = editor();
      db.prepare('INSERT INTO commands VALUES(?,?,?)').run(command.id, signature, JSON.stringify(result));
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function resolve(base: Workflow, run?: Run) {
    const revision = run?.discussion ? run.agent_plan : latest();
    if (!revision) return { workflow: base };
    const { copy, raw, workflow } = read(revision);
    if (workflow.revision !== base.revision) throw new Problem('workflowSnapshot');
    const notes = Object.fromEntries(workflow.profiles.map(p => [p.id, agentText(copy, raw, p)]));
    return { workflow, notes, revision };
  }
  return { editor, resolve, rememberModels };
}
