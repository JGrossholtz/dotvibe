import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { command } from './helpers.mjs';

test('MT-I18N-001 · check the shipped catalog and fail on missing labels, parameters and plurals', t => {
  const temp = mkdtempSync(join(tmpdir(), 'dotvibe-catalog-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const cli = ['tools/check_catalog.mjs'];
  const source = JSON.parse(readFileSync('locales/en-US.json', 'utf8'));
  const check = (args, code) => command(process.cwd(), process.execPath, [...cli, ...args], code);
  assert.match(check([], 0).stdout, /en-US/);
  const path = join(temp, 'incomplete.json');
  delete source['board.new'];
  delete source['migration.native'];
  delete source['stage.spec'];
  delete source['error.missingTicket'];
  source['count.tickets'].other = 'Tickets';
  source['cli.ticket'] = 'Example with only {id}';
  source['cli.pendingExports'].one = '';
  writeFileSync(path, JSON.stringify(source));
  const result = check([path], 1);
  for (const key of ['migration.native', 'board.new', 'stage.spec', 'error.missingTicket', 'count.tickets', 'cli.ticket', 'cli.pendingExports']) {
    assert.ok(result.stderr.includes(key), key);
  }
  assert.ok(!result.stderr.includes('Example with only'));
});

test('AG-242 · reject each missing dynamic label and account for every shipped key', t => {
  const temp = mkdtempSync(join(tmpdir(), 'dotvibe-dynamic-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const path = join(temp, 'omitted.json');
  const source = JSON.parse(readFileSync('locales/en-US.json', 'utf8'));
  const check = () => command(process.cwd(), process.execPath, ['tools/check_catalog.mjs', path], 1);
  writeFileSync(path, '{}');
  const listed = new Set(check().stderr.trim().split(/[,\s]+/));
  assert.deepEqual(Object.keys(source).filter(key => !listed.has(key)), []);
  for (const key of ['handoff.clean', 'handoff.dirty', 'mode.autonomous', 'mode.event',
    'audit.synthesis', 'audit.private', 'projectAccess.reviewPending',
    'error.providerFailed', 'error.invalidCatalog']) {
    const copy = { ...source };
    delete copy[key];
    writeFileSync(path, JSON.stringify(copy));
    assert.ok(check().stderr.trim().endsWith(' ' + key), key);
  }
});

test('DV-231 · reject duplicate keys before an existing diagnosis can mask a new one', t => {
  const temp = mkdtempSync(join(tmpdir(), 'dotvibe-duplicate-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const path = join(temp, 'duplicate.json');
  const source = readFileSync('locales/en-US.json', 'utf8');
  writeFileSync(path, source.replace('{', '{"error.reviewScope":"Conflicting label",'));
  const check = command(process.cwd(), process.execPath, ['tools/check_catalog.mjs', path], 1);
  assert.match(check.stderr, /Duplicate.*error.reviewScope/);
  assert.ok(!check.stderr.includes('Conflicting label'));
});

test('DV-284 · the build requires every dynamic print control and stage label', t => {
  const temp = mkdtempSync(join(tmpdir(), 'print-catalog-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const path = join(temp, 'missing-print-key.json');
  const source = JSON.parse(readFileSync('locales/en-US.json', 'utf8'));
  for (const key of ['stage.test_definition', 'stage.global_test', 'stage.deploy', 'lab.contract', 'lab.levelSystem',
    'lab.guided', 'lab.guidedHint', 'lab.coverageHint', 'lab.auto']) {
    assert.ok(source[key], key);
    const copy = { ...source };
    delete copy[key];
    writeFileSync(path, JSON.stringify(copy));
    const result = command(process.cwd(), process.execPath, ['tools/check_catalog.mjs', path], 1);
    assert.ok(result.stderr.trim().endsWith(' ' + key), key);
  }
});
