import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { mkdirSync, readFileSync, writeFileSync, symlinkSync, existsSync } from 'node:fs';
import { parse, stringify } from 'yaml';
import { command, fixture } from './helpers.mjs';
import { clientForProject } from './daemon.mjs';
import { connectViewer, message } from './conversation.mjs';
import { waiting, linux } from './discussion.mjs';
import { sampleRunner } from './workflow-runner.mjs';
import { browserLab, browserOptions } from './browser.mjs';

function project(t) {
  const { root, repo, git } = fixture(t);
  const home = join(root, 'worker');
  const put = (path, data) => {
    mkdirSync(join(repo, path, '..'), { recursive: true });
    writeFileSync(join(repo, path), data);
  };
  put('docs/specs/tax.md', 'Tax is rounded up. REQ-TAX-001');
  put('docs/architecture/api.md', 'REST tax API');
  put('test/tax.test.js', '// REQ-TAX-001\nthrow Error("never run")');
  put('tax.js', 'export const tax = price => Math.round(price / 5)');
  put('notes.md', 'Check tax.');
  put('.env', 'DO_NOT_TRANSMIT=never');
  const save = () => {
    git('add', '-f', 'docs', 'test', 'tax.js', 'notes.md', '.env');
    git('-c', 'user.name=Tester', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Fixture');
  };
  save();
  return { repo, root, home, git, put, save, ...clientForProject(t, repo, home) };
}

test('DV-318 · setup reports categories and Git modules without reading outside links or initializing a checkout', t => {
  const lab = project(t);
  const { git, repo, root, invoke } = lab;
  const lib = join(root, 'lib');
  command(root, 'git', ['clone', '-q', repo, lib]);
  git('-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', lib, 'vendor/api');
  git('-c', 'user.name=Tester', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Module');
  if (process.platform !== 'win32') symlinkSync(join(root, 'lib', 'tax.js'), join(repo, 'test', 'outside.test.js'));
  const check = () => invoke(['init']).inventory;
  const first = check();
  assert.ok(first);
  assert.equal(first.modules[0].state, 'available');
  assert.equal(first.files.find(f => f.path === 'docs/specs/tax.md').kind, 'specs');
  assert.equal(first.files.find(f => f.path === 'docs/architecture/api.md').kind, 'architecture');
  assert.equal(first.files.find(f => f.path === 'test/tax.test.js').kind, 'tests');
  assert.ok(!first.files.some(f => f.path.startsWith('vendor/') || f.path.includes('outside')));
  lab.put('vendor/api/tax.js', 'modified');
  assert.equal(check().modules[0].state, 'modified');
  git('submodule', 'deinit', '-f', '--', 'vendor/api');
  const status = git('status', '--porcelain');
  assert.equal(check().modules[0].state, 'missing');
  assert.equal(git('status', '--porcelain'), status);
  assert.equal(existsSync(join(repo, '.vibe')), false);
});
