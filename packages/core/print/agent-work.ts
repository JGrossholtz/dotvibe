import { digest } from '../board.js';
import { epicChildren, extendPlan } from '../epic-plans.js';
import { Problem } from '../errors.js';
import { git } from '../git.js';
import { presentation } from '../locale.js';
import { type Attempt } from './agents.js';
import { isolatedSuite, layoutFile, testFile } from './checks.js';
import { modelFile, modelSource, specFile, specSource } from './documents.js';
import { exit, type Step } from './flow.js';
import { checkFiles } from './project.js';
import { guide } from './validation.js';
import { reviewInput } from './review.js';
import { candidateTree, fileAt, inspect, prepareCommit } from './revisions.js';

const { text, format } = presentation();

function draft(step: Step, output: Record<string, string>) {
  const { run, workspace } = step;
  const live = run.live!;
  const spec = run.stage === 'spec';
  if (output.action === 'question') {
    run.question = output.message!;
    return;
  }
  if (run.epic_architecture) {
    try {
      if (run.stage !== 'design' || output.action !== 'plan') throw new Problem('epicPlan');
      const children = extendPlan(run.epic_architecture, JSON.parse(output.technical!), JSON.parse(output.dependencies!));
      live.epic = { summary: output.message!, children };
    } catch { throw new Problem('epicPlanOutput'); }
    run.question = null;
    return;
  }
  if (spec && output.action === 'decompose') {
    try {
      if (output.area) throw new Problem('epicPlan');
      live.epic = { summary: output.message!, children: epicChildren(JSON.parse(output.paper ?? '')) };
    } catch { throw new Problem('epicPlanOutput'); }
    delete live.proposal;
    run.question = null;
    return;
  }
  delete live.epic;
  function field(key: string) {
    const value = output[key]?.trim();
    if (!value || value.length > (spec ? 1600 : 500) || /^(#{1,6}\s|---)/m.test(value)) throw new Problem('invalidCompletion');
    return value;
  }
  if (spec) {
    const paper = field('paper'), area = field('area');
    live.proposal = specSource(run.settings, run.revision + 1, { paper, area });
  } else {
    run.descriptions = {
      settings: field('settings'), validator: field('validator'), renderer: field('renderer'), contract: field('contract')
    };
    live.proposal = modelSource(run.settings, run.descriptions, run.design_revision + 1, true);
  }
  const original = fileAt(workspace.path, run.head, spec ? specFile : modelFile);
  if (original.replace(/^revision: \d+$/m, '') === live.proposal.replace(/^revision: \d+$/m, '')) throw new Problem('invalidCompletion');
  run.question = null;
}

function committedInputs(step: Step) {
  const { run, workspace } = step;
  const { head, spec, design } = run;
  const repo = workspace.path;
  if (!spec || !design || !run.history.some(e => e.head === spec && e.stage === 'spec' && e.reviewed)
    || !run.history.some(e => e.head === design && e.stage === 'design' && e.reviewed) ||
    fileAt(repo, spec, specFile) !== fileAt(repo, head, specFile) ||
    fileAt(repo, design, modelFile) !== fileAt(repo, head, modelFile)) throw new Problem('labChanged');
  inspect(repo, ['merge-base', '--is-ancestor', spec, design]);
  inspect(repo, ['merge-base', '--is-ancestor', design, head]);
  checkFiles(repo, head);
}

function commit(step: Step, tree: string, title: string, detail: string) {
  const { run, workspace } = step;
  run.head = prepareCommit(workspace, run.head, tree, title, detail.replace(/\s+/g, ' '),
    ['Spec-Commit: ' + run.spec, 'Design-Commit: ' + run.design]);
}

async function change(step: Step, attempt: Attempt, output: Record<string, string>) {
  committedInputs(step);
  const { run, home, workspace, messages } = step;
  const actor = 'agent:' + attempt.role;
  const repo = workspace.path;
  const definition = run.stage === 'test_definition';
  const correction = output.action === 'correct_tests';
  const testing = definition || correction;
  const path = testing ? testFile : layoutFile;
  const before = git(repo, ['show', run.head + ':' + path], {}) ?? '';
  const after = output.source?.trimEnd() + '\n';
  if (!output.source?.trim() || after.length > 12000 || after.includes('~~~') || after.includes('\x60\x60\x60')) {
    throw new Problem('invalidCompletion');
  }
  const previous = run.checks.at(-1);
  const tests = [...run.history].reverse().find(h => h.stage === 'test_definition');
  if (!definition && (!tests?.check || tests.context === attempt.context ||
      !run.checks.some(c => c.id === tests.check && c.commit === tests.head))) throw new Problem('labCheck');
  const tree = before === after ? inspect(repo, ['rev-parse', run.head + '^{tree}']).trim()
    : candidateTree(home, workspace, run.head, [{ path, before, after }]);
  const result = await isolatedSuite(fileAt(repo, tree, layoutFile), fileAt(repo, tree, testFile),
    tree, testing ? 'baseline' : 'candidate');
  if (correction && (!previous || before === after || previous.cases.some(c =>
    !result.cases.some(next => c.name === next.name && c.level === next.level)))) throw new Problem('labCheck');
  if (definition && !tests && !result.failed) throw new Problem('agentNoFailure');
  const title = definition ? 'test(print): cover the reviewed change' :
    correction ? 'test(print): correct a conflicting expectation' : 'feat(print): implement the reviewed change';
  const evidence = { context: attempt.context, resumed: attempt.resumed, check: result.id, input_check: previous?.id };
  run.checks.push(result);
  const ok = testing || result.outcome === 'PASS';
  const changed = ok && before !== after;
  if (changed) commit(step, tree, title, output.message!);
  if (ok) {
    if (inspect(repo, ['rev-parse', run.head + '^{tree}']).trim() !== tree) throw new Problem('labChanged');
    result.commit = run.head;
  }
  const summary = format('lab.checkCount', { passed: result.passed, failed: result.failed });
  const feedback = correction ? text['agents.corrected'] + ' ' + output.message : !ok ? text['lab.devRetry'] : undefined;
  messages.push({ author: 'worker:print', text: (feedback ? feedback + ' ' : '') + summary });
  exit(step, definition ? 'committed' : ok && !correction ? 'passed' : 'failed', actor, {
    ...evidence, feedback, ...(changed && { title, files: [path] })
  });
}

export async function applyAnswer(step: Step, output: Record<string, string>) {
  const { run, workspace, messages } = step;
  const live = run.live!;
  const attempt = live.attempts.at(-1)!;
  const actor = 'agent:' + attempt.role;
  messages.push({ author: actor, text: output.message! });
  delete live.request;
  live.pending = false;
  if (run.stage === 'spec' || run.stage === 'design') draft(step, output);
  else if (run.stage === 'human_validation') guide(run, output);
  else if (run.stage === 'review') {
    committedInputs(step);
    const input = reviewInput(workspace.path, run);
    exit(step, output.action!, actor, {
      context: attempt.context, resumed: false, input_check: input.focused.id,
      feedback: output.message, review_sha256: digest(JSON.stringify(input))
    });
    live.pending = output.action !== 'approved';
  } else {
    await change(step, attempt, output);
    live.pending = true;
  }
  attempt.status = 'completed';
  attempt.finished = new Date().toISOString();
}
