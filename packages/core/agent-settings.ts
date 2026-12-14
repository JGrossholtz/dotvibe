import { hash, randomUUID } from 'node:crypto';
import { parseDocument } from 'yaml';
import { sourcesFor, supportsEffort } from './agent-options.js';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import type { Project } from './tickets.js';
import { readKnowledge, type Workflow, type WorkflowSource } from './workflow.js';

type Input = Record<string, unknown>;
export type AgentScope = 'live' | 'practice' | 'project';

function fields(input: Input, keys: string[]) {
  if (Object.keys(input).some(k => !keys.includes(k))) throw new Problem('invalidRequest');
}

export function agentText(project: Project, raw: WorkflowSource, p: Workflow['profiles'][number]) {
  const name = p.instructions;
  if (!/^agents\/(?:[\w.-]+\/)*[\w.-]+\.md$/.test(name)) throw new Problem('invalidAgentFile');
  const text = raw.documents?.[name] ?? readKnowledge(project.knowledge, name);
  if (!text.trim() || text.includes('\0') || text.length > 32000) throw new Problem('invalidAgentFile');
  if (sensitive(text)) throw new Problem('privateInput');
  if (hash('sha256', text) !== p.instruction_digest) throw new Problem('concurrentEdit');
  return text;
}

export function agentView(project: Project, scope: AgentScope, raw: WorkflowSource, flow: Workflow,
  revision: string, draft = false, conflict = false) {
  const profiles = flow.profiles.map(p => ({ ...p, markdown: agentText(project, raw, p) }));
  if (flow.stages.some(s => s.prompt && sensitive(s.prompt))) throw new Problem('privateInput');
  return { scope, revision, digest: flow.digest, has_draft: draft, conflict, stages: flow.stages, profiles };
}
export type AgentView = ReturnType<typeof agentView>;

// Only editable values pass through here. Role permissions, stage modes and transitions come from the source.
export function configureAgent(raw: WorkflowSource, active: Workflow, current: Workflow, input: Input, sample = false): WorkflowSource {
  fields(input, ['stage', 'agent', 'session', 'settings', 'copy', 'prompt']);
  if (sensitive(JSON.stringify(input))) throw new Problem('privateInput');
  const flow = parseDocument(raw.workflow);
  const registry = parseDocument(raw.registry);
  const index = current.stages.findIndex(s => s.id === input.stage);
  const stage = current.stages[index];
  if (input.stage !== undefined && !stage?.agent_id) throw new Problem('agentForbidden');
  const source = current.profiles.findIndex(p => p.id === (input.agent ?? stage?.agent_id));
  const agent = current.profiles[source];
  if (!agent || (stage && !agent.allowed_roles.includes(stage.role!))) throw new Problem('profileRole');
  if (input.copy !== undefined && (input.copy !== true || !stage || !input.settings)) throw new Problem('invalidRequest');
  if (!stage && (!input.settings || input.session !== undefined || input.prompt !== undefined)) throw new Problem('invalidRequest');
  const id = input.copy ? 'agent-' + randomUUID().slice(0, 12) : agent.id;
  const documents = { ...raw.documents };
  if (input.settings !== undefined) {
    if (!input.settings || typeof input.settings !== 'object' || Array.isArray(input.settings)) throw new Problem('invalidProfile');
    const settings = input.settings as Input;
    fields(settings, ['name', 'runner', 'model', 'effort', 'markdown']);
    const { name, runner, model, effort, markdown } = settings;
    if (typeof name !== 'string' || !name.trim() || name.length > 100 || /[\0\r\n]/.test(name)) throw new Problem('invalidProfile');
    if (typeof markdown !== 'string' || !markdown.trim() || markdown.includes('\0') || markdown.length > 32000) {
      throw new Problem('invalidAgentFile');
    }
    const local = runner === 'local' && agent.runner === 'local' && model === agent.model;
    const unset = !sample && runner === null && model === null;
    if (!local && !unset && ((runner !== 'codex' && runner !== 'claude') ||
        typeof model !== 'string' || !/^[\w][\w./:-]{0,119}$/.test(model))) throw new Problem('invalidProfile');
    if (effort !== 'default' && !supportsEffort(runner, effort)) throw new Problem('invalidEffort');
    const provider = unset ? null : local ? agent.provider : runner === 'claude' ? 'anthropic' : 'openai';
    const target = input.copy ? current.profiles.length : source;
    if (input.copy) registry.addIn(['profiles'], registry.createNode(registry.toJS().profiles[source]));
    const text = markdown.replaceAll('\r\n', '\n');
    const key = hash('sha256', text);
    let instructions = agent.instructions;
    if (agent.instruction_digest !== key) {
      instructions = 'agents/revisions/' + key + '.agent.md';
      documents[instructions] = text;
    }
    for (const [k, value] of Object.entries({ id, name: name.trim(), runner, provider, model, instructions })) {
      registry.setIn(['profiles', target, k], value);
    }
    if (effort === 'default') registry.deleteIn(['profiles', target, 'effort']);
    else registry.setIn(['profiles', target, 'effort'], effort);
    registry.set('revision', active.registry_revision + 1);
    flow.set('agent_registry_revision', active.registry_revision + 1);
  }
  if (stage) {
    const set = (key: string, value: string) => flow.setIn(['stages', index, key], value);
    if (input.prompt !== undefined) {
      if (typeof input.prompt !== 'string' || !input.prompt.trim()) throw new Problem('invalidPrompt');
      set('prompt', input.prompt.replaceAll('\r\n', '\n'));
    }
    if (stage.id === 'human_validation' && id !== stage.agent_id) throw new Problem('invalidPolicy');
    if (id !== stage.agent_id) {
      set('agent_id', id);
      const guide = current.stages.findIndex(s => s.id === 'human_validation');
      if (sample && stage.id === 'dev' && guide >= 0) flow.setIn(['stages', guide, 'agent_id'], id);
      if (!sample && stage.session_group) set('session_group', stage.id);
    }
    if (input.session !== undefined) {
      const session = input.session;
      if (stage.session_policy === 'fresh_independent' || stage.id === 'spec' || stage.id === 'human_validation') {
        throw new Problem('invalidPolicy');
      }
      const other = sourcesFor(current.stages, stage, id).find(s => s.id === session);
      if (!other && session !== 'fresh' && session !== 'self') throw new Problem('invalidPolicy');
      set('session_policy', session === 'fresh' ? 'fresh' : 'resume_if_compatible');
      const group = other ? other.session_group ?? other.id : stage.id;
      set('session_group', group);
      const guide = current.stages.findIndex(s => s.id === 'human_validation');
      if (sample && stage.id === 'dev' && guide >= 0) flow.setIn(['stages', guide, 'session_group'], group);
    }
  }
  if (!sample) flow.set('version', Number(active.revision.split('@')[1]) + 1);
  const yaml = input.settings ? registry.toString({ indentSeq: !/^profiles:.*\n-/m.test(raw.registry) }) : raw.registry;
  const paths = new Set<string>(registry.toJS().profiles.map((p: Input) => p.instructions));
  for (const path of Object.keys(documents)) if (!paths.has(path)) delete documents[path];
  return { workflow: flow.toString({ indentSeq: !/^stages:.*\n-/m.test(raw.workflow) }), registry: yaml,
    ...(Object.keys(documents).length && { documents }) };
}
