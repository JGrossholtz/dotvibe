import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, stringify } from 'yaml';
import { clientForProject } from '../test/daemon.mjs';
import { planClient } from '../test/backlog.mjs';
import { command } from '../test/helpers.mjs';

const project = fileURLToPath(new URL('../', import.meta.url));
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const ticket = 'DV-025';

function copyAtHead(t) {
  const root = mkdtempSync(join(tmpdir(), 'dotvibe self '));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = join(root, 'project');
  const git = (...args) => command(repo, 'git', args).stdout.trim();
  const head = command(project, 'git', ['rev-parse', 'HEAD']).stdout.trim();
  command(root, 'git', ['clone', '--local', '--no-hardlinks', '--single-branch', '--no-tags', project, repo]);
  git('remote', 'remove', 'origin');
  assert.equal(git('rev-parse', 'HEAD'), head);
  const tool = (...args) => command(repo, python, ['tools/dotvibe.py', ...args]);
  const output = join(repo, 'dotvibe.html');
  function build() {
    tool('build');
    const html = readFileSync(output, 'utf8');
    const data = JSON.parse(html.split('const data=')[1].split(';\n\nconst $=')[0]);
    return { html, data };
  }
  return { ...clientForProject(t, repo, join(root, 'worker')), tool, build, head, repo, output, git };
}

// This seed requires the explicit release and agentic scopes to follow a reassignment.
function updateSeedScopes(repo) {
  for (const name of ['releases/VER-001', 'releases/VER-002', 'tests/agentic/AG-R1',
    'tests/agentic/AG-R2', 'tests/agentic/AG-025']) {
    const file = join(repo, '.vibe', name + '.yaml');
    const record = parse(readFileSync(file, 'utf8'));
    if (name.endsWith('AG-025')) record.release = 'VER-002';
    else {
      const tasks = name.startsWith('releases/') ? record.tasks : record.tickets;
      assert.equal(tasks.includes(ticket), name.endsWith('1'));
      if (name.endsWith('1')) tasks.splice(tasks.indexOf(ticket), 1);
      else tasks.push(ticket);
    }
    if (name.startsWith('tests/')) record.revision++;
    writeFileSync(file, stringify(record));
  }
}

test('MT-SELF-001 · keep history and a single release membership in a clean local clone', async t => {
  const { repo, invoke, tool, start, build, git, head, output } = copyAtHead(t);
  tool('check');
  const list = () => invoke(['backlog', 'show', '--offline']).groups.flatMap(g => g.tickets.map(card => card.id)).sort();
  const ids = list();
  const before = build().data;
  assert.deepEqual(Object.keys(before.tickets).sort(), ids);
  assert.equal(before.tickets[ticket].target_version, 'VER-001');
  assert.ok(before.releases['VER-001'].tasks.includes(ticket));
  assert.equal(invoke(['spec', 'show', 'REQ-SELF-002']).id, 'SPEC-SELF-001');
  const note = invoke(['ticket', 'comment', ticket, '--offline', '--text', 'Keep the earlier notes after reassignment.']);
  const expected = [...before.tickets[ticket].notes.map(n => n.id), note.id];
  const worker = await start(['--offline']);
  const plan = await planClient(worker);
  await plan.post(await plan.get(), { action: 'move_ticket', id: ticket,
    target_version: 'VER-002', reason: 'Isolated MT-SELF-001 exercise' });
  assert.deepEqual((await plan.get()).groups.filter(g => g.tickets.some(card => card.id === ticket)).map(g => g.id),
    ['VER-002']);
  invoke(['stop']);
  await worker.closed;
  assert.match(command(repo, python, ['tools/dotvibe.py', 'check'], 1).stderr, /wrong case owner|incorrect tasks/);
  updateSeedScopes(repo);
  tool('check');
  tool('indexes');
  const { data, html } = build();
  const moved = data.tickets[ticket];
  assert.deepEqual(Object.values(data.releases).filter(r => r.tasks.includes(ticket)).map(r => r.id), ['VER-002']);
  assert.deepEqual(Object.keys(data.tickets).sort(), ids);
  assert.equal(moved.target_version, 'VER-002');
  assert.equal(moved.target_history.at(-1).from, 'VER-001');
  assert.deepEqual(moved.notes.slice(0, -1), before.tickets[ticket].notes);
  assert.deepEqual(moved.notes.map(n => n.id), expected);
  assert.equal(moved.notes.at(-1).body, note.text);
  assert.equal(moved.notes.at(-1).author, note.author);
  assert.deepEqual(data.example, before.example);
  assert.ok(Object.values(data.releases).every(r => !r.manifest));
  rmSync(output);
  assert.equal(build().html, html);
  assert.deepEqual(list(), ids);
  assert.deepEqual(invoke(['ticket', 'thread', ticket, '--offline']).messages.map(m => m.id), expected);
  assert.equal(git('rev-parse', 'HEAD'), head);
});

test('MT-SELF-002 · find the real catalog change and its historical receipt by exact revision', t => {
  const { invoke, git } = copyAtHead(t);
  const sha = 'c1bc260ea2bede6820609ce49e0ca1bc6d834cc3';
  const run = 'native-DV-205-c1bc260ea2be-catalog';
  git('merge-base', '--is-ancestor', sha, 'HEAD');
  for (const id of ['DV-205', 'SPEC-PROTO-001', 'SPEC-I18N-001', 'REQ-I18N-001']) {
    const matches = invoke(['trace', 'links', id, '--offline']).commits.filter(entry => entry.oid === sha);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].repository, 'dotvibe');
    assert.deepEqual(matches[0].matched, [id]);
  }
  for (const scope of [[], ['--target-version', 'VER-001']]) {
    const coverage = invoke(['coverage', 'show', '--requirement', 'REQ-I18N-001', '--offline', ...scope]);
    const test = coverage.tests.find(row => row.id === 'IT-I18N-001');
    assert.equal(test.history.filter(result => result.run_id === run).length, 1);
  }
  const receipt = invoke(['test', 'show', 'IT-I18N-001', '--run', run, '--offline']);
  assert.equal(receipt.result, 'PASS');
  assert.equal(receipt.source_commit, sha);
  assert.equal(receipt.knowledge_revision, sha);
  const entry = parse(git('show', 'HEAD:.vibe/trace/commits/dotvibe/' + sha + '.yaml'));
  assert.equal(entry.native_receipt_digest, receipt.receipt_digest);
  assert.equal(entry.run_id, run);
  // A reviewer supplies the decision independently. Reading a result cannot grant approval.
});
