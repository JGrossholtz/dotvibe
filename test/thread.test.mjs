import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { parse } from 'yaml';
import { workerFixture } from './daemon.mjs';
import { connectViewer, feature, message } from './conversation.mjs';

test('AG-210 · original, agent note and correction survive restart and an independent offline import', async t => {
  const lab = workerFixture(t);
  const { id, route } = feature(lab);
  const first = await lab.start(['--offline']);
  const request = await connectViewer(lab, first);
  const read = await request(route);
  assert.equal(read.status, 200);
  const { revision, messages } = await read.json();
  assert.deepEqual(messages, []);
  const refs = lab.git('show-ref');
  const worktrees = lab.git('worktree', 'list', '--porcelain');
  const original = 'Print on A4.\n\n---\n\nKeep UTF-8 ✓ and <b>markup</b>.';
  const delivery = message({ text: original }, revision);
  const response = await request(route, delivery);
  assert.equal(response.status, 201);
  const saved = await response.json();
  assert.equal(saved.author, 'local:owner');
  const dir = join(lab.knowledge, 'tickets', id, 'messages');
  const record = key => readFileSync(join(dir, key + '.md'), 'utf8');
  const raw = record(saved.id);
  const agent = ['ticket', 'comment', id, '--text', 'A4 is available.', '--request-id', randomUUID()];
  const note = lab.invoke(agent);
  assert.equal(note.author, 'agent:cli');
  assert.deepEqual(lab.invoke(agent), note);
  const corrected = await (await request(route, message({ text: 'Use Letter.', corrects: saved.id }, revision))).json();
  assert.equal(corrected.author, saved.author);
  assert.equal(corrected.kind, 'correction');
  assert.equal(corrected.corrects, saved.id);
  assert.equal(corrected.reply_to, saved.id);
  const expected = [saved, note, corrected];
  assert.equal(new Set(expected.map(m => m.id)).size, 3);
  assert.deepEqual(expected.map(m => m.sequence), [1, 2, 3]);
  assert.ok(Date.parse(saved.at) < Date.parse(note.at) && Date.parse(note.at) < Date.parse(corrected.at));
  assert.equal(record(saved.id), raw);
  assert.equal(readdirSync(dir).length, 3);
  for (const m of expected) {
    assert.match(m.id, /^msg-[a-z0-9-]+$/);
    const [, yaml, text] = /^---\n([\s\S]*?)\n---\n\n([\s\S]*)\n$/.exec(record(m.id));
    const { sequence, text: body, ...header } = m;
    assert.deepEqual(parse(yaml), header);
    assert.equal(header.ticket, id);
    assert.equal(header.stage, 'backlog');
    assert.equal(text, body);
  }
  assert.equal(saved.text, original);
  lab.invoke(['stop']);
  await first.closed;
  const second = await lab.start(['--offline']);
  const reopened = await connectViewer(lab, second);
  assert.deepEqual(await (await reopened(route, delivery)).json(), saved);
  assert.deepEqual(lab.invoke(['ticket', 'thread', id]).messages, expected);
  assert.deepEqual((await (await reopened(route)).json()).messages, expected);
  assert.equal(lab.git('show-ref'), refs);
  assert.equal(lab.git('worktree', 'list', '--porcelain'), worktrees);
  assert.equal(lab.invoke(['ticket', 'show', id]).stage, 'backlog');
  lab.invoke(['stop']);
  await second.closed;
  // A fresh worker has only portable source files, without the previous private journal.
  const path = join(lab.home, 'runtime');
  renameSync(path, path + '-prior');
  const clean = await lab.start(['--offline']);
  assert.deepEqual(lab.invoke(['ticket', 'thread', id]).messages, expected);
  lab.invoke(['stop']);
  await clean.closed;
});

test('DV-210 · reject spoofing, conflicting retries, stale tickets and edits to another actor or ticket', async t => {
  const lab = workerFixture(t);
  const a = feature(lab);
  const b = feature(lab, 'Another ticket');
  const daemon = await lab.start(['--offline']);
  const writer = await connectViewer(lab, daemon);
  const { revision } = await (await writer(a.route)).json();
  const key = randomUUID();
  const post = (body, id, rev = revision) => writer(a.route, message(body, rev, id));
  const saved = await (await post({ text: 'First' }, key)).json();
  assert.equal((await post({ text: 'Second' }, key)).status, 409);
  assert.equal((await daemon.request(a.route, message({ text: 'First' }, revision, key))).status, 409);
  for (const extra of [{ author: 'local:other' }, { kind: 'decision' }, { run_id: 'invented' }, { text: '  ' }, { text: 'x'.repeat(4001) }]) {
    assert.equal((await post({ text: 'First', ...extra })).status, 400);
  }
  const note = lab.invoke(['ticket', 'comment', a.id, '--text', 'Note']);
  const other = lab.invoke(['ticket', 'comment', b.id, '--text', 'Elsewhere']);
  assert.equal((await post({ text: 'Edit', corrects: note.id })).status, 409);
  assert.equal((await post({ text: 'Edit', corrects: other.id })).status, 409);
  assert.equal((await post({ text: 'Edit', corrects: saved.id })).status, 201);
  assert.equal((await post({ text: 'Competing edit', corrects: saved.id })).status, 409);
  lab.invoke(['ticket', 'open', a.id]);
  assert.equal((await post({ text: 'Stale' })).status, 409);
  assert.equal(lab.invoke(['ticket', 'thread', a.id]).messages.length, 3);
  lab.invoke(['stop']);
  await daemon.closed;
});

test('DV-210 · import bootstrap notes in causal order and refuse a silent rewrite', async t => {
  const lab = workerFixture(t);
  const { id } = feature(lab);
  const dir = join(lab.knowledge, 'tickets', id, 'messages');
  mkdirSync(dir);
  const write = (key, extra, text) => writeFileSync(join(dir, key + '.md'), [
    '---', 'id: ' + key, 'ticket: ' + id, 'kind: message', 'stage: backlog', 'author: agent:codex',
    "at: '2026-12-11T00:00:00+00:00'", extra, '---', '', text, ''
  ].join('\n'));
  write('msg-z', '', 'Original');
  write('msg-a', 'reply_to: msg-z', 'Reply');
  const daemon = await lab.start(['--offline']);
  const read = () => lab.invoke(['ticket', 'thread', id]);
  assert.deepEqual(read().messages.map(m => m.text), ['Original', 'Reply']);
  write('msg-z', '', 'Changed by another writer');
  assert.equal(lab.invoke(['ticket', 'thread', id], 1).code, 'threadConflict');
  assert.equal(lab.invoke(['ticket', 'comment', id, '--text', 'Not saved'], 1).code, 'threadConflict');
  assert.match(readFileSync(join(dir, 'msg-z.md'), 'utf8'), /Changed by another writer/);
  write('msg-z', '', 'Original');
  assert.equal(read().messages.length, 2);
  lab.invoke(['stop']);
  await daemon.closed;
});

test('DV-210 · recover an interrupted export and refuse redirected message storage', { skip: process.platform === 'win32' }, async t => {
  const { chmodSync, symlinkSync } = await import('node:fs');
  const lab = workerFixture(t);
  const { id, route } = feature(lab);
  const dir = join(lab.knowledge, 'tickets', id, 'messages');
  mkdirSync(dir, { mode: 0o500 });
  t.after(() => { try { chmodSync(dir, 0o700); } catch {} });
  const first = await lab.start(['--offline']);
  const request = await connectViewer(lab, first);
  const { revision } = await (await request(route)).json();
  const post = message({ text: 'Keep my local note' }, revision);
  const result = await request(route, post);
  assert.equal(result.status, 201);
  const saved = await result.json();
  assert.equal((await (await request(route)).json()).pending_exports, 1);
  assert.deepEqual(readdirSync(dir), []);
  lab.invoke(['stop']);
  await first.closed;
  chmodSync(dir, 0o700);
  const second = await lab.start(['--offline']);
  const revived = await connectViewer(lab, second);
  assert.deepEqual(await (await revived(route, post)).json(), saved);
  const thread = await (await revived(route)).json();
  assert.equal(thread.pending_exports, 0);
  assert.deepEqual(thread.messages, [saved]);
  assert.deepEqual(readdirSync(dir), [saved.id + '.md']);
  const other = feature(lab, 'Redirected folder');
  symlinkSync(dir, join(lab.knowledge, 'tickets', other.id, 'messages'));
  assert.equal(lab.invoke(['ticket', 'comment', other.id, '--text', 'Blocked'], 1).code, 'unsafePath');
  assert.equal(readdirSync(dir).length, 1);
  lab.invoke(['stop']);
  await second.closed;
});

test('DV-210 · one-shot offline notes use the worker lease and replay through the daemon', async t => {
  const lab = workerFixture(t);
  const { id } = feature(lab);
  const command = ['ticket', 'comment', id, '--text', 'Verified in the same project.', '--request-id', randomUUID()];
  const note = lab.invoke([...command, '--offline']);
  assert.equal(note.author, 'agent:cli');
  const read = ['ticket', 'thread', id, '--offline'];
  assert.deepEqual(lab.invoke(read).messages, [note]);
  assert.equal(lab.invoke(['status'], 1).code, 'notRunning');
  const daemon = await lab.start(['--offline']);
  assert.equal(lab.invoke([...command, '--offline'], 1).code, 'workerBusy');
  assert.deepEqual(lab.invoke(command), note);
  lab.invoke(['stop']);
  await daemon.closed;
  const corrected = lab.invoke(['ticket', 'comment', id, '--offline', '--text', 'Correction.', '--corrects', note.id]);
  assert.deepEqual(lab.invoke(read).messages, [note, corrected]);
  assert.equal(lab.invoke(['ticket', 'comment', id, '--text', 'Ignored', '--request-id', '../x', '--offline'], 1).code, 'invalidRequest');
});
