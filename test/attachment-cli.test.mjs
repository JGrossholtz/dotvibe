import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { feature } from './conversation.mjs';
import { attachmentLab, box, mp4, note, pdf, png, sha } from './attachments.mjs';

test('AG-211 · reopen four attachments on one immutable note and retain only references in Git', t => {
  const lab = attachmentLab(t);
  const initial = lab.invoke(['ticket', 'comment', lab.id, '--text', 'Inspect the paper format.', '--offline']);
  const refs = lab.git('show-ref');
  const files = [['TXT', note, 'text/plain'], ['png', png(), 'image/png'], ['pdf', pdf, 'application/pdf'],
    ['mp4', mp4, 'video/mp4']];
  const ids = [];
  for (const [ext, bytes, mime] of files) {
    const input = lab.source(ext, bytes);
    const item = lab.upload(input, ['--message', initial.id, '--sha256', sha(bytes)]);
    assert.match(item.id, /^art-[a-f0-9-]+$/);
    ids.push(item.id);
    assert.equal(item.message_id, initial.id);
    assert.equal(item.ticket_id, lab.id);
    assert.equal(item.source_revision, lab.git('rev-parse', 'HEAD'));
    assert.equal(item.media_type, mime);
    assert.equal(item.storage, 'worker_local');
    assert.equal(item.sha256, sha(bytes));
    assert.equal(item.size_bytes, bytes.length);
    assert.equal(Date.parse(item.expires_at) - Date.parse(item.created_at), 7 * 86400000);
    assert.deepEqual(readFileSync(input), bytes);
    rmSync(input);
    const dest = join(lab.root, 'received.' + ext);
    lab.read(item.id, 0, lab.id, dest);
    assert.deepEqual(readFileSync(dest), bytes);
    assert.equal(lab.read(item.id, 1, lab.id, dest).code, 'artifactDestination');
  }
  const [original, ...messages] = lab.message();
  assert.deepEqual(original, initial);
  assert.deepEqual(messages.map(m => m.artifacts[0]), ids);
  assert.ok(messages.every(m => m.author === 'agent:cli' && m.kind === 'attachment' && m.reply_to === original.id));
  assert.deepEqual(lab.data().artifacts.map(a => a.id), ids);
  const items = lab.list();
  assert.deepEqual(items.map(item => item.id), ids);
  assert.ok(items.every(item => item.state === 'available' && !item.synchronized));
  assert.equal(lab.payloads().length, 4);
  const shared = JSON.stringify([lab.data(), messages, items]);
  for (const value of ['private name', lab.root, 'app.alert', 'Printer settings', 'media payload']) assert.ok(!shared.includes(value));
  assert.equal(lab.git('show-ref'), refs);
  assert.doesNotMatch(lab.git('status', '--porcelain', '-uall'), /payload|\.(pdf|mp4|png|txt)$/m);
});

test('DV-211 · reject wrong signatures, large files, tampered hashes and links before writing a message', t => {
  const lab = attachmentLab(t, { max_file_bytes: 4096 });
  const fixtures = [
    ['exe', Buffer.from('inert'), 'artifactType'], ['html', note, 'artifactType'],
    ['txt', Buffer.from([255, 0]), 'artifactType'], ['txt', pdf, 'artifactType'],
    ['pdf', note, 'artifactType'], ['pdf', Buffer.from('%PDF-1.7 partial'), 'artifactType'],
    ['png', png(100000, 100000), 'artifactType'], ['png', png().subarray(0, -4), 'artifactType'],
    ['mp4', box('ftyp', Buffer.from('isom0000mp41')), 'artifactType'],
    ['txt', Buffer.alloc(4097, 'a'), 'artifactSize'], ['txt', Buffer.alloc(0), 'artifactSize']
  ];
  for (const [ext, bytes, reason] of fixtures) {
    const input = lab.source(ext, bytes);
    assert.equal(lab.upload(input, [], 1).code, reason);
    assert.deepEqual(readFileSync(input), bytes);
  }
  const input = lab.source('txt', note);
  assert.equal(lab.upload(input, ['--sha256', '0'.repeat(64)], 1).code, 'artifactDigest');
  assert.equal(lab.upload(input, ['--message', 'msg-absent'], 1).code, 'invalidMessage');
  if (process.platform !== 'win32') {
    const link = join(lab.root, 'link.txt');
    symlinkSync(input, link);
    assert.equal(lab.upload(link, [], 1).code, 'unsafePath');
  }
  assert.deepEqual(lab.message(), []);
  assert.deepEqual(lab.list(), []);
  assert.ok(!existsSync(lab.manifest));
});

test('DV-211 · retry one capture, reject quota or ticket mismatch, and detect missing or corrupt bytes', t => {
  const lab = attachmentLab(t, { quota_bytes: note.length, retention_days: { attachment: 2 } });
  const other = feature(lab, 'Second ticket');
  const args = ['--request-id', lab.key];
  const input = lab.source('txt', note);
  const item = lab.upload(input, args);
  assert.deepEqual(lab.upload(input, args), item);
  assert.equal(lab.message()[0].id, item.message_id);
  assert.equal(lab.upload(lab.source('txt', Buffer.from('x'), 'changed'), args, 1).code, 'requestConflict');
  assert.equal(lab.upload(input, [], 1).code, 'artifactQuota');
  assert.equal(lab.message().length, 1);
  assert.equal(Date.parse(item.expires_at) - Date.parse(item.created_at), 2 * 86400000);
  assert.deepEqual(lab.list(other.id), []);
  assert.equal(lab.read(item.id, 1, other.id).code, 'artifactDenied');
  const [payload] = lab.payloads();
  assert.equal(lab.read(item.id, 1, lab.id, join(lab.repo, 'leak.txt')).code, 'artifactDestination');
  writeFileSync(payload, Buffer.alloc(note.length, 'a'));
  assert.equal(lab.list()[0].state, 'corrupt');
  assert.equal(lab.read(item.id, 1).code, 'artifactCorrupt');
  writeFileSync(payload, note);
  const copy = lab.data();
  copy.artifacts[0].sha256 = 'f'.repeat(64);
  writeFileSync(lab.manifest, stringify(copy));
  assert.equal(lab.read(item.id, 1).code, 'artifactCorrupt');
  assert.equal(lab.list()[0].state, 'corrupt');
  copy.artifacts[0].sha256 = item.sha256;
  writeFileSync(lab.manifest, stringify(copy));
  rmSync(payload);
  assert.equal(lab.list()[0].state, 'missing');
  assert.equal(lab.read(item.id, 1).code, 'artifactMissing');
  assert.ok(!existsSync(lab.output));
  assert.deepEqual(readFileSync(input), note);
});
