import { Problem } from '../errors.js';
import { presentation } from '../locale.js';
import { viewerAuthor } from '../thread.js';
import { expectedPage, layoutSource, testSource } from './checks.js';
import { exit, type Run, type Step } from './flow.js';
import { checkFiles } from './project.js';
import { reviewedInput } from './review.js';
import { checkPlan, verifiedDelivery } from './deployment.js';
import { requireAcceptance } from './validation.js';
import { inspect } from './revisions.js';
import { destination, pushLocal, targetState } from './target.js';

const { format, text } = presentation();
export type Effect = 'merge' | 'deploy';

export function eligible(repo: string, run: Run) {
  requireAcceptance(run);
  checkFiles(repo, run.head);
  const review = reviewedInput(repo, run);
  const result = run.checks.at(-1);
  const steps = run.history.filter(e => ['dev', 'review', 'global_test'].includes(e.stage));
  const last = steps.at(-1);
  if (!run.spec || !run.design || !run.history.some(e => e.stage === 'spec' && e.head === run.spec && e.reviewed) ||
      !run.history.some(e => e.stage === 'design' && e.head === run.design && e.reviewed) ||
      steps.at(-3)?.stage !== 'dev' || steps.at(-2)?.stage !== 'review' ||
      last?.stage !== 'global_test' || last.head !== run.head || last.outcome !== 'passed' ||
      !result || result.scope !== 'global' || result.id !== last.check || result.commit !== run.head ||
      result.tree !== review.focused.tree || result.outcome !== 'PASS' || result.exit || result.failed ||
      result.passed !== (run.live ? review.focused.passed + 5 : 12) || result.cases.length !== result.passed ||
      result.cases.some(c => c.outcome !== 'PASS') ||
      (run.live ? !run.live.attempts.some(a => a.role === 'reviewer' && a.status === 'completed' && a.verified &&
        a.context === steps.at(-2)?.context && !a.resumed) :
        review.source !== layoutSource(run.settings, { simplified: run.simplified }) || review.tests !== testSource(run.spec, run.design, run.settings))) {
    throw new Problem('labCheck');
  }
  inspect(repo, ['merge-base', '--is-ancestor', run.base, run.head]);
  return { patch: review.diff, svg: run.live ? '' : expectedPage(run.settings) };
}

export function checkTarget(repo: string, home: string, run: Run, action: Effect, recovery: boolean) {
  const state = targetState(repo, home, run.base);
  const applied = action === 'merge' ? state.target === run.head : state.delivered === run.head;
  if (state.target !== (action === 'merge' && !(applied && recovery) ? run.base : run.head)) throw new Problem('labChanged');
  if (state.delivered !== (action === 'deploy' && applied && recovery ? run.head : state.previous)) throw new Problem('labPrevious');
  if (action === 'deploy' && (run.integration?.head !== run.head || run.integration.base !== run.base ||
      !run.history.some(e => e.stage === 'merge' && e.outcome === 'merged' && e.reviewed && e.head === run.head))) {
    throw new Problem('labStage');
  }
  return { ...state, applied };
}

export function preview(repo: string, home: string, run: Run, pending?: Effect) {
  const stage = run.stage;
  if (stage !== 'merge' && stage !== 'deploy' && stage !== 'done') return;
  const change = { ...eligible(repo, run), destination: destination(repo) };
  // Completed tickets retain the original evidence even after another ticket advances main.
  if (stage === 'done') return { ...change, target: run.integration!.head, delivered: run.delivery!.head };
  try {
    const { target, delivered } = checkTarget(repo, home, run, stage, !!pending);
    return { ...change, target, delivered };
  } catch (error) {
    return { ...change, blocked: error instanceof Problem ? error.message : text['error.labDestination'] };
  }
}

export function requestRevision(repo: string, step: Step, reviewed: string, request?: string) {
  const { run, home, messages } = step;
  if (!!run.live !== !!request || run.stage !== 'merge' || run.blocked || run.integration || run.simplified) throw new Problem('labStage');
  eligible(repo, run);
  checkTarget(repo, home, run, 'merge', false);
  const feedback = request ?? text['lab.simplifyRequest'];
  exit(step, 'revise', viewerAuthor, { reviewed, feedback });
  delete run.showcase;
  if (!run.live) run.simplified = true;
  messages.push({ author: viewerAuthor, text: feedback });
}

export function confirmDelivery(repo: string, step: Step, action: Effect, reviewed: string) {
  const { run, home, messages } = step;
  if (run.stage !== action || run.blocked) throw new Problem('labStage');
  eligible(repo, run);
  const { previous } = checkTarget(repo, home, run, action, false);
  const merge = action === 'merge';
  if (merge) run.integration = { base: run.base, head: run.head, branch: 'main' };
  else run.delivery = { previous, head: run.head, branch: 'main', destination: 'delivery.git' };
  exit(step, merge ? 'merged' : 'verified', viewerAuthor, { reviewed });
  if (!merge && run.workflow_revision === 'standard-sdd@7') {
    messages.push({ author: 'worker:print', text: format('deploy.verified', { commit: run.head.slice(0, 12) }), after: true });
    return;
  }
  messages.push(
    { author: viewerAuthor, approved: run.head, text: format(merge ? 'lab.mergeApproved' : 'lab.pushApproved', { commit: run.head }) },
    { author: 'worker:print', text: format(merge ? 'lab.merged' : 'lab.pushed', { commit: run.head.slice(0, 12) }), after: true }
  );
}

// Only an explicit command may write a ref. Startup can reconcile a completed effect without repeating it.
export function finishDelivery(repo: string, home: string, run: Run, action: Effect, permitWrite: boolean) {
  eligible(repo, run);
  const last = run.history.at(-1);
  if (last?.stage !== action || last.actor !== viewerAuthor || !last.reviewed || last.head !== run.head) throw new Problem('labStage');
  const current = checkTarget(repo, home, run, action, true);
  const planned = action === 'deploy' && run.workflow_revision === 'standard-sdd@7';
  const record = run.deployments?.at(-1);
  if (planned && (!record || record.head !== run.head || record.reviewed !== last.reviewed ||
      record.actor !== viewerAuthor || record.steps.at(-3)?.action !== 'deploy' ||
      !record.steps.slice(0, -2).every(s => s.status === 'passed' && s.exit_code === 0) ||
      record.steps.at(-2)?.action !== 'git.push' || record.steps.at(-1)?.action !== 'git.verify')) throw new Problem('labStage');
  if (!current.applied) {
    if (!permitWrite) throw new Problem('labPending');
    if (action === 'merge') inspect(repo, ['merge', '--ff-only', '--no-edit', '--no-autostash', run.head]);
    else {
      if (planned) checkPlan(repo, record!.plan);
      pushLocal(repo, run.head);
    }
    if (!checkTarget(repo, home, run, action, true).applied) throw new Problem('labPending');
  }
  if (planned) verifiedDelivery(record!);
}
