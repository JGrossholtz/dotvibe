import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { releaseLab } from './backlog.mjs';

export const print = 'SPEC-PRT-001', paper = 'SPEC-PAP-001', size = 'REQ-PAP-001', margins = 'REQ-PRT-001';
export const repository = 'button-lab';

export function traceLab(t) {
  const lab = releaseLab(t);
  const { early, late, git, repo, path } = lab;
  const specs = path('docs', 'specs');
  mkdirSync(specs, { recursive: true });
  function spec(file, id, parent, rule, title) {
    writeFileSync(join(specs, file + '.md'), [
      '---', 'id: ' + id, 'title: ' + title, 'revision: 2', 'parent: ' + parent, '---', '',
      '# ' + title, '', '## ' + rule + ' — ' + title, '', 'Respect the printing preferences.', ''
    ].join('\n'));
  }
  spec('print', print, null, margins, 'Print settings');
  spec('paper', paper, print, size, 'Paper size');
  const message = ['feat: select A4', '', 'A related issue mentions ' + margins + '.', '', 'Ticket: ' + early,
    'Spec: ' + print, 'Ticket: ' + late, 'Spec: ' + paper, 'Ticket: ' + early, 'Requirement: ' + size].join('\n');
  const base = git('rev-parse', 'HEAD');
  writeFileSync(join(repo, 'paper.txt'), 'A4\n');
  git('add', 'paper.txt');
  git('commit', '-qm', message);
  const oid = git('rev-parse', 'HEAD');
  const trace = (args, exit) => lab.invoke(['trace', ...args, '--offline'], exit);
  const links = (id, subtree = false) => trace(['links', id, ...subtree ? ['--subtree'] : []]);
  const details = () => trace(['commit', repository, oid]);
  const sidecar = fields => lab.save('trace/commits/' + repository + '/' + oid + '.yaml', {
    repository, commit: oid, author: 'local:test', reason: 'Reviewed the source change.', ...fields
  });
  return { ...lab, spec, trace, message, base, oid, links, details, sidecar };
}
