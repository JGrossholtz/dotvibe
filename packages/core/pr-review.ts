import type { DatabaseSync } from 'node:sqlite';
import { digest } from './board.js';
import { pullSelection } from './draft-pr.js';
import { Problem } from './errors.js';
import { readPullReview } from './github.js';
import { assessReview } from './github-review.js';
import type { Project } from './tickets.js';

type Observation = ReturnType<typeof assessReview> & { id: string; candidate: string; checked_at: string };
type Refresh = { key: string; revision: string };

export function pullReviews(db: DatabaseSync, home: string, offline: boolean) {
  db.exec(`CREATE TABLE IF NOT EXISTS pr_observations(
    scope TEXT NOT NULL, request TEXT NOT NULL, revision TEXT NOT NULL, evidence TEXT NOT NULL,
    PRIMARY KEY (scope, request))`);

  function inspect(project: Project, ticket: string) {
    const { plan, linked: pull_request, linked_repository, repository_id, binding, tracking_oid }
      = pullSelection(project, home, ticket, 'history');
    const { repository, work_branch, target_branch, base_oid, candidate } = plan;
    if (!pull_request || !Number.isSafeInteger(pull_request) || pull_request < 1
        || !repository_id || !Number.isSafeInteger(repository_id) || repository_id < 1
        || typeof linked_repository !== 'string' || linked_repository.toLowerCase() !== repository.toLowerCase()) {
      throw new Problem('unverifiedTarget');
    }
    const target = { repository, repository_id, pull_request, work_branch, target_branch, base_oid, candidate, tracking_oid };
    const scope = digest(JSON.stringify([project.repo, project.knowledge, ticket, repository_id, pull_request]));
    const history = db.prepare('SELECT evidence FROM pr_observations WHERE scope = ? ORDER BY rowid')
      .all(scope).map(row => JSON.parse(String(row.evidence)) as Observation);
    const revisionFor = (id?: string) => digest(JSON.stringify([scope, binding, tracking_oid, id]));
    return { target, scope, revisionFor, history };
  }

  return async (project: Project, ticket: string, refresh?: Refresh) => {
    const { scope, target, revisionFor, history } = inspect(project, ticket);
    const revision = revisionFor(history.at(-1)?.id);
    const view = (live?: Observation) => {
      const latest = live ?? history.at(-1) ?? null;
      const blockers = new Set(latest?.blockers);
      if (target.tracking_oid !== target.base_oid) blockers.add('trackingChanged');
      if (latest && latest.head !== target.candidate) blockers.add('headChanged');
      if (latest && latest.base !== target.base_oid) blockers.add('baseChanged');
      // Only a new host read reports current eligibility. A cache or retry cannot grant it.
      if (!live) blockers.add('refreshRequired');
      return { ...target, ticket, offline, stale: !live, eligible: blockers.size === 0, blockers: [...blockers],
        latest, history, revision: revisionFor(latest?.id) };
    };
    if (!refresh) return view();
    if (offline) throw new Problem('githubUnavailable');
    const previous = db.prepare('SELECT revision FROM pr_observations WHERE scope = ? AND request = ?')
      .get(scope, refresh.key);
    if (previous) {
      if (previous.revision !== refresh.revision) throw new Problem('requestConflict');
      return view();
    }
    if (target.tracking_oid !== target.base_oid) throw new Problem('unverifiedTarget');
    if (refresh.revision !== revision) throw new Problem('prChanged');
    const response = await readPullReview(target.repository, target.pull_request);
    const assessment = assessReview(target, response);
    const active = inspect(project, ticket);
    if (active.revisionFor(active.history.at(-1)?.id) !== revision) throw new Problem('prChanged');
    const snapshot = { ...assessment, candidate: target.candidate, checked_at: new Date().toISOString() };
    const saved = { ...snapshot, id: digest(JSON.stringify([revision, snapshot])) };
    db.prepare('INSERT INTO pr_observations VALUES(?, ?, ?, ?)').run(scope, refresh.key, revision, JSON.stringify(saved));
    history.push(saved);
    return view(saved);
  };
}

export type PullReview = Awaited<ReturnType<ReturnType<typeof pullReviews>>>;
