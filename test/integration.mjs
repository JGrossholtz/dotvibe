import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { transitionLab } from './transition.mjs';

export async function integrationLab(t, target = 'trial', configure) {
  const lab = await transitionLab(t, 'test', configure, target);
  const work = (...args) => lab.git('-C', lab.workspace.path, '-c', 'user.email=paper@example.invalid',
    '-c', 'user.name=Paper fixture', ...args);
  const base = lab.git('rev-parse', target);
  const tip = () => lab.git('rev-parse', 'refs/heads/' + target);
  const commit = (paper = 'A4') => {
    writeFileSync(lab.input, paper);
    work('add', 'verify.mjs', 'paper.txt');
    work('commit', '-qm', 'Select ' + paper, '-m', 'Ticket: ' + lab.id);
    return work('rev-parse', 'HEAD');
  };
  const pass = () => {
    const run = lab.check();
    return lab.propose('passed', run.run_id);
  };
  const edit = (name, value) => writeFileSync(join(lab.workspace.path, name), value);
  return { ...lab, work, base, target, tip, commit, pass, edit };
}
