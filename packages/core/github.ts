import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { promisify } from 'node:util';
import { Problem } from './errors.js';
import { externalEnv } from './tools.js';

export async function githubRead(resource: string, query: string) {
  try {
    const { stdout } = await promisify(execFile)('gh',
      ['api', '--hostname', 'github.com', '--method', 'GET', resource, '--jq', query],
      { cwd: homedir(), env: externalEnv(), windowsHide: true, timeout: 5000, maxBuffer: 128 * 1024 });
    return JSON.parse(stdout);
  } catch {
    throw new Problem('githubUnavailable');
  }
}

export async function githubUser() {
  const id = await githubRead('user', '.id');
  if (!Number.isSafeInteger(id) || id < 1) throw new Problem('githubUnavailable');
  return 'github:' + id;
}

export async function createDraft(repository: string, proposal: {
  head: string; base: string; title: string; body: string;
}) {
  const running = promisify(execFile)('gh', ['api', '--hostname', 'github.com', '--method', 'POST',
    'repos/' + repository + '/pulls', '--input', '-', '--jq', '.number'],
    { cwd: homedir(), env: externalEnv(), windowsHide: true, timeout: 15000, maxBuffer: 1024 });
  // An early exit can close the pipe before the payload was fully written.
  running.child.stdin?.on('error', () => {}).end(JSON.stringify({ ...proposal, draft: true }));
  try {
    const number = JSON.parse((await running).stdout);
    if (Number.isSafeInteger(number) && number > 0) return number as number;
  } catch {
    // The host may have accepted the draft even when the response was lost.
  }
  throw new Problem('draftUncertain');
}

const reviewQuery = `query PullRequestEvidence($owner:String!, $name:String!, $number:Int!) {
  viewer { databaseId }
  repository(owner:$owner, name:$name) {
    databaseId nameWithOwner
    pullRequest(number:$number) {
      number state isDraft mergeable mergeStateStatus reviewDecision
      author { __typename ... on User { databaseId } }
      baseRefName baseRefOid
      baseRef { branchProtectionRule {
        id requiresStatusChecks requiresApprovingReviews requiredApprovingReviewCount
        requiredStatusChecks { context app { id } }
      } }
      headRefName headRefOid headRepository { databaseId } headRef { target { oid } }
      latestOpinionatedReviews(first:100) {
        pageInfo { hasNextPage }
        nodes { id author { __typename ... on User { databaseId } } state submittedAt commit { oid } }
      }
      commits(last:1) { nodes { commit {
        oid
        statusCheckRollup {
          state
          contexts(first:100) {
            pageInfo { hasNextPage }
            nodes {
              __typename
              ... on CheckRun {
                id name isRequired(pullRequestNumber:$number) status conclusion completedAt
                checkSuite { app { id } commit { oid } }
              }
              ... on StatusContext {
                id context isRequired(pullRequestNumber:$number) state createdAt
                creator { __typename ... on User { databaseId } } commit { oid }
              }
            }
          }
        }
      } } }
    }
  }
}`;

export async function readPullReview(repository: string, number: number): Promise<unknown> {
  const [owner, name] = repository.split('/');
  try {
    const { stdout } = await promisify(execFile)('gh',
      ['api', '--hostname', 'github.com', 'graphql', '-f', 'query=' + reviewQuery,
        '-f', 'owner=' + owner, '-f', 'name=' + name, '-F', 'number=' + number],
      { cwd: homedir(), env: externalEnv(), windowsHide: true, timeout: 8000, maxBuffer: 512 * 1024 });
    return JSON.parse(stdout);
  } catch {
    throw new Problem('githubUnavailable');
  }
}
