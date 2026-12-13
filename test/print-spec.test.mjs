import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parse } from 'yaml';
import { cli, command } from './helpers.mjs';
import { post, printLab } from './print-lab.mjs';

test('DV-280 · never adopt an existing directory or activate the print route from a repository setting', async t => {
  const home = mkdtempSync(join(tmpdir(), 'occupied '));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  writeFileSync(join(home, 'important'), 'untouched');
  const result = command(home, process.execPath, [cli, 'lab', '--home', home, '--json'], 1);
  assert.match(result.stderr, /labLocation/);
  assert.equal(readFileSync(join(home, 'important'), 'utf8'), 'untouched');
  assert.equal(existsSync(join(home, 'project')), false);

  const lab = await printLab(t);
  const board = await lab.board();
  assert.deepEqual(board.stages, ['backlog', 'spec', 'design', 'test_definition', 'dev', 'review', 'global_test', 'merge', 'deploy', 'done']);
  assert.equal(board.tickets[0].workflow_revision, 'standard-sdd@5');
  assert.equal(board.print_lab, true);
  assert.equal(lab.git(lab.repo, 'remote'), '');
  const ordinary = await lab.connect(lab.ordinary());
  const rev = (await lab.view()).revision;
  assert.equal((await ordinary(lab.route, post({ action: 'start' }, rev))).status, 403);
  for (const route of ['open', 'transition-requests', 'specification/approve', 'turns']) {
    assert.equal((await lab.request('tickets/' + lab.id + '/' + route, post({}, rev))).status, 403);
  }
  assert.equal((await lab.view()).stage, 'backlog');
});

test('DV-280 · chat corrects the actual diff, notes stay internal and only two current approvals can hand off', async t => {
  const lab = await printLab(t);
  const { send, view, git, repo, route, request, id } = lab;
  const base = git(repo, 'rev-parse', 'main');
  const before = await view();
  const opened = await send('start', {}, before.revision, 'open-once');
  assert.equal(opened.stage, 'spec');
  assert.equal(opened.run.turns.total, 0);
  assert.equal(git(opened.workspace, 'branch', '--show-current'), 'dotvibe/' + id);
  await send('start', {}, before.revision, 'open-once');
  assert.equal(git(repo, 'worktree', 'list', '--porcelain').match(/^worktree /gm).length, 2);
  assert.equal((await request(route, post({ action: 'discuss', turns: 0 }, opened.revision))).status, 400);
  const waiting = await send('discuss', { turns: 10 });
  assert.equal(waiting.run.turns.remaining, 9);
  const a5 = await send('message', { text: 'A5' });
  assert.deepEqual(a5.run.settings, { size: 'A5', margin: 20 });
  const corrected = await send('message', { text: 'OK withh 10mm' });
  assert.equal(corrected.run.settings.margin, 10);
  assert.match(corrected.changes[0].before, /20 mm/);
  assert.match(corrected.changes[0].after, /10 mm/);
  assert.match(corrected.changes[0].after, /REQ-PAPER-001/);
  assert.match(corrected.changes[0].after, /REQ-MARGIN-001/);
  assert.equal((await request(route, post({ action: 'approveSpec' }, a5.revision))).status, 409);
  const note = await send('note', { text: 'Maybe 22 mm later.' });
  assert.equal(note.run.turns.remaining, 7);
  assert.deepEqual(note.changes, corrected.changes);
  const question = await send('message', { text: 'A4 or A5?' });
  assert.ok(question.run.question);
  assert.equal((await request(route, post({ action: 'approveSpec' }, question.revision))).status, 409);
  const final = await send('message', { text: 'A5 avec une marge de 10 mm.' });
  assert.equal(final.run.question, null);
  const designed = await send('approveSpec', {}, final.revision, 'approve-once');
  assert.equal(designed.stage, 'design');
  const spec = git(designed.workspace, 'rev-parse', 'HEAD');
  assert.equal(designed.run.spec, spec);
  assert.equal(git(repo, 'rev-parse', spec + '^'), base);
  assert.equal(git(repo, 'diff', '--name-only', base, spec), '.vibe/docs/specs/print.md');
  assert.match(git(repo, 'show', '-s', '--format=%B', spec), new RegExp('Ticket: ' + id));
  assert.equal((await send('approveSpec', {}, final.revision, 'approve-once')).run.spec, spec);
  assert.equal((await request(route, post({ action: 'approveDesign' }, designed.revision, 'approve-once'))).status, 409);
  const edited = await send('editDesign', { field: 'contract', value: 'Validate the printable area before drawing the page.' });
  assert.match(edited.changes.map(c => c.after).join(' '), /Validate the printable area/);
  assert.equal((await request(route, post({ action: 'approveDesign' }, designed.revision))).status, 409);
  await lab.restart();
  assert.equal((await view()).revision, edited.revision);
  const stray = join(edited.workspace, 'unrelated.txt');
  writeFileSync(stray, 'private');
  assert.equal((await request(route, post({ action: 'approveDesign' }, edited.revision))).status, 409);
  assert.equal(git(edited.workspace, 'rev-parse', 'HEAD'), spec);
  assert.equal(readFileSync(stray, 'utf8'), 'private');
  rmSync(stray);
  const response = await request(route, post({ action: 'approveDesign' }, edited.revision));
  assert.equal(response.status, 200);
  const handoff = await response.json();
  assert.equal(handoff.stage, 'test_definition');
  assert.equal(git(repo, 'rev-parse', handoff.head + '^'), spec);
  assert.match(git(repo, 'show', '-s', '--format=%B', handoff.head), new RegExp('Spec-Commit: ' + spec));
  assert.match(git(repo, 'diff', '--name-only', spec, handoff.head), /^\.vibe\/docs\/arch\//);
  assert.equal(git(repo, 'rev-parse', 'main'), base);
  const receipt = parse(readFileSync(join(repo, '.vibe/tickets', id, 'run.yaml'), 'utf8'));
  assert.equal(receipt.spec, spec);
  assert.equal(receipt.design, handoff.head);
  const messages = (await lab.get('tickets/' + id + '/messages')).messages;
  assert.equal(messages.filter(m => m.text === 'A5').length, 1);
  assert.ok(messages.some(m => m.text === 'OK withh 10mm'));
  assert.ok(messages.some(m => m.author === 'agent:designer'));
});

test('DV-280 · the local parser rejects ambiguity, unsupported measurements and expired turns', async t => {
  const lab = await printLab(t);
  await lab.send('start');
  await lab.send('discuss', { turns: 2 });
  const draft = await lab.send('message', { text: 'A4, passe de 20 mm à 12 mm' });
  assert.deepEqual(draft.run.settings, { size: 'A4', margin: 12 });
  assert.equal(draft.run.turns.remaining, 0);
  assert.equal((await lab.request(lab.route, post({ action: 'message', text: 'A5' }, draft.revision))).status, 409);
  await lab.send('discuss', { turns: 10 });
  for (const text of ['A3', '-4 mm', '2.5 mm', '10 cm', '20 mm or 15 mm', '125 mm', 'A4 and A5', 'A5, do not set 2 mm']) {
    const state = await lab.send('message', { text });
    assert.ok(state.run.question, text);
  }
  const corrected = await lab.send('message', { text: 'A4 — 15mm' });
  assert.equal(corrected.run.question, null);
  assert.deepEqual(corrected.run.settings, { size: 'A4', margin: 15 });
});

test('DV-280 · recover a crash after the ref moves but before the approval receipt is acknowledged', async t => {
  const { DatabaseSync } = await import('node:sqlite');
  const lab = await printLab(t);
  const started = await lab.send('start');
  await lab.send('discuss', { turns: 8 });
  const a4 = await lab.send('message', { text: 'A4 10 mm' });
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  const approval = post({ action: 'approveSpec' }, a4.revision, 'lost-approval');
  db.exec("CREATE TRIGGER crash BEFORE UPDATE OF state ON print_runs BEGIN SELECT RAISE(ABORT, 'crash'); END");
  assert.equal((await lab.request(lab.route, approval)).status, 409);
  const commit = lab.git(started.workspace, 'rev-parse', 'HEAD');
  assert.notEqual(commit, started.run.base);
  db.exec('DROP TRIGGER crash');
  db.close();
  await lab.restart();
  assert.equal((await lab.view()).run.spec, commit);
  assert.equal((await lab.request(lab.route, approval)).status, 200);
  assert.equal(lab.git(started.workspace, 'rev-list', '--count', 'main..HEAD'), '1');
  const messages = (await lab.view()).messages;
  assert.equal(messages.filter(m => m.text.includes(commit)).length, 1);
  assert.equal(messages.at(-1).stage, 'design');
});

test('DV-280 · a changed definition, copied ticket or edited run cannot grant authority', async t => {
  const lab = await printLab(t);
  const open = await lab.send('start');
  const ticket = join(lab.repo, '.vibe/tickets', lab.id);
  for (const path of [join(lab.repo, '.vibe/workflow.yaml'), join(ticket, 'ticket.md'), join(ticket, 'run.yaml')]) {
    const source = readFileSync(path, 'utf8');
    writeFileSync(path, source + '\n');
    assert.equal((await lab.request(lab.route, post({ action: 'discuss', turns: 10 }, open.revision))).status, 409);
    writeFileSync(path, source);
  }
  assert.equal((await lab.view()).revision, open.revision);
  assert.equal(lab.git(open.workspace, 'rev-parse', 'HEAD'), open.run.base);
});

test('DV-280 · expose the exact proposed and committed changes, never an arbitrary repository object', async t => {
  const lab = await printLab(t);
  const backlog = await lab.view();
  assert.deepEqual(backlog.baseline, { size: 'Letter', margin: 20 });
  await lab.send('start');
  await lab.send('discuss', { turns: 10 });
  const result = await lab.send('message', { text: 'A4, 10 mm' });
  assert.match(result.changes[0].patch, /-Leave at least 20 mm/);
  const { run } = await lab.send('approveSpec');
  assert.match((await lab.get(lab.route + '/commits/' + run.spec)).patch, /\+Leave at least 10 mm/);
  assert.notEqual((await lab.request(lab.route + '/commits/' + run.base)).status, 200);
});

test('DV-280 · a Git-tracked home directory must never expose the nested private worker', async t => {
  const lab = await printLab(t, { nested: true });
  await lab.send('start');
  assert.equal(lab.git(join(lab.root, '..'), 'status', '--porcelain', '--untracked-files=all'), '');
  assert.equal(lab.git(lab.repo, 'rev-parse', '--show-toplevel'), lab.repo);
});

test('DV-280 · a lab control cannot stop an unrelated worker with a similar directory layout', async t => {
  const { workerFixture } = await import('./daemon.mjs');
  const normal = workerFixture(t);
  const daemon = await normal.start(['--offline']);
  const result = command(normal.root, process.execPath, [cli, 'lab', 'stop', '--home', normal.root, '--json'], 1);
  assert.match(result.stderr, /notRunning/);
  assert.equal((await daemon.request('/v1/status')).status, 200);
});

test('DV-280 · honor common French and English replacements without guessing a discarded value', async () => {
  const { clarify } = await import('../dist/packages/core/print/documents.js');
  const current = { size: 'A4', margin: 20 };
  for (const prompt of ['A4 with a 10 mm margin, please', 'passer de 20 à 10 mm', '10 mm au lieu de 20 mm',
    '10mm instead of 20mm', 'marge de 10 millimètres']) {
    const result = clarify(prompt, current, current);
    assert.equal(result.question, null, prompt);
    assert.equal(result.settings.margin, 10, prompt);
  }
  for (const prompt of ['15 mm rather than 10 mm', 'A4 ou 10 mm', 'A5, no 5 mm margin', '0.5 mm']) {
    assert.ok(clarify(prompt, current, current).question, prompt);
  }
});
