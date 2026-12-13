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

export async function recommend(lab) {
  const view = await lab.request();
  return lab.request({ result: 'ready', candidate: view.integration.digest, reason: 'Reviewed the change to A4.' }, view.revision);
}

// The viewer is a test double in this disposable repository.
export async function approveFixture(lab) {
  lab.commit();
  lab.pass();
  await recommend(lab);
  const v = await lab.request();
  await lab.request({ result: 'approved', candidate: v.integration.digest, reason: 'The fixture requires A4.' }, v.revision);
  return lab.request();
}
