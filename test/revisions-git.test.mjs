import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { command, fixture } from './helpers.mjs';

const api = () => import('../dist/packages/core/revisions.js');
const body = [
  'feat(print): export a readable report', '', 'Ticket: DV-900', 'This intermediate paragraph describes REQ-EVT-002.',
  '', 'Spec: SPEC-EVT-001', 'Ticket: DV-042', 'Spec: SPEC-REL-001', 'ticket:  DV-043  ',
  'Ticket: DV-042', 'Requirement: REQ-REL-002', 'Spec: SPEC-EVT-001', 'Co-authored-by: Tester <nobody@example.org>'
].join('\n');

test('UT-TRC-001 · keep distinct values in each trailer family without linking prose or other keys', async () => {
  const { trailers } = await api();
  assert.deepEqual(trailers(body), {
    tickets: ['DV-042', 'DV-043'], specs: ['SPEC-EVT-001', 'SPEC-REL-001'], requirements: ['REQ-REL-002']
  });
  const result = trailers('Body\n\nTicket: DV-009 DV-010\nSpec: SPEC-EVT-001\nRequirement: DV-TKT-05\nTicket: ../bad');
  assert.deepEqual(result, { tickets: [], specs: ['SPEC-EVT-001'], requirements: ['DV-TKT-05'] });
  assert.deepEqual(trailers('Ticket: DV-007\n\nProse only'), { tickets: [], specs: [], requirements: [] });
});

test('IF-02 · inspect a full local revision, literal filenames and first-parent patch without running configured helpers', async t => {
  const { revision, history } = await api();
  const { root, repo, git } = fixture(t);
  const marker = join(root, 'called');
  const parent = git('rev-parse', 'HEAD');
  const file = 'print output ü.txt';
  writeFileSync(join(repo, file), 'Letter\n');
  git('add', '--', file);
  git('commit', '-qm', body);
  const oid = git('rev-parse', 'HEAD');
  git('config', 'trailer.Ticket.cmd', 'touch "' + marker + '"');
  git('config', 'diff.external', 'touch "' + marker + '"');
  const before = [git('show-ref'), git('status', '--porcelain'), git('worktree', 'list', '--porcelain')];
  const commits = history(repo, oid);
  const commit = commits[0];
  assert.equal(commit.oid, oid);
  assert.deepEqual(commit.parents, [parent]);
  assert.equal(commit.summary, 'feat(print): export a readable report');
  assert.equal(commit.author, git('show', '-s', '--format=%an', oid));
  assert.equal(commit.date, new Date(git('show', '-s', '--format=%aI', oid)).toISOString());
  assert.deepEqual(commit.tickets, ['DV-042', 'DV-043']);
  assert.deepEqual(commit.requirements, ['REQ-REL-002']);
  const details = revision(repo, commit);
  assert.deepEqual(details.files, [file]);
  assert.match(details.patch, /\+Letter/);
  assert.throws(() => history(repo, oid.slice(0, 10)), { code: 'invalidRevision' });
  assert.throws(() => history(repo, 'HEAD'), { code: 'invalidRevision' });
  assert.throws(() => history(repo, git('rev-parse', 'HEAD^{tree}')), { code: 'invalidRevision' });
  assert.equal(existsSync(marker), false);
  assert.deepEqual([git('show-ref'), git('status', '--porcelain'), git('worktree', 'list', '--porcelain')], before);
});

test('DV-237 · a SHA-256 root commit keeps the full ID and returns its initial contents', async t => {
  const { revision, history } = await api();
  const root = mkdtempSync(join(tmpdir(), 'dotvibe-sha256-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const git = (...args) => command(root, 'git', args).stdout.trimEnd();
  git('init', '-q', '--object-format=sha256', '-b', 'main');
  writeFileSync(join(root, 'paper.txt'), 'A3\n');
  git('add', 'paper.txt');
  git('-c', 'user.name=Tester', '-c', 'user.email=none@example.org', 'commit', '-qm', body);
  const [entry] = history(root, git('rev-parse', 'HEAD'));
  assert.equal(entry.oid.length, 64);
  assert.deepEqual(entry.parents, []);
  assert.deepEqual(revision(root, entry).files, ['paper.txt']);
  assert.match(revision(root, entry).patch, /\+A3/);
  assert.throws(() => history(root, entry.oid.slice(0, 40)), { code: 'invalidRevision' });
});
