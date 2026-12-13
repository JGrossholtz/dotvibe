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
  delete source['stage.spec'];
  delete source['error.missingTicket'];
  source['count.tickets'].other = 'Tickets';
  source['cli.ticket'] = 'Example with only {id}';
  source['cli.pendingExports'].one = '';
  writeFileSync(path, JSON.stringify(source));
  const result = check([path], 1);
  for (const key of ['board.new', 'stage.spec', 'error.missingTicket', 'count.tickets', 'cli.ticket', 'cli.pendingExports']) {
    assert.ok(result.stderr.includes(key), key);
  }
  assert.ok(!result.stderr.includes('Example with only'));
});
