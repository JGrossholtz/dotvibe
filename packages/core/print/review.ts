import { workerPaths } from '../paths.js';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { digest } from '../board.js';
import { Problem } from '../errors.js';
import { presentation } from '../locale.js';
import { execute, isolatedSuite, layoutFile, layoutSource, testFile, testSource } from './checks.js';
import { criteria } from './flow.js';
import { describe, modelFile, specFile } from './documents.js';
import { exit, type Run, type Step } from './flow.js';
import { invite } from './validation.js';
import { fileAt, inspect } from './revisions.js';

const { text, format } = presentation();

export function reviewInput(repo: string, run: Run) {
  const dev = [...run.history].reverse().find(e => e.stage === 'dev');
  const focused = run.checks.find(c => c.id === dev?.check);
  const tree = inspect(repo, ['rev-parse', run.head + '^{tree}']).trim();
  if (dev?.outcome !== 'passed' || dev.head !== run.head || !focused || focused.scope !== 'focused' ||
      focused.phase !== 'candidate' || focused.commit !== run.head || focused.tree !== tree ||
      focused.exit !== 0 || focused.outcome !== 'PASS' || focused.failed || !focused.passed ||
      focused.cases.length !== focused.passed || focused.cases.some(c => c.outcome !== 'PASS')) throw new Problem('labCheck');

  // A positive allowlist prevents leaking ticket notes, authorship, exercise choices or proposed verdicts.
  return {
    candidate: run.head, criteria: criteria(repo, run), design: fileAt(repo, run.head, modelFile),
    source: fileAt(repo, run.head, layoutFile), tests: fileAt(repo, run.head, testFile),
    diff: inspect(repo, ['diff', '--no-ext-diff', '--no-textconv', '--no-color', '--no-renames', run.base,
      run.head, '--', specFile, modelFile, layoutFile, testFile]),
    focused
  };
}

export type ReviewInput = ReturnType<typeof reviewInput>;
const findings = {
  architecture: text['lab.reviewArchitecture'], coverage: text['lab.reviewCoverage'],
  code: text['lab.reviewCode'], approved: text['lab.reviewPassed']
};

export async function isolatedReview(home: string, input: ReviewInput) {
  const root = mkdtempSync(join(workerPaths(home).runtime, 'print-review-'));
  const entry = fileURLToPath(new URL('./reviewer.js', import.meta.url));
  try {
    return await new Promise<keyof typeof findings>((resolve, reject) => {
      const child = execFile(process.execPath, ['--permission', entry], {
        cwd: root, env: { SystemRoot: process.env.SystemRoot }, timeout: 10000,
        windowsHide: true, encoding: 'utf8', maxBuffer: 4096
      }, (error, stdout) => {
        if (error || !Object.hasOwn(findings, stdout)) return reject(new Problem('labReview'));
        resolve(stdout as keyof typeof findings);
      });
      child.stdin!.on('error', () => reject(new Problem('labReview')));
      child.stdin!.end(JSON.stringify(input));
    });
  } finally { rmSync(root, { force: true, recursive: true }); }
}

export async function review(step: Step) {
  const { run, workspace, messages } = step;
  const input = reviewInput(workspace.path, run);
  const verdict = await isolatedReview(step.home, input);
  const feedback = findings[verdict];
  messages.push({ author: 'agent:reviewer', text: feedback });
  exit(step, verdict, 'agent:reviewer', { context: 'ctx-' + randomUUID(), resumed: false, feedback,
    review_sha256: digest(JSON.stringify(input)), input_check: input.focused.id });
  if (verdict === 'architecture') {
    run.descriptions.contract = describe(run.settings).contract;
    messages.push({ author: 'agent:designer', text: text['lab.revisedDesign'], after: true });
  }
}

export function reviewedInput(repo: string, run: Run) {
  const last = [...run.history].reverse().find(e => e.stage === 'review');
  const input = reviewInput(repo, run);
  if (!last || last.outcome !== 'approved' || last.head !== run.head || last.actor !== 'agent:reviewer' ||
      last.input_check !== input.focused.id || last.review_sha256 !== digest(JSON.stringify(input)) ||
      !last.context || last.resumed) throw new Problem('labReview');
  return input;
}

export async function globalTests(step: Step) {
  const { run, workspace, messages } = step;
  const input = reviewedInput(workspace.path, run);
  // Only the known implementation and its compatibility exercise can reach a full run.
  const layout = { simplified: run.simplified };
  if (!run.live && ((input.source !== layoutSource(run.settings, layout) && input.source !== layoutSource(run.settings, { ...layout, regression: true })) ||
      input.tests !== testSource(run.spec!, run.design!, run.settings))) throw new Problem('labChanged');
  const result = run.live ? await isolatedSuite(input.source, input.tests, input.focused.tree, 'global')
    : await execute(step.home, workspace.path, input.focused.tree, input.source, input.tests, 'global');
  result.commit = run.head;
  run.checks.push(result);
  const feedback = result.failed
    ? format('lab.globalFailure', { cases: result.cases.filter(c => c.outcome === 'FAIL').map(c => c.name).join('”, “') })
    : format('lab.globalSuccess', { count: result.passed, commit: run.head.slice(0, 10) });
  messages.push({ author: 'worker:print', text: feedback });
  if (run.live) run.live.pending = !!result.failed;
  exit(step, result.failed ? 'failed' : 'passed', 'worker:print', { feedback, check: result.id });
  invite(step);
}
