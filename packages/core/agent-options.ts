import type { Workflow } from './workflow.js';

export const efforts = {
  codex: ['low', 'medium', 'high', 'xhigh'],
  claude: ['low', 'medium', 'high', 'xhigh', 'max']
} as const;

export type Effort = (typeof efforts)[keyof typeof efforts][number];

export function supportsEffort(runner: unknown, value: unknown): value is Effort {
  return (runner === 'codex' || runner === 'claude') && efforts[runner].some(level => level === value);
}

type Stage = Workflow['stages'][number];

// A shared profile alone never grants access to the other author's conversation.
export function sourcesFor(stages: Stage[], stage: Stage, agent: string) {
  if (stage.session_policy === 'fresh_independent' || !stage.agent_id || stage.id === 'spec') return [];
  return stages.filter(s => s.id !== stage.id && s.role === stage.role && s.agent_id === agent &&
    s.session_policy !== 'fresh_independent' && s.id !== 'human_validation');
}

export function sessionChoice(stages: Stage[], stage: Stage) {
  if (stage.session_policy !== 'resume_if_compatible') return stage.session_policy;
  return sourcesFor(stages, stage, stage.agent_id!).find(s =>
    (s.session_group ?? s.id) === (stage.session_group ?? stage.id) &&
    stages.indexOf(s) < stages.indexOf(stage))?.id ?? 'self';
}
