import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { selectionLab, both, file } from './selection.mjs';
import { linkSpec } from './pins.mjs';

test('a saved hunk survives restart and later trial edits without touching Git or exposing local files', async t => {
  const lab = await selectionLab(t);
  linkSpec(lab);
  writeFileSync(join(lab.trial.path, 'personal.txt'), 'uncommitted draft');
  const before = lab.git('worktree', 'list', '--porcelain');
  const source = lab.view();
  assert.equal(source.stage, 'trial');
  assert.equal(source.base, lab.trial.base);
  assert.equal(source.head, lab.head);
  assert.equal(source.dirty, true);
  assert.deepEqual(source.commits.map(c => c.oid), [lab.first, lab.head]);
  assert.deepEqual(source.hunks.map(h => h.file), [file, file]);
  assert.match(source.hunks[1].patch, /\+color=blue/);
  assert.doesNotMatch(JSON.stringify(source), /personal\.txt|uncommitted draft/);
  const hunk = source.hunks[0].id;
  const saved = lab.cli('select', ['--revision', source.revision, '--hunk', hunk]);
  assert.equal(saved.stage, 'prepare');
  const { selection } = lab.view();
  assert.equal(selection.id, saved.id);
  assert.equal(selection.actor, 'agent:cli');
  assert.equal(selection.head, lab.head);
  assert.deepEqual(selection.hunks, [hunk]);
  assert.deepEqual(selection.spec_revisions, { 'SPEC-PRINT-001': 2 });
  assert.deepEqual(selection.requirements, ['REQ-PAPER-001', 'DV-PRINT-01']);
  assert.match(selection.patch, /\+paper=A4/);
  assert.doesNotMatch(selection.patch, /blue/);
  assert.equal(lab.git('worktree', 'list', '--porcelain'), before);
  const portable = readFileSync(lab.ticket, 'utf8');
  assert.ok(portable.includes(hunk) && portable.includes(selection.head));
  assert.ok(!portable.includes(lab.root) && !portable.includes('paper=A4'));
  assert.equal(lab.cli('abandon', ['--reason', 'Wrong stage'], 1).code, 'notPrototype');
  lab.commit(both + 'later\n', 'Later trial');
  await lab.restart();
  assert.deepEqual(lab.view().selection, selection);
  assert.deepEqual(lab.cli('open'), lab.trial);
  assert.equal(readFileSync(join(lab.trial.path, 'personal.txt'), 'utf8'), 'uncommitted draft');
});

test('the viewer records commits in source order, replays a request and explicitly returns to the trial', async t => {
  const lab = await selectionLab(t);
  const source = await lab.request();
  const body = { action: 'select', commits: [lab.head, lab.first] };
  const saved = await lab.request(body, source.revision, 'choice');
  assert.deepEqual(await lab.request(body, source.revision, 'choice'), saved);
  assert.equal((await lab.request({ ...body, commits: [lab.head] }, source.revision, 'choice', 409)).code, 'requestConflict');
  const pinned = await lab.request();
  assert.deepEqual(pinned.selection.commits, [lab.first, lab.head]);
  assert.equal(pinned.selection.actor, 'local:owner');
  assert.match(pinned.selection.patch, /\+color=blue/);
  assert.match(pinned.selection.patch, /\+paper=A4/);
  assert.equal((await lab.request({ action: 'revise' }, pinned.revision)).stage, 'trial');
  const again = lab.view();
  assert.equal(again.selection, null);
  const next = lab.cli('select', ['--revision', again.revision, '--commit', lab.head]);
  assert.notEqual(next.id, saved.id);
  const selected = lab.view();
  assert.doesNotMatch(selected.selection.patch, /\+paper=A4/);
  assert.deepEqual(lab.cli('show').prototype_selections.map(e => e.id), [saved.id, next.id]);
  assert.equal(lab.cli('return-trial', ['--revision', selected.revision]).stage, 'trial');
});

test('reject stale heads, forged choices and selection of ambiguous inputs without changing the ticket', async t => {
  const lab = await selectionLab(t);
  const { revision, hunks } = lab.view();
  const original = readFileSync(lab.ticket);
  for (const choice of [
    {}, { hunks: [] }, { hunks: [hunks[0].id, hunks[0].id] }, { commits: [lab.first], hunks: [hunks[0].id] },
    { commits: [lab.trial.base] }, { hunks: ['0'.repeat(64)] }, { commits: [lab.first], actor: 'local:owner' }
  ]) assert.equal((await lab.request({ action: 'select', ...choice }, revision, undefined, 400)).code, 'invalidRequest');
  lab.commit(both + 'change\n', 'More work');
  assert.equal(lab.cli('select', ['--revision', revision, '--commit', lab.first], 1).code, 'selectionChanged');
  lab.commit(both + 'authorization: Bearer synthetic-only\n', 'Private experiment');
  assert.equal(lab.view(1).code, 'selectionUnavailable');
  assert.deepEqual(readFileSync(lab.ticket), original);
});
