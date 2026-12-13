import { reviewPolicy } from './candidate.js';
import { Problem } from './errors.js';
import { checkEntry, type Workflow } from './workflow.js';

// A parseable draft can still strand a visit or allow a route around a mandatory gate.
export function checkActivation(flow: Workflow) {
  checkEntry(flow, false);
  const stages = new Map(flow.stages.map(stage => [stage.id, stage]));
  const spec = stages.get('spec')!;
  const test = stages.get('test');
  const review = stages.get('review');
  if (!flow.retry_policy || !reviewPolicy(flow)
      || spec.gates.length !== 1 || spec.role !== 'analysis' || spec.mode !== 'assisted'
      || spec.session_policy !== 'fresh' || !spec.transitions.approved
      || test?.mode !== 'action' || test.action !== 'project.checks' || test.transitions.passed !== 'review'
      || test.gates.some(g => g.type !== 'required_test_results')
      || !review || flow.stages.some(s => s.id !== 'review' && s.agent_id === review.agent_id)
      || stages.get('merge')?.transitions.merged !== 'done' || stages.get('done')?.resolution !== 'completed') {
    throw new Problem('activationBlocked');
  }

  const incoming = new Map(flow.stages.map(s => [s.id, new Set<string>()]));
  const reachable = new Set([flow.start]);
  const ending = new Set<string>();
  for (const id of reachable) {
    const stage = stages.get(id)!;
    // Editable plans can describe future adapters. Only publish effects the worker can enforce.
    if (stage.requires.length || (stage.action && id !== 'test')
        || (stage.mode === 'action' && id !== 'test') || (stage.mode === 'gate' && id !== 'validation')
        || stage.mode === 'event' || stage.mode === 'autonomous'
        || (stage.gates.length && !['spec', 'test', 'validation'].includes(id))
        || (stage.mode === 'assisted' && !['spec', 'review'].includes(id) && stage.role !== 'implementation')) {
      throw new Problem('activationBlocked');
    }
    if (stage.mode === 'terminal') {
      if (!stage.resolution || (stage.resolution === 'completed' && id !== 'done')) throw new Problem('activationBlocked');
      ending.add(id);
    }
    for (const [result, target] of Object.entries(stage.transitions)) {
      if ((id === 'merge' && result !== 'merged') || (id === 'test' && !['passed', 'failed'].includes(result))
          || target === flow.start || (id === flow.start && (result !== 'start' || target !== 'spec'))
          || (id === 'spec' && result !== 'approved' && stages.get(target)?.resolution !== 'abandoned')
          || (target === 'review' && (id !== 'test' || result !== 'passed'))
          || (target === 'validation' && (id !== 'review' || result !== 'ready'))
          || (target === 'merge' && (id !== 'validation' || result !== 'approved'))
          || (target === 'done' && (id !== 'merge' || result !== 'merged'))) throw new Problem('activationBlocked');
      reachable.add(target);
      incoming.get(target)!.add(id);
    }
  }
  for (const id of ending) for (const parent of incoming.get(id)!) ending.add(parent);
  if (reachable.size !== stages.size || ending.size !== stages.size) throw new Problem('activationBlocked');
}
