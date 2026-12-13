import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { promisify } from 'node:util';
import { Problem } from './errors.js';
import { git } from './git.js';
import { externalEnv, gitHubProject } from './tools.js';

export function assignmentRepo(repo: string, alias: string | null) {
  if (!alias || !/^[\w][\w.-]*$/.test(alias)) return;
  const name = gitHubProject(git(repo, ['remote', 'get-url', alias]) ?? '');
  if (name && !/\/\.{1,2}$/.test(name)) return name;
}

async function api(resource: string, query: string) {
  const { stdout } = await promisify(execFile)('gh',
    ['api', '--hostname', 'github.com', '--method', 'GET', resource, '--jq', query],
    { cwd: homedir(), env: externalEnv(), windowsHide: true, timeout: 5000, maxBuffer: 128 * 1024 });
  return JSON.parse(stdout);
}

export async function fetchAssignees(repository: string, number: number, pull: boolean) {
  const valid = (id: number) => Number.isSafeInteger(id) && id > 0;
  try {
    const user = await api('user', '.id');
    if (!valid(user)) throw new Problem('assignmentUnavailable');
    const data = await api('repos/' + repository + '/issues/' + number,
      '{number,repository_url,is_pr:has("pull_request"),assignees:(.assignees | map(.id))}');
    if (data.number !== number || data.is_pr !== pull || !Array.isArray(data.assignees) || !data.assignees.every(valid)
        || data.repository_url.toLowerCase() !== 'https://api.github.com/repos/' + repository.toLowerCase()
        || await api('user', '.id') !== user) throw new Problem('assignmentUnavailable');
    const assignees = data.assignees.map((id: number) => 'github:' + id) as string[];
    return { account: 'github:' + user, assignees, checked_at: new Date().toISOString() };
  } catch {
    // Drop account output, diagnostic details and any incomplete projection.
    throw new Problem('assignmentUnavailable');
  }
}
