import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { stringify } from 'yaml';
import { selectionLab } from './selection.mjs';
import { clientForProject } from './daemon.mjs';
import { connectViewer, feature, message } from './conversation.mjs';
import { attachmentLab, mp4, note, pdf, png, sha } from './attachments.mjs';

const types = { txt: 'text/plain', png: 'image/png', pdf: 'application/pdf', mp4: 'video/mp4' };
function upload(bytes, format, revision, extra = {}) {
  return { method: 'POST', body: bytes, headers: {
    'if-match': '"' + revision + '"', 'idempotency-key': randomUUID(),
    'content-type': types[format] ?? 'application/octet-stream',
    'x-dotvibe-format': format, 'x-dotvibe-sha256': sha(bytes), ...extra
  } };
}

async function start(t, policy) {
  const lab = attachmentLab(t, policy);
  const other = feature(lab, 'Unrelated');
  const daemon = await lab.start(['--offline']);
  const request = await connectViewer(lab, daemon);
  const { revision } = await (await request(lab.route)).json();
  const route = '/v1/tickets/' + lab.id + '/artifacts';
  const content = (id, ticket = lab.id) => '/v1/artifacts/' + id + '/content?ticket=' + ticket;
  return { ...lab, request, daemon, revision, other, content, files: route };
}

async function refusal(response, status, code) {
  assert.equal(response.status, status);
  const error = await response.json();
  assert.equal(error.code, code);
  assert.doesNotMatch(JSON.stringify(error), /Printer settings|app.alert|private name/);
}

test('DV-211 · viewer and CLI attach once, read through the same worker without changing ticket state', async t => {
  const lab = await start(t);
  const { request, revision, files, id } = lab;
  const comment = await (await request(lab.route, message({ text: 'Example output' }, revision))).json();
  const add = upload(note, 'txt', revision, { 'x-dotvibe-message': comment.id });
  const a = await request(files, add);
  assert.equal(a.status, 201);
  const item = await a.json();
  assert.equal(item.message_id, comment.id);
  assert.equal(item.sha256, sha(note));
  assert.deepEqual(await (await request(files, add)).json(), item);
  await refusal(await lab.daemon.request(files, add), 409, 'requestConflict');
  const list = lab.invoke(['artifact', 'list', '--ticket', id]);
  assert.deepEqual(list, await (await request(files)).json());
  assert.equal(list.artifacts.length, 1);
  assert.equal(list.artifacts[0].state, 'available');
  const saved = lab.invoke(['artifact', 'read', item.id, '--ticket', id, '--output', lab.output]);
  assert.equal(saved.sha256, item.sha256);
  assert.deepEqual(readFileSync(lab.output), note);
  const cli = lab.invoke(['ticket', 'artifact', id, lab.source('png', png()), '--message', comment.id]);
  const thread = await (await request(lab.route)).json();
  assert.deepEqual(thread.messages.map(m => m.author), ['local:owner', 'local:owner', 'agent:cli']);
  assert.deepEqual(thread.messages.slice(1).map(m => m.artifacts[0]), [item.id, cli.id]);
  assert.deepEqual(thread.queued, []);
  assert.equal(thread.revision, revision);
  assert.deepEqual(lab.invoke(['ticket', 'runs', id]), []);
  const image = await request(lab.content(cli.id));
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), png());
  lab.daemon.child.kill('SIGKILL');
  await lab.daemon.closed;
  assert.deepEqual(lab.list().map(entry => entry.id), [item.id, cli.id]);
  assert.equal(lab.message().length, 3);
});

test('DV-211 · reject unsupported, mismatched and oversized requests, including a forged message reference', async t => {
  const { request, files, revision, route, daemon } = await start(t, { max_file_bytes: 4096 });
  const filesUrl = daemon.status.url + files;
  assert.equal((await fetch(filesUrl)).status, 403);
  assert.equal((await fetch(filesUrl, upload(note, 'txt', revision))).status, 403);
  await refusal(await request(files, upload(note, 'html', revision)), 415, 'artifactType');
  await refusal(await request(files, upload(note, 'png', revision)), 415, 'artifactType');
  await refusal(await request(files, upload(note, 'txt', revision, { 'content-type': 'text/html' })), 415, 'artifactType');
  await refusal(await request(files, upload(note, 'txt', revision, { 'x-dotvibe-sha256': '0'.repeat(64) })), 422, 'artifactDigest');
  await refusal(await request(files, upload(Buffer.alloc(4097, 'x'), 'txt', revision)), 413, 'artifactSize');
  await refusal(await request(files, upload(note, 'txt', '1'.repeat(64))), 409, 'concurrentEdit');
  await refusal(await request(files, upload(note, 'txt', revision, { 'x-dotvibe-message': 'other' })), 400, 'invalidMessage');
  const forged = message({ text: 'File', artifacts: ['art-1'] }, revision);
  await refusal(await request(route, forged), 400, 'invalidMessage');
  assert.deepEqual((await (await request(route)).json()).messages, []);
  assert.deepEqual((await (await request(files)).json()).artifacts, []);
});

test('AG-211 · require deliberate PDF download, enforce ticket access and recheck a private payload on every read', async t => {
  const { files, revision, request, daemon, other, content, payloads } = await start(t);
  const response = await request(files, upload(pdf, 'pdf', revision));
  assert.equal(response.status, 201);
  const { id } = await response.json();
  const route = content(id) + '&download=1';
  await refusal(await request(content(id)), 403, 'artifactDownload');
  assert.equal((await fetch(daemon.status.url + route)).status, 403);
  await refusal(await request(content(id, other.id) + '&download=1'), 403, 'artifactDenied');
  const active = await request(route);
  assert.equal(active.status, 200);
  assert.match(active.headers.get('content-disposition'), /^attachment; filename="attachment-[a-f0-9]+\.pdf"$/);
  assert.equal(active.headers.get('x-content-type-options'), 'nosniff');
  assert.match(active.headers.get('content-security-policy'), /sandbox/);
  assert.equal(active.headers.get('cache-control'), 'no-store');
  assert.equal(active.headers.get('content-type'), 'application/octet-stream');
  assert.equal(active.headers.get('x-dotvibe-sha256'), sha(pdf));
  assert.deepEqual(Buffer.from(await active.arrayBuffer()), pdf);
  const [copy] = payloads();
  writeFileSync(copy, Buffer.alloc(pdf.length, 'x'));
  await refusal(await request(route), 409, 'artifactCorrupt');
  rmSync(copy);
  await refusal(await request(route), 404, 'artifactMissing');
});

test('DV-211 · support video seeking only after hashing all bytes, including those outside the requested range', async t => {
  const { files, revision, request, content, payloads } = await start(t);
  const added = await request(files, upload(mp4, 'mp4', revision));
  assert.equal(added.status, 201);
  const { id } = await added.json();
  const range = value => request(content(id), { headers: { range: 'bytes=' + value } });
  for (const [part, from, to] of [['1-4', 1, 4], ['32-', 32, mp4.length - 1], ['-7', mp4.length - 7, mp4.length - 1]]) {
    const response = await range(part);
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('accept-ranges'), 'bytes');
    assert.equal(response.headers.get('content-range'), 'bytes ' + from + '-' + to + '/' + mp4.length);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), mp4.subarray(from, to + 1));
  }
  for (const bad of ['-0', '8-2', '1-2,5-9', '5000-', '-']) {
    const response = await range(bad);
    assert.equal(response.status, 416);
    assert.equal(response.headers.get('content-range'), 'bytes */' + mp4.length);
    assert.equal((await response.arrayBuffer()).byteLength, 0);
  }
  const edited = Buffer.from(mp4);
  edited[edited.length - 1] = 0;
  writeFileSync(payloads()[0], edited);
  await refusal(await range('1-4'), 409, 'artifactCorrupt');
});

test('DV-211 · a new worker sees a reference only and the CLI refuses another project before transfer', async t => {
  const lab = attachmentLab(t);
  const path = lab.source('txt', note);
  const item = lab.upload(path);
  const client = clientForProject(t, lab.repo, join(lab.root, 'elsewhere'));
  const daemon = await client.start(['--offline']);
  const list = await daemon.request('/v1/tickets/' + lab.id + '/artifacts');
  assert.equal(list.status, 200);
  assert.equal((await list.json()).artifacts[0].state, 'remote');
  await refusal(await daemon.request('/v1/artifacts/' + item.id + '/content?ticket=' + lab.id), 503, 'artifactRemote');
  const other = attachmentLab(t);
  const wrong = clientForProject(t, other.repo, join(lab.root, 'elsewhere'));
  assert.equal(wrong.invoke(['ticket', 'artifact', lab.id, path], 1).code, 'projectMismatch');
  assert.equal(lab.payloads().length, 1);
});

test('DV-211 · reject malformed foreign evidence fields and unsupported preview declarations', async t => {
  const lab = attachmentLab(t);
  const item = lab.upload(lab.source('txt', note));
  const client = clientForProject(t, lab.repo, join(lab.root, 'independent'));
  const daemon = await client.start(['--offline']);
  const route = '/v1/tickets/' + lab.id + '/artifacts';
  const content = '/v1/artifacts/' + item.id + '/content?ticket=' + lab.id;
  for (const change of [{ message_id: { path: 'private name' } }, { sha256: [item.sha256] }, { source_revision: 'f'.repeat(43) },
    { size_bytes: -1 }, { worker_id: 'a'.repeat(1024) }]) {
    writeFileSync(lab.manifest, stringify({ artifacts: [{ ...item, ...change }] }));
    const response = await daemon.request(route);
    assert.deepEqual((await response.json()).artifacts, []);
  }
  writeFileSync(lab.manifest, stringify({ artifacts: [{ ...item, media_type: 'application/unknown' }] }));
  await refusal(await daemon.request(content), 415, 'artifactType');
});

test('DV-211 · deny a new read at the saved deadline without extending retention', async t => {
  const lab = attachmentLab(t);
  const item = lab.upload(lab.source('txt', note));
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  const expired = { ...item, created_at: '2021-01-01T00:00:00Z', expires_at: '2021-01-08T00:00:00Z' };
  db.prepare('UPDATE stored_artifacts SET reference = ? WHERE id = ?').run(JSON.stringify(expired), item.id);
  db.close();
  writeFileSync(lab.manifest, stringify({ artifacts: [expired] }));
  const daemon = await lab.start(['--offline']);
  await refusal(await daemon.request('/v1/artifacts/' + item.id + '/content?ticket=' + lab.id), 410, 'artifactExpired');
  assert.equal(lab.data().artifacts[0].expires_at, expired.expires_at);
});

test('DV-211 · prototype findings link only evidence from the observed candidate and never forward files', async t => {
  const lab = await selectionLab(t);
  const original = lab.cli('observe', ['--text', 'Print preview fits.']);
  const file = join(lab.root, 'print.png');
  writeFileSync(file, png());
  const capture = () => lab.cli('artifact', [file, '--message', original.id]);
  const first = capture();
  assert.equal(first.source_revision, lab.head);
  assert.notEqual(first.source_revision, lab.git('rev-parse', 'HEAD'));
  const next = lab.commit('New layout\n', 'Change the layout');
  const second = capture();
  assert.equal(second.source_revision, next);
  await lab.restart();
  assert.deepEqual(lab.cli('findings').artifacts.map(a => a.id), [first.id]);
  assert.deepEqual(lab.invoke(['artifact', 'list', '--ticket', lab.id]).artifacts.map(a => a.id), [first.id, second.id]);
  assert.deepEqual(lab.cli('runs'), []);
  assert.equal(lab.cli('show').stage, 'trial');
});

test('DV-211 · reject capture policies that cannot round-trip a UTC deadline', async t => {
  const lab = await start(t, { retention_days: { attachment: 4_000_000 } });
  await refusal(await lab.request(lab.files, upload(note, 'txt', lab.revision)), 409, 'artifactPolicy');
  assert.deepEqual((await (await lab.request(lab.route)).json()).messages, []);
});
