import type { Graph } from './workflow-graph.js';
import type { Workflow } from './workflow.js';

type Issue = {
  code: 'limits' | 'start' | 'duplicateStage' | 'duplicateExit' | 'endpoint' | 'terminal'
    | 'noExit' | 'unreachable' | 'noEnd' | 'noCompletion';
  stage?: string; outcome?: string;
};

// Both the editable document and a normalized workflow use these routes.
// Inspect the graph in each direction so an exit from any member of a cycle counts.
export function graphIssues(graph: Graph | Workflow) {
  const issues: Issue[] = [];
  const limits = graph.retry_policy;
  if (!limits || ![limits.max_attempts_per_stage, limits.max_total_transitions].every(n => Number.isSafeInteger(n) && n > 0)) {
    issues.push({ code: 'limits' });
  }
  const stages = new Map(graph.stages.map(s => [s.id, s] as const));
  const incoming = new Map(graph.stages.map(s => [s.id, new Set<string>()] as const));
  const ending = new Set<string>(), reachable = new Set<string>();
  const terminal = (s: (typeof graph.stages)[number]) => s.mode === 'terminal' || ('terminal' in s && s.terminal);
  const start = stages.get(graph.start);
  if (!start || terminal(start)) issues.push({ code: 'start' });
  else reachable.add(start.id);
  if (stages.size !== graph.stages.length) issues.push({ code: 'duplicateStage' });

  for (const [stage, s] of stages) {
    const exits = Object.entries(s.transitions ?? {});
    if (terminal(s)) {
      if (exits.length || !s.resolution) issues.push({ code: 'terminal', stage });
      else ending.add(stage);
    } else if (!exits.length) issues.push({ code: 'noExit', stage });
    const keys = new Set<string>();
    for (const [outcome, target] of exits) {
      if (keys.has(outcome.toLowerCase())) issues.push({ code: 'duplicateExit', stage, outcome });
      keys.add(outcome.toLowerCase());
      if (!stages.has(target)) issues.push({ code: 'endpoint', stage, outcome });
      else incoming.get(target)!.add(stage);
    }
  }
  for (const id of reachable) {
    for (const to of Object.values(stages.get(id)!.transitions ?? {})) if (stages.has(to)) reachable.add(to);
  }
  for (const id of ending) for (const from of incoming.get(id)!) ending.add(from);
  if (![...reachable].some(id => stages.get(id)!.resolution === 'completed')) issues.push({ code: 'noCompletion' });
  for (const [stage, s] of stages) {
    if (!reachable.has(stage)) issues.push({ code: 'unreachable', stage });
    if (!ending.has(stage) && Object.keys(s.transitions ?? {}).length) issues.push({ code: 'noEnd', stage });
  }
  return issues;
}

type Step = (Graph | Workflow)['stages'][number];

export function checkpoint(step: Step | undefined, completed: string) {
  return step?.mode === 'manual' && !step.action && !step.gates?.length && !step.requires?.length
    && step.transitions?.completed === completed;
}

export function mergeExit(target: Step | undefined) {
  return target?.id === 'done' && target.resolution === 'completed'
    || target?.id === 'deploy' && checkpoint(target, 'done')
    || target?.id === 'global_test' && checkpoint(target, 'deploy');
}

function manualStep(step: Step) {
  return step.mode === 'manual' && !step.action && !step.gates?.length && !step.requires?.length
    && !['backlog', 'spec', 'dev', 'test', 'fix', 'review', 'global_test', 'validation', 'merge', 'deploy', 'done', 'abandoned'].includes(step.id);
}

// A manual checkpoint may lead to another checkpoint, Development or Fix.
// Completing implementation only queues the isolated check. A separate grant starts it.
export function canComplete(stage: Step, target: Step) {
  if (manualStep(stage)) return manualStep(target) || ['dev', 'fix'].includes(target.id);
  return stage.role === 'implementation' && !stage.action
    && (stage.mode === 'assisted' || (stage.mode === 'manual' && ['dev', 'fix'].includes(stage.id)))
    && target.id === 'test' && target.mode === 'action' && target.action === 'project.checks';
}

// Structural simulation can explore arbitrary outcomes. Publication also needs
// a worker that can handle each one, including failures and human returns.
export function exitIssues(graph: Graph | Workflow) {
  const issues: { code: 'missing' | 'unsupported'; stage: string; outcome: string }[] = [];
  const steps = new Map(graph.stages.map(s => [s.id, s] as const));
  for (const [stage, source] of steps) {
    const exits = source.transitions ?? {};
    if (source.resolution) continue;
    const required = stage === 'backlog' ? ['start'] : stage === 'spec' ? ['approved']
      : stage === 'test' ? ['passed', 'failed'] : stage === 'review' ? ['ready', 'changes_requested']
      : stage === 'global_test' && exits.completed !== 'deploy' ? ['completed', 'failed']
      : stage === 'validation' ? ['approved', 'rejected'] : stage === 'merge' ? ['merged'] : ['completed'];
    for (const outcome of required) {
      if (!Object.hasOwn(exits, outcome)) issues.push({ code: 'missing', stage, outcome });
    }
    for (const [outcome, id] of Object.entries(exits)) {
      const target = steps.get(id);
      if (!target) continue; // graphIssues reports the missing destination.
      const abandon = outcome === 'abandon' && id === 'abandoned' && target.resolution === 'abandoned';
      let supported: boolean;
      switch (stage) {
        case 'backlog': supported = outcome === 'start' && id === 'spec'; break;
        case 'spec': supported = outcome === 'approved' && (id === 'dev' || manualStep(target)); break;
        case 'test': supported = outcome === 'passed' && id === 'review'
          || outcome === 'failed' && (['dev', 'fix'].includes(id) || manualStep(target)); break;
        case 'review': supported = outcome === 'ready' && (id === 'validation' || id === 'global_test' && checkpoint(target, 'validation'))
          || outcome === 'changes_requested' && id === 'fix'; break;
        case 'validation': supported = outcome === 'approved' && id === 'merge' || abandon
          || outcome === 'rejected' && ['fix', 'dev', 'spec'].includes(id)
          || outcome === 'revise_spec' && id === 'spec'; break;
        case 'global_test': supported = exits.completed === 'deploy'
          ? outcome === 'completed' && checkpoint(source, 'deploy') && checkpoint(target, 'done')
            && steps.get('merge')?.transitions?.merged === stage
          : outcome === 'completed' && id === 'validation' || outcome === 'failed' && id === 'dev'; break;
        case 'merge': supported = outcome === 'merged' && mergeExit(target); break;
        case 'deploy': supported = outcome === 'completed' && id === 'done'; break;
        default: supported = outcome === 'completed' && canComplete(source, target) || stage === 'fix' && abandon;
      }
      if (!supported) issues.push({ code: 'unsupported', stage, outcome });
    }
  }
  return issues;
}

// Count the opening move once. Do not start a visit that would exceed either budget.
export function routeLimit(limits: Workflow['retry_policy'], priorVisits: number, proposedTransitions: number) {
  if (limits && proposedTransitions > limits.max_total_transitions) return 'transitionLimit';
  if (priorVisits >= (limits?.max_attempts_per_stage ?? 1)) return 'visitLimit';
}

type Visit = { stage: string; visit: number; outcome?: string };
type Walk = {
  history: Visit[]; state: 'invalid' | 'open' | 'completed' | 'abandoned' | 'unknown' | 'visitLimit' | 'transitionLimit';
  blocked?: string;
};

export function simulate(graph: Graph, outcomes: readonly string[]): Walk {
  if (!graph.retry_policy || graphIssues(graph).length) return { state: 'invalid', history: [] };
  const stages = new Map(graph.stages.map(s => [s.id, s]));
  const visits = new Map([[graph.start, 1]]);
  const history: Visit[] = [{ stage: graph.start, visit: 1 }];
  for (const outcome of outcomes) {
    const current = history.at(-1)!;
    const exits = stages.get(current.stage)!.transitions!;
    if (!Object.hasOwn(exits, outcome)) return { state: 'unknown', history };
    const next = stages.get(exits[outcome]!)!;
    const count = visits.get(next.id) ?? 0;
    const state = routeLimit(graph.retry_policy, count, history.length);
    if (state) return { state, history, blocked: next.id };
    current.outcome = outcome;
    visits.set(next.id, count + 1);
    history.push({ stage: next.id, visit: count + 1 });
    if (next.terminal) return { state: next.resolution!, history };
    if (history.length - 1 === graph.retry_policy.max_total_transitions) return { state: 'transitionLimit', history };
  }
  return { state: 'open', history };
}
