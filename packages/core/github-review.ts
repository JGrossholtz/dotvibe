import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import { utcTime } from './tickets.js';

export type ReviewTarget = {
  repository: string; repository_id: number; pull_request: number; work_branch: string;
  target_branch: string; base_oid: string; candidate: string;
};

function expect(ok: unknown): asserts ok {
  if (!ok) throw new Problem('invalidReview');
}

function object(value: unknown) {
  expect(value && typeof value === 'object' && !Array.isArray(value));
  return value as Record<string, unknown>;
}

function page(connection: unknown) {
  const { nodes, pageInfo } = object(connection);
  expect(object(pageInfo).hasNextPage === false && Array.isArray(nodes) && nodes.length <= 100);
  return nodes.map(object);
}

function label(value: unknown) {
  expect(typeof value === 'string' && value.length <= 256 && value.trim() === value && value
    && !/[\u0000-\u001f\u007f]/.test(value) && !sensitive(value));
  return value;
}

function code(value: unknown) {
  expect(typeof value === 'string' && /^[A-Z_]{1,48}$/.test(value));
  return value;
}

function oid(value: unknown) {
  expect(typeof value === 'string' && /^[a-f0-9]{40}$/.test(value));
  return value;
}

function id(value: unknown) {
  const token = label(value);
  expect(/^[A-Za-z0-9_+/=-]+$/.test(token));
  return token;
}

function account(value: unknown) {
  expect(typeof value === 'number' && Number.isSafeInteger(value) && value > 0);
  return 'github:' + value;
}

function user(value: unknown) {
  if (value === null) return null;
  const author = object(value);
  return author.__typename === 'User' ? account(author.databaseId) : null;
}

function protection(value: unknown) {
  if (value === null) return null;
  const rule = object(value);
  const { requiresApprovingReviews, requiresStatusChecks, requiredApprovingReviewCount: minimum } = rule;
  expect(typeof requiresApprovingReviews === 'boolean' && typeof requiresStatusChecks === 'boolean');
  expect((minimum === null && !requiresApprovingReviews)
    || (typeof minimum === 'number' && Number.isInteger(minimum) && minimum >= 0));
  const checks = rule.requiredStatusChecks;
  expect(Array.isArray(checks) || (checks === null && !requiresStatusChecks));
  return { id: id(rule.id), minimum_reviews: requiresApprovingReviews ? minimum : 0,
    requires_checks: requiresStatusChecks, contexts: (checks ?? []).map(item => {
      const { context, app } = object(item);
      return { name: label(context), app: app === null ? null : id(object(app).id) };
    }) };
}

function check(node: Record<string, unknown>) {
  const { isRequired: required, __typename: kind } = node;
  expect(typeof required === 'boolean');
  const common = { id: id(node.id), required };
  if (kind === 'CheckRun') {
    const { app, commit } = object(node.checkSuite);
    const { completedAt: at } = node;
    expect(at === null || utcTime(at));
    return { ...common, kind, name: label(node.name), candidate: oid(object(commit).oid),
      origin: app === null ? null : id(object(app).id), at, status: code(node.status),
      result: node.conclusion === null ? null : code(node.conclusion) };
  }
  expect(kind === 'StatusContext' && utcTime(node.createdAt));
  return { ...common, kind, name: label(node.context), candidate: oid(object(node.commit).oid),
    origin: user(node.creator), at: node.createdAt, status: null, result: code(node.state) };
}

export function assessReview(target: ReviewTarget, input: unknown) {
  const response = object(input);
  expect(response.errors === undefined);
  const data = object(response.data);
  const repo = object(data.repository);
  const pull = object(repo.pullRequest);
  expect(repo.databaseId === target.repository_id && label(repo.nameWithOwner).toLowerCase() === target.repository.toLowerCase()
    && pull.number === target.pull_request && object(pull.headRepository).databaseId === target.repository_id
    && pull.headRefName === target.work_branch && pull.baseRefName === target.target_branch);
  const head = oid(pull.headRefOid);
  const base = oid(pull.baseRefOid);
  const ref = pull.headRef === null ? null : oid(object(object(pull.headRef).target).oid);
  const policy = pull.baseRef === null ? null : protection(object(pull.baseRef).branchProtectionRule);
  const author = user(pull.author);
  const reviews = page(pull.latestOpinionatedReviews).map(review => {
    expect(utcTime(review.submittedAt));
    return { id: id(review.id), actor: user(review.author), candidate: oid(object(review.commit).oid),
      decision: code(review.state), at: review.submittedAt };
  });
  const commits = object(pull.commits).nodes;
  expect(Array.isArray(commits) && commits.length === 1);
  const commit = object(object(commits[0]).commit);
  expect(commit.oid === head);
  const rollup = commit.statusCheckRollup === null ? null : object(commit.statusCheckRollup);
  const checks = rollup ? page(rollup.contexts).map(check) : [];
  expect(new Set([...reviews, ...checks].map(item => item.id)).size === reviews.length + checks.length);
  expect(typeof pull.isDraft === 'boolean');
  const host = { state: code(pull.state), draft: pull.isDraft, mergeable: code(pull.mergeable),
    merge_state: code(pull.mergeStateStatus), decision: pull.reviewDecision === null ? null : code(pull.reviewDecision),
    rollup: rollup ? code(rollup.state) : null };

  const blockers: string[] = [];
  if (head !== target.candidate || head !== ref) blockers.push('headChanged');
  if (base !== target.base_oid || pull.baseRef === null) blockers.push('baseChanged');
  if (host.state !== 'OPEN' || host.draft || host.mergeable !== 'MERGEABLE' || host.merge_state !== 'CLEAN') {
    blockers.push('hostBlocked');
  }
  // GitHub can retain an approval on a later commit. Count only distinct, current opinions here.
  const approvals = new Set(reviews.filter(r => r.actor && r.actor !== author && r.candidate === head
    && r.decision === 'APPROVED').map(r => r.actor));
  if (host.decision !== 'APPROVED' || approvals.size < Math.max(1, policy?.minimum_reviews ?? 0)
      || reviews.some(r => r.decision === 'CHANGES_REQUESTED')) blockers.push('reviewRequired');

  const passed = (c: ReturnType<typeof check>) => c.candidate === head && c.origin && c.at && c.result === 'SUCCESS'
    && (c.kind === 'StatusContext' || c.status === 'COMPLETED');
  const required = checks.filter(c => c.required);
  if (host.rollup !== 'SUCCESS' || !checks.some(passed) || !required.every(passed)
      || (policy?.requires_checks && (!policy.contexts.length || !policy.contexts.every(rule =>
        required.some(c => c.name === rule.name && (!rule.app || (c.kind === 'CheckRun' && c.origin === rule.app))))))) {
    blockers.push('checksRequired');
  }
  return { account: account(object(data.viewer).databaseId), head, base, policy, host,
    reviews, checks, eligible: blockers.length === 0, blockers };
}
