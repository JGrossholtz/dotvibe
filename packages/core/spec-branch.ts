import { createHash } from 'node:crypto';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import { git } from './git.js';
import type { Ticket } from './tickets.js';

const prefix = 'dotvibe/';
const limit = 30 - prefix.length;
export const branchNaming = 'Choose a short branch slug describing the requested outcome. Use lowercase ASCII words separated by hyphens, at most 22 characters. dotvibe adds its own prefix for a maximum of 30 characters. Return the slug in branch_name, even when asking a question or proposing an epic.';

function slug(title: string, length: number) {
  const words = title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const clipped = words.slice(0, length);
  const boundary = clipped.lastIndexOf('-');
  return words.length > length && words[length] !== '-' && boundary > 0
    ? clipped.slice(0, boundary) : clipped;
}

export function validSpecBranch(branch: unknown): branch is string {
  return typeof branch === 'string' && branch.length <= 30 && /^dotvibe\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(branch);
}

export function chooseSpecBranch(repo: string, title: string, id: string, current?: string) {
  if (current && (title.length > 200 || sensitive(title) || !/[a-z]/i.test(slug(title, limit)))) {
    throw new Problem('invalidCompletion');
  }
  const short = slug(title.replace(/^dotvibe\//i, ''), limit) || 'task';
  const refs = git(repo, ['for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes']);
  if (refs === null) throw new Problem('workspaceMismatch');
  const branches = refs.split('\n').map(ref => ref.startsWith('refs/heads/') ? ref.slice(11) :
    ref.replace(/^refs\/remotes\/[^/]+\//, '')).filter(Boolean);
  function available(candidate: string) {
    return branches.every(branch => branch === current ||
      (branch !== candidate && !branch.startsWith(candidate + '/') && !candidate.startsWith(branch + '/')));
  }
  const first = prefix + short;
  if (available(first)) return first;
  for (let attempt = 0; attempt < 16; attempt++) {
    const suffix = createHash('sha256').update(id + ':' + attempt).digest('hex').slice(0, 6);
    const candidate = prefix + slug(short, limit - 7) + '-' + suffix;
    if (available(candidate)) return candidate;
  }
  throw new Problem('workspaceCreate');
}

export function namedBranch(ticket: Ticket, branch: string) {
  if (ticket.workflow !== 'standard-sdd' || ticket.stage !== 'spec' || ticket.prototype_handoff || ticket.source.pull_request !== null ||
      !ticket.source.spec_branch || ticket.source.spec_branch.named || !validSpecBranch(branch)) throw new Problem('workspaceMismatch');
  return { work_branch: branch, spec_branch: { ...ticket.source.spec_branch, named: true } };
}
