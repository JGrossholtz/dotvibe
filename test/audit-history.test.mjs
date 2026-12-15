import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { auditHistory } from '../dist/packages/core/audit-history.js';
import { command, fixture } from './helpers.mjs';

test('DV-321 · count an empty header as a change with no current lines and report shallow clones', t => {
  const { root, repo, git } = fixture(t);
  writeFileSync(join(repo, 'empty.h'), '');
  git('add', 'empty.h');
  git('-c', 'user.name=Tester', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Empty header');
  const revision = git('rev-parse', 'HEAD');
  const h = auditHistory(repo, '', revision);
  const file = { module: '', path: 'empty.h', oid: git('rev-parse', 'HEAD:empty.h') };
  const entry = h.inspect(file, '');
  assert.equal(entry.partial, false);
  assert.equal(h.status().partial, false);
  assert.equal(h.status().touched, 1);
  assert.equal(h.status().attributed, 0);
  assert.throws(() => h.inspect({ ...file, excluded: 'omitted' }, ''));
  const clone = join(root, 'shallow');
  command(root, 'git', ['clone', '-q', '--depth=1', pathToFileURL(repo).href, clone]);
  const shallow = auditHistory(clone, '', revision);
  assert.equal(shallow.status().partial, true);
  assert.equal(shallow.status().total, 1);
});
