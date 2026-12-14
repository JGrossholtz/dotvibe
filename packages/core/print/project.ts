import { mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { stringify } from 'yaml';
import { digest } from '../board.js';
import { Problem } from '../errors.js';
import { commonDir, git, repositoryRoot } from '../git.js';
import { createTask, exists, type Project, writeAtomic } from '../tickets.js';
import { canonical, privateDirectory, worker } from '../worker.js';
import { loadWorkflow, readKnowledge, snapshotOf } from '../workflow.js';
import { roles, instructions } from './roles.js';
import { prepareDestination } from './target.js';
import { describe, modelFile, modelSource, original, specFile, specSource } from './documents.js';

export const template = (file: string) =>
  readFileSync(new URL('../../../../templates/print/' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const profiles = [
  ['analyst', 'Spec analyst', 'analysis', 'Interpret one paper size and minimum margin at a time. Ask on ambiguity.'],
  ['designer', 'Technical designer', 'design', 'Trace settings through validation and rendering. Document the contract.'],
  ['test-author', 'Test author', 'testing', 'Use the two reviewed inputs. Define boundary, geometry and print checks.'],
  ['developer', 'Developer', 'implementation', 'Change only the layout implementation. Explain any inconsistent test separately.'],
  ['reviewer', 'Independent reviewer', 'reviewer', 'Read only the approved design, requirements, candidate and checks. Report concrete findings.']
] as const;
const manifest = stringify({
  schema_version: 1, id: 'print', name: 'Print Studio', storage: 'embedded',
  source: { id: 'print', default_branch: 'main' }, knowledge: { path: '.vibe' },
  workflow: 'workflow.yaml', agent_registry: 'agents/index.yaml', automation_enabled: false
});
const registry = (live: boolean, legacy: boolean) => stringify({
  schema_version: 1, revision: legacy ? 1 : 2,
  profiles: profiles.map(([id, name, role]) => ({ id, name, allowed_roles: [role], instructions: 'agents/' + id + '.md',
    runner: live ? 'codex' : 'local', provider: live ? 'openai' : 'offline',
    model: live ? roles[id].model : 'print-rules-v1', read_only: role === 'reviewer' }))
});
const rules = (live = false, version = 7) => ({
  'project.yaml': manifest, 'workflow.yaml': template(version === 7 ? 'workflow.yaml' : 'workflow-v' + version + '.yaml'),
  'agents/index.yaml': registry(live, version === 5),
  ...Object.fromEntries(profiles.map(([id, , , description]) => ['agents/' + id + '.md', live ? instructions(id, version !== 5) : description + '\n']))
});

export function checkedRoute(project: Project, live = false) {
  // A previous launch pins the original workflow and instructions, including its delivery gates.
  const source = readKnowledge(project.knowledge, 'workflow.yaml');
  const version = source === template('workflow-v5.yaml') ? 5 : source === template('workflow-v6.yaml') ? 6 : 7;
  for (const [file, content] of Object.entries(rules(live, version))) {
    if (readKnowledge(project.knowledge, file) !== content) throw new Problem('labMismatch');
  }
  const workflow = loadWorkflow(project);
  return { workflow, pin: snapshotOf(workflow).snapshot };
}

// The complete suite is meaningful only on the recognized sample project.
export function checkFiles(repo: string, tree: string) {
  const paths = git(repo, ['ls-tree', '-r', '-z', tree], {})?.split('\0').filter(Boolean);
  const known = new Set([...Object.keys(rules()).map(path => '.vibe/' + path), specFile, modelFile,
    'layout.mjs', 'test/compatibility.test.mjs']);
  if (!paths) throw new Problem('labMismatch');
  for (const entry of paths) {
    const [mode, path] = entry.split('\t');
    if (!mode?.startsWith('100644 blob ') || !path ||
        (path !== 'test/print.test.mjs' && !known.delete(path))) throw new Problem('labMismatch');
  }
  if (known.size || git(repo, ['show', tree + ':test/compatibility.test.mjs'], {}) !== template('compatibility.test.mjs')) {
    throw new Problem('labMismatch');
  }
}

function seed(project: Project, live: boolean) {
  const { repo, knowledge } = project;
  const init = (args: string[]) => {
    if (git(repo, args, {}) === null) throw new Problem('labLocation');
  };
  init(['init', '--template=', '-b', 'main']);
  init(['config', 'user.name', 'Print Studio']);
  init(['config', 'user.email', 'print@localhost.invalid']);
  init(['config', 'core.autocrlf', 'false']);
  for (const dir of ['agents', 'docs/arch', 'docs/specs']) mkdirSync(join(knowledge, dir), { recursive: true });
  for (const [file, content] of Object.entries(rules(live))) writeAtomic(join(knowledge, file), content);
  writeAtomic(join(repo, specFile), specSource(original, 1));
  writeAtomic(join(repo, modelFile), modelSource(original, describe(original), 1, live));
  writeAtomic(join(repo, 'layout.mjs'), template('layout.mjs'));
  mkdirSync(join(repo, 'test'));
  writeAtomic(join(repo, 'test/compatibility.test.mjs'), template('compatibility.test.mjs'));
  init(['add', '--', '.vibe', 'layout.mjs', 'test']);
  init(['commit', '-m', 'Set up the original Letter layout with a 20 mm minimum']);
  createTask(project, live ? { title: 'Improve the print layout', type: 'feature', branch: 'main', priority: 'P0',
    description: 'Ask me what I would like to change. Keep existing documents working.' } :
    { title: 'Choose a paper size and margins', type: 'feature', branch: 'main', priority: 'P0',
    description: 'Choose a default page size and minimum margin for new documents. Keep existing explicit page sizes working. Try A4 or A5 and a 10 mm margin.' });
}

// Only an explicit CLI launch can open a dedicated root. A checked-out workflow cannot grant this authority.
export function printProject(directory: string, live = false) {
  const root = canonical(resolve(directory));
  if (root !== resolve(directory)) throw new Problem('labLocation');
  const repo = join(root, 'project');
  const home = join(root, 'worker');
  const project: Project = { repo, knowledge: join(repo, '.vibe') };
  const marker = join(root, 'print-lab.json');
  const fresh = !exists(root, 'directory');
  if (fresh) {
    mkdirSync(root, { mode: 0o700 });
    // A home directory may itself be tracked. Keep the entire private root out of enclosing indexes.
    writeAtomic(join(root, '.gitignore'), '*\n');
    privateDirectory(repo);
    privateDirectory(home);
    seed(project, live);
    prepareDestination(repo, home);
    privateDirectory(join(root, 'deployment'));
    for (const name of ['plan.yaml', 'check.mjs', 'deploy.mjs']) {
      writeAtomic(join(root, 'deployment', name), template('deployment/' + name));
    }
  } else if (!exists(marker, 'file') || !exists(repo, 'directory') || !exists(home, 'directory')) {
    throw new Problem('labLocation');
  }
  if (!exists(join(root, '.gitignore'), 'file') || readFileSync(join(root, '.gitignore'), 'utf8') !== '*\n'
      || !exists(join(repo, '.git'), 'directory') || repositoryRoot(repo) !== repo || commonDir(repo) !== join(repo, '.git')
      || realpathSync(home) !== home || git(repo, ['remote']) !== '') throw new Problem('labMismatch');
  const workerId = worker(project, home).id;
  const { pin } = checkedRoute(project, live);
  const seedCommit = live ? git(repo, ['rev-list', '--max-parents=0', 'main'])?.trim() : undefined;
  if (live && !seedCommit?.match(/^[0-9a-f]{40,64}$/)) throw new Problem('labMismatch');
  const binding = JSON.stringify({ version: 2, worker: workerId, project: digest(repo), pin, seedCommit }) + '\n';
  if (fresh) writeAtomic(marker, binding);
  if (readFileSync(marker, 'utf8') !== binding) throw new Problem('labMismatch');
  return { project, home, root, seedCommit };
}
