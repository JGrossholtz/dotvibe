import { githubRead, githubUser } from './github.js';
import { Problem } from './errors.js';
import { git, gitHubProject } from './git.js';

export function assignmentRepo(repo: string, alias: string | null) {
  if (!alias || !/^[\w][\w.-]*$/.test(alias)) return;
  const name = gitHubProject(git(repo, ['remote', 'get-url', alias]) ?? '');
  if (name && !/\/\.{1,2}$/.test(name)) return name;
}

export async function fetchAssignees(repository: string, number: number, pull: boolean) {
  const valid = (id: number) => Number.isSafeInteger(id) && id > 0;
  try {
    const user = await githubUser();
    const data = await githubRead('repos/' + repository + '/issues/' + number,
      '{number,repository_url,is_pr:has("pull_request"),assignees:(.assignees | map(.id))}');
    if (data.number !== number || data.is_pr !== pull || !Array.isArray(data.assignees) || !data.assignees.every(valid)
        || data.repository_url.toLowerCase() !== 'https://api.github.com/repos/' + repository.toLowerCase()
        || await githubUser() !== user) throw new Problem('assignmentUnavailable');
    const assignees = data.assignees.map((id: number) => 'github:' + id) as string[];
    return { account: user, assignees, checked_at: new Date().toISOString() };
  } catch {
    // Drop account output, diagnostic details and any incomplete projection.
    throw new Problem('assignmentUnavailable');
  }
}
