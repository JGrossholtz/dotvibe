import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { stringify } from 'yaml';
import { attachmentLab, note } from './attachments.mjs';

const database = lab => new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));

test('DV-211 · recover a committed reference before the next reader even if manifest acknowledgement failed', async t => {
  const lab = attachmentLab(t);
  assert.deepEqual(lab.list(), []);
  const db = database(lab);
  db.exec(`CREATE TRIGGER stop_export BEFORE UPDATE OF published ON stored_artifacts WHEN NEW.published = 1
    BEGIN SELECT RAISE(ABORT, 'crash during manifest acknowledgement'); END`);
  const file = lab.source('txt', note);
  const retry = ['--request-id', lab.key];
  assert.equal(lab.upload(file, retry, 1).code, 'artifactPending');
  const first = lab.data().artifacts[0];
  assert.equal(db.prepare('SELECT published FROM stored_artifacts').get().published, 0);
  db.exec('DROP TRIGGER stop_export');
  // Simulate exit after the atomic journal commit but before the manifest rename.
  writeFileSync(lab.manifest, '# Project files\nartifacts: []\nowner: control\n');
  const daemon = await lab.start(['--offline']);
  assert.deepEqual(lab.data().artifacts, [first]);
  assert.match(readFileSync(lab.manifest, 'utf8'), /# Project files/);
  assert.equal(lab.data().owner, 'control');
  assert.equal(db.prepare('SELECT published FROM stored_artifacts').get().published, 1);
  db.close();
  daemon.child.kill();
  await daemon.closed;
  assert.deepEqual(lab.upload(file, retry), first);
  assert.equal(lab.message().length, 1);
  assert.equal(lab.payloads().length, 1);
  rmSync(lab.manifest);
  assert.equal(lab.list()[0].state, 'corrupt');
  assert.ok(!existsSync(lab.manifest));
});

test('DV-211 · a rolled back attachment leaves neither a command nor retained bytes', t => {
  const lab = attachmentLab(t);
  lab.list();
  const db = database(lab);
  db.exec(`CREATE TRIGGER stop_commit BEFORE INSERT ON messages
    BEGIN SELECT RAISE(ABORT, 'disk full'); END`);
  const file = lab.source('txt', note);
  assert.equal(lab.upload(file, ['--request-id', lab.key], 1).code, 'storage');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM commands WHERE id = ?').get(lab.key).n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM stored_artifacts').get().n, 0);
  assert.deepEqual(lab.payloads(), []);
  assert.ok(!existsSync(lab.manifest));
  db.exec('DROP TRIGGER stop_commit');
  db.close();
  assert.equal(lab.upload(file, ['--request-id', lab.key]).message_id, lab.message()[0].id);
});

test('DV-211 · retire an interrupted private copy without touching an original or a committed file', t => {
  const lab = attachmentLab(t);
  const original = lab.source('txt', note);
  const good = lab.upload(original);
  const db = database(lab);
  const project = db.prepare('SELECT project FROM stored_artifacts').get().project;
  for (const suffix of ['', '.tmp']) {
    const item = { ...good, id: 'art-' + randomUUID(), run_id: 'capture-' + randomUUID() };
    const file = join(lab.dir, project, item.run_id, item.id, 'payload.txt' + suffix);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, note);
    db.prepare('INSERT INTO stored_artifacts VALUES (?, ?, ?, -1)').run(project, item.id, JSON.stringify(item));
  }
  assert.equal(lab.payloads().length, 3);
  assert.deepEqual(lab.list().map(a => a.id), [good.id]);
  assert.equal(lab.payloads().length, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM stored_artifacts').get().n, 1);
  db.close();
  assert.deepEqual(readFileSync(original), note);
  assert.deepEqual(lab.data().artifacts, [good]);
});

test('DV-211 · deny a revoked reference, a portable forgery and an expired receipt without exposing bytes', t => {
  const lab = attachmentLab(t);
  const item = lab.upload(lab.source('txt', note));
  const saved = lab.data();
  const entry = saved.artifacts[0];
  entry.access = 'restricted';
  writeFileSync(lab.manifest, stringify(saved));
  assert.deepEqual(lab.list(), []);
  assert.equal(lab.read(item.id, 1).code, 'artifactDenied');
  entry.access = item.access;
  entry.name = '../../untrusted.txt';
  writeFileSync(lab.manifest, stringify(saved));
  assert.equal(lab.read(item.id, 1).code, 'artifactCorrupt');
  assert.doesNotMatch(JSON.stringify(lab.list()), /untrusted/);
  entry.name = item.name;
  entry.created_at = '2020-01-01T00:00:00Z';
  entry.expires_at = '2020-01-08T00:00:00Z';
  writeFileSync(lab.manifest, stringify(saved));
  const db = database(lab);
  db.prepare('UPDATE stored_artifacts SET reference = ? WHERE id = ?').run(JSON.stringify(entry), item.id);
  db.close();
  assert.equal(lab.list()[0].state, 'expired');
  assert.equal(lab.read(item.id, 1).code, 'artifactExpired');
  assert.ok(!existsSync(lab.output));
});
