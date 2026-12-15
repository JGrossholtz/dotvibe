import { reviewPolicy } from './candidate.js';
import { Problem } from './errors.js';
import { exitIssues, graphIssues, mergeExit } from './graph-routes.js';
import { checkEntry, type Workflow } from './workflow.js';

// A parseable draft can still strand a visit or allow a route around a mandatory gate.
export function checkActivation(flow: Workflow) {
  checkEntry(flow, false);
  const stages = new Map(flow.stages.map(stage => [stage.id, stage]));
  const spec = stages.get('spec')!;
  const test = stages.get('test');
  const review = stages.get('review');
  if (graphIssues(flow).length || exitIssues(flow).length || !reviewPolicy(flow)
      || spec.gates.length !== 1 || spec.role !== 'analysis' || spec.mode !== 'assisted'
      || spec.session_policy !== 'fresh' || !spec.transitions.approved
      || test?.mode !== 'action' || test.action !== 'project.checks' || test.transitions.passed !== 'review'
      || test.gates.some(g => g.type !== 'required_test_results')
      || !review || flow.stages.some(s => s.id !== 'review' && s.agent_id === review.agent_id)
      || !mergeExit(stages.get(stages.get('merge')?.transitions.merged ?? ''))
      || stages.get('done')?.resolution !== 'completed') {
    throw new Problem('activationBlocked');
  }

  for (const [id, stage] of stages) {
    // Editable plans can describe future adapters. Only publish effects the worker can enforce.
    if (stage.requires.length || (stage.action && id !== 'test')
        || (stage.mode === 'action' && id !== 'test') || (stage.mode === 'gate' && id !== 'validation')
        || stage.mode === 'event' || stage.mode === 'autonomous'
        || (stage.gates.length && !['spec', 'test', 'validation'].includes(id))
        || (stage.mode === 'assisted' && !['spec', 'review'].includes(id) && stage.role !== 'implementation')) {
      throw new Problem('activationBlocked');
    }
    if ((stage.resolution === 'completed' && id !== 'done') || (stage.resolution === 'abandoned' && id !== 'abandoned')
        || (id === 'abandoned' && stage.resolution !== 'abandoned')) throw new Problem('activationBlocked');
  }
}
