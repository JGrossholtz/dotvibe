import { execFile } from 'node:child_process';
import { devNull } from 'node:os';
import type { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import { digest } from './board.js';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import { destination, git, gitHubProject, localBranch, remoteBranch } from './git.js';
import { createDraft, githubRead, githubUser } from './github.js';
import type { Project } from './tickets.js';
import { withWorkspace } from './worktrees.js';

export function pullSelection(project: Project, home: string, ticket: string,
  link?: 'history' | { binding: string; number: number; repository_id: number }) {
  return withWorkspace(project, ticket, home, 'inspect', (workspace, record, _, worktree) => {
    const { source, title, workflow } = record.ticket;
    if (workflow === 'prototype') throw new Problem('manualOnly');
    const { remote, target_branch } = source;
    if (!remote || !source.remote_fingerprint) throw new Problem('unverifiedTarget');
    const urls = destination(project.repo, remote);
    const repository = gitHubProject(urls.fetch);
    const { branch: work_branch, base: base_oid, path } = workspace;
    const tracking_oid = remoteBranch(project.repo, remote, target_branch);
    if (urls.fingerprint !== source.remote_fingerprint || !repository || /\/\.{1,2}$/.test(repository)
        || repository.toLowerCase() !== gitHubProject(urls.push)?.toLowerCase()
        || target_branch === work_branch || (link !== 'history' && tracking_oid !== base_oid)) {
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
    const binding = digest(JSON.stringify([plan, worktree, urls, record.ticket.visit_id, record.ticket.workflow_snapshot]));
    if (link && link !== 'history') {
      if (binding !== link.binding || source.pull_request !== null) throw new Problem('draftChanged');
      record.update({}, { pull_request: link.number, github_repository: repository, github_repository_id: link.repository_id });
    }
    return { plan, binding, urls, tracking_oid, linked: source.pull_request, repository_id: source.github_repository_id,
      linked_repository: source.github_repository };
  });
}
type Local = ReturnType<typeof pullSelection>;

// Keep remote I/O outside the checkout lock and the daemon's event loop.
async function transport(repo: string, args: string[]) {
  const keys = git(repo, ['config', '--name-only', '--list'], {});
  if (keys === null || /^url\..*\.(?:push)?insteadof$/im.test(keys)) throw new Problem('unverifiedTarget');
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  const { stdout } = await promisify(execFile)('git', ['-c', 'core.hooksPath=' + devNull,
    '-c', 'credential.helper=', '-c', 'http.followRedirects=false', '-c', 'push.pushOption=', ...args], {
    cwd: repo, timeout: 15000, windowsHide: true, maxBuffer: 4096,
    env: { ...env, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_ALLOW_PROTOCOL: 'ssh:https',
      GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1',
      GIT_SSH_COMMAND: 'ssh -o BatchMode=yes -o StrictHostKeyChecking=yes' }
  }).catch(() => { throw new Problem('unverifiedTarget'); });
  return stdout;
}

async function refs(repo: string, { plan, urls }: Local) {
  const base = 'refs/heads/' + plan.target_branch;
  const branch = 'refs/heads/' + plan.work_branch;
  const stdout = await transport(repo, ['ls-remote', '--refs', '--', urls.fetch, base, branch]);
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

async function findDraft({ plan }: Local, repositoryId: number) {
  const owner = plan.repository.split('/')[0]!;
  // Include closed and retargeted requests. Neither authorizes creating a second PR.
  const query = new URLSearchParams({ state: 'all', head: owner + ':' + plan.work_branch, per_page: '2' });
  const result = await githubRead('repos/' + plan.repository + '/pulls?' + query,
    'map({number,state,draft,body,head:(.head|{ref,sha,repository_id:.repo.id}),base:(.base|{ref,sha,repository_id:.repo.id})})');
  if (!Array.isArray(result)) throw new Problem('githubUnavailable');
  if (!result.length) return null;
  const [pr] = result;
  if (result.length !== 1 || !Number.isSafeInteger(pr?.number) || pr.number <= 0
      || pr.draft !== true || pr.state !== 'open' || pr.body !== plan.body
      || pr.head?.repository_id !== repositoryId || pr.base?.repository_id !== repositoryId
      || pr.head.ref !== plan.work_branch || pr.head.sha !== plan.candidate
      || pr.base.ref !== plan.target_branch || pr.base.sha !== plan.base_oid) throw new Problem('draftConflict');
  return pr.number as number;
}

async function provision(db: DatabaseSync, project: Project, home: string, ticket: string, grant?: string) {
  const selected = pullSelection(project, home, ticket);
  const { plan, binding, linked } = selected;
  if (!plan.changed_files) {
    if (grant) throw new Problem('draftChanged');
    return { ...plan, status: 'empty' };
  }

  const scope = digest(JSON.stringify([project.repo, project.knowledge, ticket]));
  const saved = db.prepare('SELECT * FROM draft_requests WHERE scope = ?').get(scope);
  const existing = await refs(project.repo, selected);
  const identity = await identify(plan.repository);
  const review = digest(JSON.stringify([binding, identity]));
  const verify = async () => {
    const latest = await identify(plan.repository);
    const current = pullSelection(project, home, ticket);
    if (current.binding !== binding || current.linked !== linked
        || latest.account !== identity.account || latest.repository_id !== identity.repository_id) {
      throw new Problem('draftChanged');
    }
  };
  let number = await findDraft(selected, identity.repository_id);
  await verify();
  if ((number && !existing) || (saved?.number && saved.number !== number)
      || (linked !== null && (linked !== number || selected.repository_id !== identity.repository_id))) {
    throw new Problem('draftConflict');
  }
  if (!number && saved?.phase === 'sent') throw new Problem('draftUncertain');
  const revision = digest(JSON.stringify([review, existing, number]));
  const details = { ...plan, ...identity, push: !existing };
  if (!grant && linked === null) return { ...details, status: number ? 'found' : 'ready', pull_request: number, revision };
  if (grant && (grant !== revision || linked !== null)
      && !(existing && saved?.grant === grant && saved.review === review)) throw new Problem('draftChanged');

  if (linked === null) {
    if (!number) {
      db.prepare('INSERT OR REPLACE INTO draft_requests VALUES(?, ?, ?, ?, NULL)').run(scope, grant!, review, 'branch');
      if (!existing) {
        const ref = 'refs/heads/' + plan.work_branch;
        // An empty expected value is a create-only compare-and-swap. Never update an existing ref.
        await transport(project.repo, ['push', '--porcelain', '--no-follow-tags', '--recurse-submodules=no',
          '--force-with-lease=' + ref + ':', '--', selected.urls.push, plan.candidate + ':' + ref]);
      }
      if (!await refs(project.repo, selected)) throw new Problem('unverifiedTarget');
      number = await findDraft(selected, identity.repository_id);
      await verify();
      if (!number) {
        db.prepare("UPDATE draft_requests SET phase = 'sent' WHERE scope = ?").run(scope);
        const created = await createDraft(plan.repository, {
          title: plan.title, body: plan.body, head: plan.work_branch, base: plan.target_branch
        });
        number = await findDraft(selected, identity.repository_id);
        if (!number || number !== created) throw new Problem('draftUncertain');
      }
    }
    if (!await refs(project.repo, selected)) throw new Problem('unverifiedTarget');
    await verify();
    db.prepare('INSERT OR REPLACE INTO draft_requests VALUES(?, ?, ?, ?, ?)').run(scope, grant!, review, 'linked', number);
    pullSelection(project, home, ticket, { number, binding, repository_id: identity.repository_id });
  }
  return { ...details, status: 'linked', push: false, pull_request: number,
    url: 'https://github.com/' + plan.repository + '/pull/' + number };
}

export function drafts(db: DatabaseSync, home: string) {
  db.exec(`CREATE TABLE IF NOT EXISTS draft_requests(
    scope TEXT PRIMARY KEY, grant TEXT NOT NULL, review TEXT NOT NULL, phase TEXT NOT NULL, number INTEGER)`);
  const active = new Map<string, { grant: string; result: ReturnType<typeof provision> }>();
  return (project: Project, ticket: string, grant?: string) => {
    if (!grant) return provision(db, project, home, ticket);
    const pending = active.get(ticket);
    if (pending) {
      if (pending.grant !== grant) throw new Problem('draftChanged');
      return pending.result;
    }
    const result = provision(db, project, home, ticket, grant).finally(() => active.delete(ticket));
    active.set(ticket, { grant, result });
    return result;
  };
}
