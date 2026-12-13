import assert from 'node:assert/strict';
import test from 'node:test';
import { first, next, selection, reviewFixture } from './github-review.mjs';

const assess = async (data, selected = selection()) => {
  const { assessReview } = await import('../dist/packages/core/github-review.js');
  return assessReview(selected, data.response);
};

test('DV-247 · bind the current opinion, check suite and status to distinct sources on the exact candidate', async () => {
  const data = reviewFixture();
  data.review.body = 'Never keep review text.';
  data.run.detailsUrl = 'https://example.invalid/private';
  const saved = await assess(data);
  assert.equal(saved.eligible, true);
  assert.deepEqual(saved.blockers, []);
  assert.equal(saved.head, first);
  assert.equal(saved.base, selection().base_oid);
  assert.equal(saved.account, 'github:64');
  assert.equal(saved.policy.minimum_reviews, 1);
  assert.deepEqual(saved.reviews, [{ id: 'PRR_review1', actor: 'github:18', candidate: first,
    decision: 'APPROVED', at: data.review.submittedAt }]);
  assert.deepEqual(saved.checks.map(c => [c.id, c.name, c.required, c.candidate, c.origin, c.result]), [
    ['CR_12', 'Build', true, first, 'APP_ci', 'SUCCESS'], ['SC_21', 'Lint', true, first, 'github:14', 'SUCCESS']
  ]);
  assert.doesNotMatch(JSON.stringify(saved), /Never keep|example.invalid/);
});

test('AG-247 · neither a prior opinion nor replayed passing contexts can qualify the next commit', async () => {
  const old = reviewFixture();
  const newer = selection(next);
  const stale = await assess(old, newer);
  assert.equal(stale.eligible, false);
  assert.ok(stale.blockers.includes('headChanged'));
  const current = reviewFixture(newer);
  current.review.commit.oid = first;
  current.run.checkSuite.commit.oid = first;
  current.status.commit.oid = first;
  const replay = await assess(current, newer);
  assert.deepEqual(replay.blockers.sort(), ['checksRequired', 'reviewRequired']);
  assert.equal(replay.reviews[0].candidate, first);
  assert.equal(replay.checks[0].candidate, first);
  current.review.commit.oid = next;
  assert.deepEqual((await assess(current, newer)).blockers, ['checksRequired']);
  current.run.checkSuite.commit.oid = next;
  current.status.commit.oid = next;
  assert.equal((await assess(current, newer)).eligible, true);
});

test('DV-GH-02 · retain required contexts, app identity, reviewer independence and host restrictions', async () => {
  for (const [change, reason] of [
    [d => { d.policy.requiredApprovingReviewCount = 2; }, 'reviewRequired'],
    [d => { d.review.author = d.pull.author; }, 'reviewRequired'],
    [d => { d.review.author = { __typename: 'Bot', databaseId: 88 }; }, 'reviewRequired'],
    [d => { d.review.state = 'CHANGES_REQUESTED'; }, 'reviewRequired'],
    [d => { d.pull.reviewDecision = 'REVIEW_REQUIRED'; }, 'reviewRequired'],
    [d => { d.pull.reviewDecision = null; }, 'reviewRequired'],
    [d => { d.run.checkSuite.app = { id: 'APP_other', slug: 'verify' }; }, 'checksRequired'],
    [d => { d.run.isRequired = false; }, 'checksRequired'],
    [d => { d.status.state = 'PENDING'; }, 'checksRequired'],
    [d => { d.run.conclusion = 'FAILURE'; }, 'checksRequired'],
    [d => { d.run.status = 'IN_PROGRESS'; d.run.conclusion = null; }, 'checksRequired'],
    [d => { d.pull.commits.nodes[0].commit.statusCheckRollup = null; }, 'checksRequired'],
    [d => { d.pull.commits.nodes[0].commit.statusCheckRollup.contexts.nodes.pop(); }, 'checksRequired'],
    [d => { d.pull.mergeStateStatus = 'BLOCKED'; }, 'hostBlocked'],
    [d => { d.pull.mergeable = 'UNKNOWN'; }, 'hostBlocked'],
    [d => { d.pull.isDraft = true; }, 'hostBlocked'],
    [d => { d.pull.state = 'CLOSED'; }, 'hostBlocked'],
    [d => { d.pull.baseRefOid = next; }, 'baseChanged'],
    [d => { d.pull.headRef = null; }, 'headChanged']
  ]) {
    const data = reviewFixture();
    change(data);
    const saved = await assess(data);
    assert.equal(saved.eligible, false, String(change));
    assert.ok(saved.blockers.includes(reason), String(change));
  }
});

test('DV-GH-01 · refuse a partial, malformed or unrelated GitHub projection', async () => {
  for (const change of [
    d => { d.response.errors = [{ message: 'private' }]; },
    d => { d.response.data.repository.databaseId = 99; },
    d => { d.pull.number = 55; },
    d => { d.pull.headRepository.databaseId = 99; },
    d => { d.pull.baseRefName = 'main'; },
    d => { d.pull.latestOpinionatedReviews.pageInfo.hasNextPage = true; },
    d => { d.pull.commits.nodes[0].commit.statusCheckRollup.contexts.pageInfo.hasNextPage = true; },
    d => { d.review.id = 'sk-' + 'synthetic'.repeat(2); },
    d => { d.status.state = 'SUCCESS '; },
    d => { delete d.run.isRequired; },
    d => { d.pull.commits.nodes[0].commit.oid = next; },
    d => { d.pull.latestOpinionatedReviews.nodes.push(d.review); }
  ]) {
    const data = reviewFixture();
    change(data);
    await assert.rejects(assess(data), { code: 'invalidReview' }, String(change));
  }
});
