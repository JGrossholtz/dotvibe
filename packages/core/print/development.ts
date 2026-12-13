import { randomUUID } from 'node:crypto';
import { Problem } from '../errors.js';
import { git } from '../git.js';
import { presentation } from '../locale.js';
import { execute, layoutFile, layoutSource, testFile, testSource } from './checks.js';
import { modelFile, modelSource, specFile, specSource } from './documents.js';
import { exit, type Run, type Step } from './flow.js';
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
      || fileAt(path, head, modelFile) !== modelSource(settings, descriptions, revision + 1)) throw new Problem('labChanged');
  return { spec, design, settings };
}

function session(run: Run, actor: string) {
  const previous = [...run.history].reverse().find(entry => entry.actor === actor);
  return { context: previous?.context ?? 'ctx-' + randomUUID(), resumed: !!previous, input_check: run.checks.at(-1)?.id };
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
  const binding = session(run, actor);
  const tests = testSource(spec, design, settings, run.exercise === 'correction' && !binding.resumed);
  const tree = testChange(step, tests);
  const title = 'test(print): define margin boundaries, layout and output';
  commit(step, tree, title, 'Cover the reviewed print settings at unit, integration and system levels before changing the implementation.');
  const result = await execute(home, workspace.path, tree, layoutSource(run.original), tests, 'baseline');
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
  const binding = session(run, actor);
  const firstTests = [...run.history].reverse().find(entry => entry.stage === 'test_definition');
  if (!firstTests?.check || !run.checks.some(c => c.id === firstTests.check && c.commit === firstTests.head)
      || firstTests.context === binding.context) throw new Problem('labCheck');
  const tests = fileAt(workspace.path, run.head, testFile);
  const expected = testSource(spec, design, settings, false);
  const contradiction = tests !== expected;
  if (contradiction && tests !== testSource(spec, design, settings, true)) throw new Problem('labChanged');
  const source = layoutSource(settings, run.exercise === 'retry' && !binding.resumed);
  const before = fileAt(workspace.path, run.head, layoutFile);
  const tree = candidateTree(home, workspace, run.head, [{ path: layoutFile, before, after: source }]);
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
  const title = 'feat(print): apply ' + settings.size + ' and ' + settings.margin + ' mm defaults';
  commit(step, tree, title, 'Use the approved settings for page rendering and margin validation. The focused print checks passed on this tree.');
  if (inspect(workspace.path, ['rev-parse', run.head + '^{tree}']).trim() !== tree) throw new Problem('labChanged');
  result.commit = run.head;
  messages.push({ author: actor, text: format('lab.devPass', { commit: run.head.slice(0, 12) }) });
  exit(step, 'passed', actor, { ...evidence, title, files: [layoutFile] });
}

export const automatic = (run: Run) => !run.blocked && ['test_definition', 'dev'].includes(run.stage);

export async function executeStep(step: Step) {
  const { run, workflow } = step;
  const limits = workflow.retry_policy!;
  if (run.history.length >= limits.max_total_transitions ||
      run.history.filter(e => e.stage === run.stage).length >= limits.max_attempts_per_stage) throw new Problem('labLimit');
  if (run.stage === 'test_definition') return defineTests(step);
  if (run.stage === 'dev') return develop(step);
  throw new Problem('labStage');
}
