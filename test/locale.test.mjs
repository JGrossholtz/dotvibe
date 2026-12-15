import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { cli, command } from './helpers.mjs';
import { workerFixture } from './daemon.mjs';

const locale = () => import('../dist/packages/core/locale.js');

test('DV-242 · resolve regional and language catalogs, then fall back to US English with a diagnostic', async () => {
  const { presentation } = await locale();
  const report = [];
  const catalogs = {
    'fr-CA': { 'board.new': '[Create a substantially longer test task]' },
    fr: { 'board.title': '[Test title]' }
  };
  const display = presentation('fr-ca', catalogs, name => report.push(name));
  assert.equal(display.locale, 'fr-CA');
  assert.match(display.text['board.new'], /longer/);
  assert.equal(display.text['board.title'], '[Test title]');
  assert.equal(display.text['board.priority'], 'Priority');
  assert.ok(report.includes('board.priority'));
  assert.equal(presentation('fr-FR', catalogs).locale, 'fr');
  for (const tag of ['invalid locale', 'de-DE', 'fr-CA', 'en-XA', 'constructor', '']) {
    const source = presentation(tag);
    assert.equal(source.locale, 'en-US');
    assert.equal(source.text['board.new'], 'New task');
    assert.equal(source.format('count.tickets', { count: 0 }), '0 tickets');
    assert.equal(source.format('count.tickets', { count: 1 }), '1 ticket');
    assert.equal(source.format('count.tickets', { count: 1234 }), '1,234 tickets');
    assert.match(source.format('cli.removed', { path: 'No $& {path}' }), /No \$& \{path\}/);
  }
  assert.equal(presentation('fr', { fr: { 'board.new': '' } }).text['board.new'], 'New task');
});

test('MT-I18N-003 · format a Paris event across the DST gap without changing the scheduled instant', async () => {
  const { presentation } = await locale();
  const before = '2027-03-28T00:30:00Z';
  const after = '2027-03-28T01:30:00Z';
  const event = { start: after, time_zone: 'Europe/Paris', version: 'VER-001', rule: 'review_due' };
  const bytes = JSON.stringify(event);
  for (const display of [presentation('de-DE'), presentation('fr-CA', { fr: { 'board.title': 'Titre' } })]) {
    const shown = display.instant(event.start, event.time_zone);
    assert.equal(shown, display.instant(after, 'Europe/Paris'));
    assert.match(shown, /03[: h]+30/);
    assert.match(display.instant(before, event.time_zone), /01[: h]+30/);
    assert.match(display.instant(after, 'UTC'), /01[: h]+30/);
    assert.equal(JSON.stringify(event), bytes);
  }
});

test('AG-242 · unsupported locales preserve workflow exports, statuses, IDs, JSON fields and Git trailers', t => {
  const lab = workerFixture(t);
  const run = (requested, args, expected = 0) => {
    const result = command(lab.repo, process.execPath, [cli, ...args, '--home', lab.home, '--locale', requested], expected);
    return expected ? result.stderr.split('\n')[0] : result.stdout;
  };
  const path = join(lab.knowledge, 'workflow.yaml');
  // Rename the stage ID, references and layout key while preserving the role and Markdown path.
  const raw = readFileSync(path, 'utf8').replace(/\bdesign(?=[:\n])/g, 'design_QA42').replace('role: design_QA42', 'role: design');
  writeFileSync(path, raw);
  const id = lab.invoke(['ticket', 'create', '--type', 'feature', '--title', 'Überprüfung — 印刷', '--branch', 'main',
    '--target-version', 'VER-001']).id;
  lab.git('commit', '--allow-empty', '-m', 'test: preserve identifiers', '-m',
    'Ticket: ' + id + '\nSpec: SPEC-I18N-001\nRequirement: REQ-I18N-003');
  const trailers = () => lab.git('log', '-1', '--format=%(trailers:only)');
  const original = trailers();
  const ticket = lab.invoke(['ticket', 'show', id]);
  const check = run('en-US', ['workflow', 'show', '--json']);
  const list = run('en-US', ['ticket', 'list', '--json']);
  for (const tag of ['en-US', 'fr-CA', 'not_a_locale']) {
    assert.equal(run(tag, ['workflow', 'export']), raw);
    assert.deepEqual(JSON.parse(run(tag, ['workflow', 'export', '--json'])), parse(raw));
    assert.match(run(tag, ['workflow', 'export', '--workflow', 'prototype']), /id: prototype/);
    assert.equal(run(tag, ['workflow', 'show', '--json']), check);
    assert.equal(run(tag, ['ticket', 'list', '--json']), list);
    assert.deepEqual(JSON.parse(run(tag, ['ticket', 'show', id, '--json'])), ticket);
    assert.equal(run(tag, ['ticket', 'show', 'DV-999', '--json'], 1), run('en-US', ['ticket', 'show', 'DV-999', '--json'], 1));
    assert.match(run(tag, ['ticket', 'list']), /^1 ticket\n/);
    assert.equal(trailers(), original);
    assert.equal(readFileSync(path, 'utf8'), raw);
  }
  lab.invoke(['ticket', 'create', '--type', 'feature', '--title', 'Send the report', '--branch', 'main']);
  assert.match(run('ja-JP', ['ticket', 'list']), /^2 tickets\n/);
  assert.equal(ticket.status, 'planned');
  assert.ok(check.includes('design_QA42'));
  assert.ok(list.includes('VER-001'));
});
