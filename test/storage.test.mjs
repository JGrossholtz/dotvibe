import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { cli, command, fixture } from './helpers.mjs';

const create = ['ticket', 'create', '--type', 'prototype', '--branch', 'trial', '--title', 'Inspect offline'];

function project(t) {
  const { root, knowledge, repo, git } = fixture(t);
  const home = join(root, 'worker');
  const docs = join(root, 'knowledge');
  const local = join(root, 'notes');
  const run = (args, expected = 0, cwd = repo) => {
    const p = command(cwd, process.execPath, [cli, ...args, '--json', '--home', home], expected);
    return JSON.parse(p.stdout || p.stderr);
  };
  return { root, knowledge, repo, git, home, docs, local, run };
}

test('AG-207 · read equivalent ticket IDs from each mode and preserve external source checkouts', t => {
  let shared;
  for (const storage of ['embedded', 'external-git', 'external-local']) {
    const { knowledge, repo, git, home, docs, local, run } = project(t);
    const external = storage !== 'embedded';
    const target = external ? storage === 'external-git' ? knowledge : local : join(repo, '.vibe');
    if (storage === 'external-git') {
      mkdirSync(docs);
      git('-C', docs, 'init', '-q', '-b', 'manuals');
    }
    writeFileSync(join(repo, 'button.txt'), 'local code');
    const before = [git('status', '--porcelain'), git('show-ref'), git('config', '--local', '--list')];
    const args = ['init', '--storage', storage, '--branch', 'trial', '--project-id', 'portable-example'];
    if (external) args.push('--knowledge', target);
    const preview = run(args);
    assert.equal(preview.storage, storage);
    assert.equal(preview.knowledge, target);
    assert.equal(existsSync(target), false);
    assert.equal(existsSync(home), false);
    const result = run([...args, '--apply']);
    assert.equal(result.action, 'applied');
    const bytes = readFileSync(join(target, 'project.yaml'), 'utf8');
    assert.ok(!bytes.includes(home) && !bytes.includes(repo) && !bytes.includes(target));
    const data = parse(bytes);
    assert.equal(data.storage, storage);
    assert.equal(data.id, 'portable-example');
    assert.equal(data.source.id, 'button-lab');
    if (storage === 'external-git') assert.deepEqual(data.knowledge.branch_mapping, { trial: 'manuals' });
    if (storage === 'external-local') assert.equal(data.knowledge.remote, undefined);
    const mapping = join(home, 'projects.yaml');
    const registered = readFileSync(mapping, 'utf8');
    assert.equal(parse(registered).projects[0].knowledge, target);
    const created = run(create);
    const file = join(target, 'tickets', created.id, 'ticket.md');
    const record = readFileSync(file, 'utf8');
    assert.deepEqual(parse(record.split('---\n')[1]), created);
    if (!shared) shared = { created, record };
    else {
      const dir = join(target, 'tickets', shared.created.id);
      mkdirSync(dir);
      writeFileSync(join(dir, 'ticket.md'), shared.record);
    }
    assert.deepEqual(run(['ticket', 'show', shared.created.id]), shared.created);
    assert.equal(run(['doctor']).knowledge, target);
    assert.equal(run(['init', '--apply']).storage, storage);
    assert.equal(readFileSync(mapping, 'utf8'), registered);
    if (external) {
      assert.equal(existsSync(join(repo, '.vibe')), false);
      assert.deepEqual([git('status', '--porcelain'), git('show-ref'), git('config', '--local', '--list')], before);
    }
  }
});

test('DV-207 · reject overlaps, redirected roots, unbound external paths and shared Git folders before writing', t => {
  const { repo, root, local, git, home, run } = project(t);
  const external = ['init', '--apply', '--storage', 'external-local'];
  assert.equal(run(external, 1).code, 'knowledgeRequired');
  for (const path of [repo, join(repo, 'docs'), root, home]) {
    assert.equal(run([...external, '--knowledge', path], 1).code, 'storageOverlap');
  }
  symlinkSync(repo, local, 'junction');
  assert.equal(run([...external, '--knowledge', join(local, 'data')], 1).code, 'storageOverlap');
  const linked = join(root, 'linked');
  git('worktree', 'add', '-q', linked, 'trial');
  assert.equal(run(['init', '--apply', '--storage', 'external-git', '--knowledge', join(linked, '.vibe')], 1).code, 'knowledgeRepo');
  assert.equal(existsSync(home), false);
  assert.equal(existsSync(join(linked, '.vibe')), false);
  assert.equal(git('status', '--porcelain'), '');
});

test('DV-207 · a missing or substituted store cannot silently redirect future writes to source', t => {
  const { repo, root, run, local } = project(t);
  run(['init', '--apply', '--storage', 'external-local', '--knowledge', local]);
  const t1 = run(create);
  const alternative = join(root, 'other');
  assert.equal(run([...create, '--knowledge', alternative], 1).code, 'projectMismatch');
  assert.equal(run(['init', '--apply', '--storage', 'embedded'], 1).code, 'projectMismatch');
  assert.equal(existsSync(alternative), false);
  renameSync(local, alternative);
  assert.equal(run(create, 1).code, 'projectMismatch');
  assert.equal(existsSync(local), false);
  mkdirSync(local);
  const manifest = readFileSync(join(alternative, 'project.yaml'), 'utf8');
  writeFileSync(join(local, 'project.yaml'), manifest.replace(/^id: .+$/m, 'id: wrong'));
  assert.equal(run(['ticket', 'show', t1.id], 1).code, 'projectMismatch');
  assert.equal(existsSync(join(repo, '.vibe')), false);
});

test('DV-207 · resolve the authoritative embedded records from a linked worktree', t => {
  const { repo, root, run, git } = project(t);
  run(['init', '--apply']);
  const ticket = run(create);
  const linked = join(root, 'linked');
  git('worktree', 'add', '-q', linked, 'trial');
  assert.deepEqual(run(['ticket', 'show', ticket.id], 0, linked), ticket);
  assert.equal(existsSync(join(linked, '.vibe')), false);
  assert.equal(existsSync(join(repo, '.vibe', 'tickets', ticket.id)), true);
});

test('DV-207 · stop writing when the external Git checkout leaves its mapped branch', t => {
  const { docs, git, knowledge, run } = project(t);
  mkdirSync(docs);
  git('-C', docs, 'init', '-q', '-b', 'manuals');
  git('-C', docs, 'config', 'user.name', 'test');
  git('-C', docs, 'config', 'user.email', 'test@example.invalid');
  const args = ['init', '--apply', '--storage', 'external-git', '--knowledge', knowledge, '--knowledge-branch'];
  assert.equal(run([...args, 'other'], 1).code, 'knowledgeBranch');
  assert.equal(existsSync(knowledge), false);
  run([...args, 'manuals']);
  git('-C', docs, 'add', '.vibe');
  git('-C', docs, 'commit', '-qm', 'Documentation');
  git('-C', docs, 'switch', '-qc', 'other');
  assert.equal(run(create, 1).code, 'knowledgeBranch');
  assert.equal(git('-C', docs, 'status', '--porcelain'), '');
  git('-C', docs, 'switch', '-q', 'manuals');
  assert.ok(run(create).id);
});

test('DV-207 · reject a second source binding to the same external knowledge before modifying it', t => {
  const { root, local, run, git } = project(t);
  const init = ['init', '--apply', '--storage', 'external-local', '--knowledge', local];
  run(init);
  const another = join(root, 'another');
  git('clone', '-q', '--local', '.', another);
  renameSync(join(local, 'AGENTS.md'), join(local, 'custom.md'));
  assert.equal(run(init, 1, another).code, 'projectMismatch');
  assert.equal(existsSync(join(local, 'AGENTS.md')), false);
});

test('DV-207 · preview discloses the private registration and both Git branches without creating either root', t => {
  const { docs, git, knowledge, home, run } = project(t);
  mkdirSync(docs);
  git('-C', docs, 'init', '-q', '-b', 'manuals');
  const args = ['init', '--storage', 'external-git', '--knowledge', knowledge];
  const preview = run(args);
  assert.deepEqual(preview.registry, { path: join(home, 'projects.yaml'), action: 'register' });
  assert.equal(preview.default_branch, 'main');
  assert.equal(preview.knowledge_branch, 'manuals');
  assert.equal(existsSync(home), false);
  assert.equal(existsSync(knowledge), false);
  run([...args, '--apply']);
  assert.equal(run(['init']).registry.action, 'preserve');
  const ticket = run(create);
  const before = git('show-ref');
  assert.equal(run(['ticket', 'open', ticket.id], 1).code, 'unverifiedKnowledge');
  assert.equal(git('show-ref'), before);
});
