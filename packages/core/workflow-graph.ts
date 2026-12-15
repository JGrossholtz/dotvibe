import { isDeepStrictEqual } from 'node:util';
import { isSeq, parseDocument } from 'yaml';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import { decode, type Workflow } from './workflow.js';

export type Position = [number, number];
export type GraphStage = {
  id: string; name?: string; role?: string; mode?: string; terminal?: boolean; resolution?: 'completed' | 'abandoned';
  agent_id?: string; assigned_agent?: string; prompt?: string; prompt_file?: string; session_policy?: string; session_group?: string; effort?: string; action?: string; requires?: string[];
  transitions?: Record<string, string>; gates?: { type: string; scope?: string }[];
  read_only?: boolean; allowed_context?: string[]; trigger?: { type: 'manual' };
};
export type Graph = {
  schema_version: 1; id: string; version: number; agent_registry_revision?: number;
  start: string; stages: GraphStage[]; layout: Record<string, Position>;
  retry_policy?: { max_attempts_per_stage: number; max_total_transitions: number };
};

const row = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const only = (item: Record<string, unknown>, fields: string[]) => Object.keys(item).every(k => fields.includes(k));
const key = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z][\w-]{0,47}$/.test(v)
  && v !== 'prototype' && !Object.hasOwn(Object.prototype, v);
const stageFields = ['id', 'name', 'role', 'mode', 'terminal', 'resolution', 'agent_id', 'assigned_agent', 'prompt', 'prompt_file', 'session_policy', 'session_group', 'effort',
  'action', 'requires', 'transitions', 'gates', 'read_only', 'allowed_context', 'trigger'];

// Check the portable editing surface. loadWorkflow also checks assignments, required scopes and referenced endpoints.
export function checkGraph(data: unknown): asserts data is Graph {
  if (!row(data) || !only(data, ['schema_version', 'id', 'version', 'agent_registry_revision', 'start', 'stages',
    'layout', 'retry_policy']) || data.schema_version !== 1 || !Array.isArray(data.stages)
    || data.stages.length < 1 || data.stages.length > 150 || (data.retry_policy !== undefined
      && (!row(data.retry_policy) || !only(data.retry_policy, ['max_attempts_per_stage', 'max_total_transitions'])))) {
    throw new Problem('invalidWorkflow');
  }
  if (sensitive(JSON.stringify(data))) throw new Problem('privateInput');
  const ids = new Set<string>();
  for (const stage of data.stages) {
    if (!row(stage) || !only(stage, stageFields) || !key(stage.id)
        || (stage.name !== undefined && (typeof stage.name !== 'string' || !stage.name.trim()
          || stage.name.length > 80 || /[\u0000-\u001f\u007f]/.test(stage.name)))
        || (stage.prompt !== undefined && (typeof stage.prompt !== 'string' || !stage.prompt.trim() || stage.prompt.length > 12000))
        || (stage.read_only !== undefined && typeof stage.read_only !== 'boolean')
        || (stage.allowed_context !== undefined && (!Array.isArray(stage.allowed_context) || !stage.allowed_context.every(key)))
        || (stage.trigger !== undefined && (stage.mode !== 'event' || !row(stage.trigger)
          || !only(stage.trigger, ['type']) || stage.trigger.type !== 'manual'))
        || (stage.gates !== undefined && (!Array.isArray(stage.gates)
          || stage.gates.some(g => !row(g) || !only(g, ['type', 'scope']))))) throw new Problem('invalidStage');
    if (ids.has(stage.id)) throw new Problem('duplicateStage');
    ids.add(stage.id);
    if (stage.transitions !== undefined) {
      if (!row(stage.transitions)) throw new Problem('invalidExit');
      const outcomes = Object.keys(stage.transitions);
      if (!outcomes.every(key)) throw new Problem('invalidExit');
      if (new Set(outcomes.map(out => out.toLowerCase())).size !== outcomes.length) throw new Problem('duplicateExit');
    }
  }
  if (!row(data.layout) || Object.keys(data.layout).length !== ids.size) throw new Problem('invalidLayout');
  for (const [id, point] of Object.entries(data.layout)) {
    if (!ids.has(id) || !Array.isArray(point) || point.length !== 2
        || !point.every(n => Number.isSafeInteger(n) && Math.abs(n) < 100000)) throw new Problem('invalidLayout');
  }
}

export function editableGraph(raw: string): Graph | null {
  const data = decode(raw);
  if (data.layout === undefined && Array.isArray(data.stages)) {
    data.layout = Object.fromEntries(data.stages.map((s, i) => [s.id, [22 + (i % 4) * 292, 30 + Math.floor(i / 4) * 195]]));
  }
  try {
    checkGraph(data);
    return data;
  } catch (error) {
    // Older workflows with extensions remain readable through the normalized settings view.
    if (error instanceof Problem) return null;
    throw error;
  }
}

// Patch only the changed YAML nodes. Preserve comments, key order and unaffected stage definitions.
export function graphFile(raw: string, active: Workflow, proposal: unknown) {
  const previous = editableGraph(raw);
  if (!previous) throw new Problem('invalidWorkflow');
  checkGraph(proposal);
  const version = Number(active.revision.split('@')[1]) + 1;
  if (proposal.id !== previous.id || (proposal.version !== previous.version && proposal.version !== version)) {
    throw new Problem('invalidWorkflow');
  }
  if (proposal.agent_registry_revision !== previous.agent_registry_revision) throw new Problem('registryRevision');
  const flow = parseDocument(raw);
  function patch(parent: (string | number)[], before: object, after: object) {
    for (const k of Object.keys(before)) if (!Object.hasOwn(after, k)) flow.deleteIn([...parent, k]);
    for (const [k, value] of Object.entries(after)) {
      if (!isDeepStrictEqual(Reflect.get(before, k), value)) flow.setIn([...parent, k], value);
    }
  }
  flow.set('version', version);
  if (previous.start !== proposal.start) flow.set('start', proposal.start);
  if (!isDeepStrictEqual(previous.retry_policy, proposal.retry_policy)) {
    if (proposal.retry_policy) flow.set('retry_policy', proposal.retry_policy);
    else flow.delete('retry_policy');
  }
  if (!flow.has('layout')) flow.set('layout', proposal.layout);
  else patch(['layout'], previous.layout, proposal.layout);
  const sequence = flow.get('stages');
  if (!isSeq(sequence)) throw new Problem('invalidWorkflow');
  // Reuse existing YAML nodes in proposal order, including when undo restores a middle row.
  const indexes = new Map(previous.stages.map((s, i) => [s.id, i]));
  sequence.items = proposal.stages.map(stage => {
    const index = indexes.get(stage.id);
    if (index === undefined) return flow.createNode(stage);
    patch(['stages', index], previous.stages[index]!, stage);
    return sequence.items[index];
  });
  return flow.toString({ indentSeq: !/^stages:.*\n-/m.test(raw) });
}
