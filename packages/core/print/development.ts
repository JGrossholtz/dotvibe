import { Problem } from '../errors.js';
import { git } from '../git.js';
import { presentation } from '../locale.js';
import { execute, layoutFile, layoutSource, testFile, testSource } from './checks.js';
import { modelFile, modelSource, specFile, specSource } from './documents.js';
import { authorSession, exit, type Run, type Step } from './flow.js';
import { globalTests, review } from './review.js';
import { candidateTree, fileAt, inspect, prepareCommit } from './revisions.js';

const { text, format } = presentation();

function inputs({ run, workspace }: Step) {
  const { spec, design, revision, descriptions, settings, head, history } = run;
  const { path } = workspace;
  if (!spec || !design || !history.some(e => e.stage === 'spec' && e.head === spec && e.reviewed)
      || !history.some(e => e.stage === 'design' && e.head === design && e.reviewed)
      || git(path, ['merge-base', '--is-ancestor', spec, design], {}) === null
      || git(path, ['merge-base', '--is-ancestor', design, head], {}) === null
      || fileAt(path, head, specFile) !== specSource(settings, revision + 1)
      || fileAt(path, head, modelFile) !== modelSource(settings, descriptions, run.design_revision)) throw new Problem('labChanged');
  return { spec, design, settings };
}

// Practice cases alter real input files. Only actual findings and failed checks clear the corresponding defect.
function implementation(run: Run) {
  const seen = (stage: string, outcome: string) => run.history.some(e => e.stage === stage && e.outcome === outcome);
  return layoutSource(run.settings, {
    simplified: run.simplified,
    geometry: run.exercise === 'limit' || (run.exercise === 'retry' && !seen('dev', 'failed')),
    duplicate: ['code', 'guided'].includes(run.exercise) && !seen('review', 'code'),
    regression: ['regression', 'guided'].includes(run.exercise) && !seen('global_test', 'failed')
  });
}

function commit(step: Step, tree: string, title: string, detail: string) {
  const { run, workspace } = step;
  run.head = prepareCommit(workspace, run.head, tree, title, detail, ['Spec-Commit: ' + run.spec, 'Design-Commit: ' + run.design]);
}

function testChange(step: Step, tests: string) {
  const { run, workspace, home } = step;
  const before = git(workspace.path, ['show', run.head + ':' + testFile], {}) ?? '';
  return candidateTree(home, workspace, run.head, [{ path: testFile, before, after: tests }]);
}

async function defineTests(step: Step) {
  const actor = 'agent:test-author';
  const { run, workspace, home, messages } = step;
  const { spec, design, settings } = inputs(step);
  const binding = authorSession(step);
  const returning = run.history.some(e => e.stage === run.stage);
  const issue = returning ? undefined : run.exercise === 'coverage' ? 'coverage'
    : ['correction', 'guided'].includes(run.exercise) ? 'contradiction' : undefined;
  const tests = testSource(spec, design, settings, issue);
  const tree = testChange(step, tests);
  const title = 'test(print): define margin boundaries, layout and output';
  commit(step, tree, title, 'Cover the reviewed print settings at unit, integration and system levels before changing the implementation.');
  const baseline = returning ? implementation(run) : layoutSource(run.original, { simplified: run.simplified });
  const result = await execute(home, workspace.path, tree, baseline, tests, 'baseline');
  result.commit = run.head;
  run.checks.push(result);
  messages.push({ author: actor, text: format('lab.testCommit', { spec: spec.slice(0, 10), design: design.slice(0, 10) })
    + ' ' + format('lab.checkCount', { passed: result.passed, failed: result.failed }) });
  exit(step, 'committed', actor, { ...binding, title, check: result.id, files: [testFile] });
}

async function develop(step: Step) {
  const actor = 'agent:developer';
  const { run, workspace, home, messages } = step;
  const { spec, design, settings } = inputs(step);
  const binding = authorSession(step);
  const firstTests = [...run.history].reverse().find(entry => entry.stage === 'test_definition');
  if (!firstTests?.check || !run.checks.some(c => c.id === firstTests.check && c.commit === firstTests.head)
      || firstTests.context === binding.context) throw new Problem('labCheck');
  const tests = fileAt(workspace.path, run.head, testFile);
  const expected = testSource(spec, design, settings);
  const contradiction = tests === testSource(spec, design, settings, 'contradiction');
  if (!contradiction && tests !== expected && tests !== testSource(spec, design, settings, 'coverage')) throw new Problem('labChanged');
  const source = implementation(run);
  const before = fileAt(workspace.path, run.head, layoutFile);
  const tree = source === before ? inspect(workspace.path, ['rev-parse', run.head + '^{tree}']).trim()
    : candidateTree(home, workspace, run.head, [{ path: layoutFile, before, after: source }]);
  const result = await execute(home, workspace.path, tree, source, tests, 'candidate');
  run.checks.push(result);
  const evidence = { ...binding, check: result.id };
  if (result.failed) {
    if (contradiction) {
      const title = 'test(print): correct the inclusive minimum assertion';
      commit(step, testChange(step, expected), title, text['lab.devFix']);
      messages.push({ author: actor, text: text['lab.devFix'] });
      exit(step, 'failed', actor, { ...evidence, title, files: [testFile] });
    } else {
      messages.push({ author: actor, text: text['lab.devRetry'] });
      exit(step, 'failed', actor, evidence);
    }
    return;
  }
  if (contradiction) throw new Problem('labCheck');
  const previous = run.history.at(-1);
  const title = previous?.outcome === 'code' ? 'refactor(print): reuse the shared minimum in validation'
    : previous?.outcome === 'revise' ? 'refactor(print): share the horizontal and vertical inset'
    : previous?.stage === 'global_test' ? 'fix(print): preserve explicit page dimensions'
    : 'feat(print): apply ' + settings.size + ' and ' + settings.margin + ' mm defaults';
  if (source !== before) commit(step, tree, title, (previous?.feedback ?? 'Apply the reviewed print settings.') +
    ' The focused print checks passed on this tree.');
  if (inspect(workspace.path, ['rev-parse', run.head + '^{tree}']).trim() !== tree) throw new Problem('labChanged');
  result.commit = run.head;
  messages.push({ author: actor, text: format(source === before ? 'lab.rechecked' : 'lab.devPass', { commit: run.head.slice(0, 12) }) });
  exit(step, 'passed', actor, { ...evidence, ...(source !== before && { title, files: [layoutFile] }) });
}

export const automatic = (run: Run) => !run.blocked && ['test_definition', 'dev', 'review', 'global_test'].includes(run.stage);

export async function executeStep(step: Step) {
  const { run, workflow } = step;
  const limits = workflow.retry_policy!;
  if (run.history.length >= limits.max_total_transitions ||
      run.history.filter(e => e.stage === run.stage).length >= limits.max_attempts_per_stage) throw new Problem('labLimit');
  if (run.stage === 'test_definition') return defineTests(step);
  if (run.stage === 'dev') return develop(step);
  inputs(step);
  if (run.stage === 'review') return review(step);
  if (run.stage === 'global_test') return globalTests(step);
  throw new Problem('labStage');
}
