import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { selectionLab, file, original } from './selection.mjs';

export const moved = original.replace('Letter', 'A3');

export async function choosePaper(t, options = {}) {
  const lab = await selectionLab(t, options);
  const source = lab.view();
  const choice = lab.cli('select', ['--revision', source.revision, '--hunk', source.hunks[0].id]);
  const prepare = (view = lab.view(), status) => lab.cli('prepare-integration', ['--revision', view.revision], status);
  const resume = (view = lab.view(), status) => lab.cli('resume-integration', ['--revision', view.revision], status);
  const move = (body = moved) => {
    lab.git('switch', '-q', 'trial');
    writeFileSync(join(lab.repo, file), body);
    lab.git('add', file);
    lab.git('commit', '-qm', 'Revise the target');
    const target = lab.git('rev-parse', 'HEAD');
    lab.git('switch', '-q', 'main');
    return target;
  };
  return { ...lab, source, choice, prepare, resume, move };
}
