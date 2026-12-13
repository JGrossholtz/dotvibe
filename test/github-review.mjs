export const first = '1'.repeat(40);
export const next = '2'.repeat(40);
export const base = 'a'.repeat(40);

export function selection(candidate = first) {
  return { repository: 'sample/lab', repository_id: 33, pull_request: 31,
    work_branch: 'dotvibe/DV-sample', target_branch: 'release/2.1', base_oid: base, candidate };
}

export function reviewFixture(selected = selection()) {
  const page = (...nodes) => ({ pageInfo: { hasNextPage: false }, nodes });
  const sha = selected.candidate;
  const author = { __typename: 'User', databaseId: 18 };
  const time = '2026-12-10T12:00:00Z';
  const review = { id: 'PRR_review1', author, state: 'APPROVED', commit: { oid: sha }, submittedAt: time };
  const app = { id: 'APP_ci', slug: 'verify' };
  const run = { __typename: 'CheckRun', id: 'CR_12', name: 'Build', isRequired: true, status: 'COMPLETED',
    conclusion: 'SUCCESS', completedAt: time, checkSuite: { app, commit: { oid: sha } } };
  const status = { __typename: 'StatusContext', id: 'SC_21', context: 'Lint', isRequired: true,
    creator: { __typename: 'User', databaseId: 14 }, commit: { oid: sha }, state: 'SUCCESS', createdAt: time };
  const policy = { id: 'BPR_main', requiresStatusChecks: true, requiresApprovingReviews: true,
    requiredApprovingReviewCount: 1, requiredStatusChecks: [{ context: 'Build', app }, { context: 'Lint', app: null }] };
  const pull = { number: selected.pull_request, state: 'OPEN', isDraft: false, mergeable: 'MERGEABLE',
    mergeStateStatus: 'CLEAN', reviewDecision: 'APPROVED', author: { __typename: 'User', databaseId: 9 },
    baseRefName: selected.target_branch, baseRefOid: selected.base_oid, baseRef: { branchProtectionRule: policy },
    headRefName: selected.work_branch, headRefOid: sha, headRepository: { databaseId: selected.repository_id },
    headRef: { target: { oid: sha } }, latestOpinionatedReviews: page(review),
    commits: { nodes: [{ commit: { oid: sha, statusCheckRollup: { state: 'SUCCESS', contexts: page(run, status) } } }] } };
  const response = { data: { repository: { databaseId: selected.repository_id, nameWithOwner: selected.repository, pullRequest: pull },
    viewer: { databaseId: 64 } } };
  return { response, review, run, status, policy, pull };
}
