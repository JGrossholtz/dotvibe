import { writeFileSync } from 'node:fs';
import { transitionLab } from './transition.mjs';

export async function correctionLoop(t) {
  const lab = await transitionLab(t);
  const git = (...args) => lab.git('-C', lab.workspace.path, '-c', 'user.name=Paper fixture',
    '-c', 'user.email=paper@example.invalid', ...args);
  const commit = value => {
    writeFileSync(lab.input, value);
    git('add', 'verify.mjs', 'paper.txt');
    git('commit', '-m', 'Select ' + value);
    return git('rev-parse', 'HEAD');
  };
  const initial = lab.read();
  const old = commit('Letter');
  const failed = lab.check(1);
  const fix = lab.propose('failed', failed.run_id);
  const corrected = commit('A4');
  const rerun = lab.propose('completed', undefined, ['--reason', 'Use the requested metric paper.']);
  const passed = lab.check();
  const review = lab.propose('passed', passed.run_id);
  const visits = [initial.visit_id, fix.transition.next_visit, rerun.transition.next_visit, review.transition.next_visit];
  return { lab, git, initial, old, corrected, visits, failed, fix, rerun, passed, review };
}
