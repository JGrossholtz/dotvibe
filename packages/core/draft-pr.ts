import { execFile } from 'node:child_process';
import { devNull } from 'node:os';
import { promisify } from 'node:util';
import { digest } from './board.js';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import { destination, git, gitHubProject, localBranch, remoteBranch } from './git.js';
import { githubRead, githubUser } from './github.js';
import type { Project } from './tickets.js';
import { withWorkspace } from './worktrees.js';

function local(project: Project, home: string, ticket: string) {
  return withWorkspace(project, ticket, home, 'inspect', (workspace, record, _, worktree) => {
    const { source, title, workflow } = record.ticket;
    if (workflow === 'prototype') throw new Problem('manualOnly');
    const { remote, target_branch } = source;
    if (!remote || !source.remote_fingerprint) throw new Problem('unverifiedTarget');
    const urls = destination(project.repo, remote);
    const repository = gitHubProject(urls.fetch);
    const { branch: work_branch, base: base_oid, path } = workspace;
    if (urls.fingerprint !== source.remote_fingerprint || !repository || /\/\.{1,2}$/.test(repository)
        || repository.toLowerCase() !== gitHubProject(urls.push)?.toLowerCase()
        || target_branch === work_branch || remoteBranch(project.repo, remote, target_branch) !== base_oid) {
      throw new Problem('unverifiedTarget');
    }
    const candidate = localBranch(path, work_branch);
    if (git(path, ['merge-base', '--is-ancestor', base_oid, candidate]) !== '') throw new Problem('unverifiedTarget');
    const names = git(path, ['diff', '--no-ext-diff', '--no-textconv', '--name-only', '-z', base_oid, candidate, '--']);
    if (names === null || (names && !names.endsWith('\0'))) throw new Problem('unverifiedFiles');
    if (!title.trim() || title.length > 240 || /[\u0000-\u001f]/.test(title)
        || [title, target_branch, repository, work_branch].some(sensitive)) throw new Problem('privateInput');
    const plan = { ticket, repository, remote, target_branch, base_oid, work_branch, candidate,
      changed_files: names.split('\0').length - 1, title, body: 'Ticket: ' + ticket };
    const binding = digest(JSON.stringify([plan, worktree, urls, record.raw]));
    return { plan, binding, urls, linked: source.pull_request };
  });
}
type Local = ReturnType<typeof local>;

// Keep remote I/O outside the checkout lock and the daemon's event loop.
async function refs(repo: string, { plan, urls }: Local) {
  const base = 'refs/heads/' + plan.target_branch;
  const branch = 'refs/heads/' + plan.work_branch;
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  const { stdout } = await promisify(execFile)('git', ['-c', 'core.hooksPath=' + devNull,
    '-c', 'credential.helper=', 'ls-remote', '--refs', '--', urls.fetch, base, branch], {
    cwd: repo, timeout: 15000, windowsHide: true, maxBuffer: 4096,
    env: { ...env, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_ALLOW_PROTOCOL: 'ssh:https',
      GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1',
      GIT_SSH_COMMAND: 'ssh -o BatchMode=yes -o StrictHostKeyChecking=yes' }
  }).catch(() => { throw new Problem('unverifiedTarget'); });
  const targets = stdout.trimEnd().split('\n');
  if (!targets.includes(plan.base_oid + '\t' + base)) throw new Problem('unverifiedTarget');
  if (targets.length === 1) return false;
  if (targets.length !== 2 || !targets.includes(plan.candidate + '\t' + branch)) throw new Problem('draftConflict');
  return true;
}

async function identify(repository: string) {
  const account = await githubUser();
  const data = await githubRead('repos/' + repository, '{id,full_name}');
  if (!Number.isSafeInteger(data?.id) || data.id < 1 || typeof data.full_name !== 'string'
      || data.full_name.toLowerCase() !== repository.toLowerCase()) throw new Problem('unverifiedTarget');
  return { account, repository_id: data.id as number };
}

export async function previewDraft(project: Project, home: string, ticket: string) {
  const selection = local(project, home, ticket);
  const { plan, binding, linked } = selection;
  if (linked !== null) throw new Problem('draftConflict');
  if (!plan.changed_files) return { ...plan, status: 'empty' };
  const existing = await refs(project.repo, selection);
  const identity = await identify(plan.repository);
  if (identity.account !== await githubUser() || local(project, home, ticket).binding !== binding) {
    throw new Problem('unverifiedTarget');
  }
  return { ...plan, ...identity, push: !existing, status: 'ready', revision: digest(JSON.stringify([binding, identity])) };
}
