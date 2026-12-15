import type { Workflow } from './workflow.js';

export const efforts = {
  codex: ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'],
  claude: ['low', 'medium', 'high', 'xhigh', 'max']
} as const;

export type Effort = (typeof efforts)[keyof typeof efforts][number];

export type ModelOption = { model: string; efforts?: Effort[]; allowed: boolean };
export type ProviderModels = { models: ModelOption[]; issue?: string };
export type ModelCatalog = Record<'codex' | 'claude', ProviderModels>;

export function supportsEffort(runner: unknown, value: unknown): value is Effort {
  return (runner === 'codex' || runner === 'claude') && efforts[runner].some(level => level === value);
}

export const authorRoles = ['analysis', 'design', 'testing', 'implementation'];

export function canAdoptRole(profile: Workflow['profiles'][number], role: string) {
  return !profile.read_only && authorRoles.includes(role) && profile.allowed_roles.every(r => authorRoles.includes(r));
}

type Stage = Workflow['stages'][number];

// Resolve who handles a turn without granting the profile the stage's workflow authority.
export function assignedStage(stage: Stage) {
  return stage.assigned_agent ? { ...stage, agent_id: stage.assigned_agent } : stage;
}

export function advisory(stage: Stage) {
  return !['assisted', 'autonomous'].includes(stage.mode);
}

// A shared profile alone never grants access to the other author's conversation.
export function sourcesFor(stages: Stage[], stage: Stage, agent: string) {
  if (stage.session_policy === 'fresh_independent' || !stage.agent_id || stage.id === 'spec') return [];
  return stages.slice(0, stages.indexOf(stage)).filter(s => s.role === stage.role && s.agent_id === agent &&
    s.session_policy !== 'fresh_independent' && s.id !== 'human_validation');
}

// Preserve existing workflow groups when opening an older project.
export function sessionGroups(stages: Stage[], profile: Workflow['profiles'][number]) {
  const extra = profile.sessions ?? [];
  const legacy = stages.filter(s => s.agent_id === profile.id).map(s => s.session_group ?? 'default')
    .filter(group => !extra.includes(group));
  return [...new Set([...(legacy.length ? legacy : ['default']), ...extra])];
}

export function sessionChoice(stages: Stage[], stage: Stage) {
  if (stage.session_policy !== 'resume_if_compatible') return stage.session_policy;
  return sourcesFor(stages, stage, stage.agent_id!).find(s =>
    (s.session_group ?? s.id) === (stage.session_group ?? stage.id))?.id ?? 'self';
}
