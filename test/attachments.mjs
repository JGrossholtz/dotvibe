import { hash, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { parse, stringify } from 'yaml';
import { workerFixture } from './daemon.mjs';
import { feature } from './conversation.mjs';

export const sha = bytes => hash('sha256', bytes);
export const note = Buffer.from('Printer settings · A4 ✓\n<img src=missing>\n');
export const pdf = Buffer.from('%PDF-1.6\n1 0 obj\n<< /Type /Catalog /OpenAction 2 0 R >>\nendobj\n'
  + '2 0 obj\n<< /S /JavaScript /JS (app.alert\\(42\\)) >>\nendobj\n%%EOF\n');

function number(value) {
  const part = Buffer.alloc(4);
  part.writeUInt32BE(value);
  return part;
}
export function png(width = 1, height = 1) {
  const chunk = (id, bytes) => {
    const data = Buffer.concat([Buffer.from(id), bytes]);
    return Buffer.concat([number(bytes.length), data, number(crc32(data))]);
  };
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', Buffer.concat([number(width), number(height), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(Buffer.from([0, 12, 144, 96]))), chunk('IEND', Buffer.alloc(0))]);
}

// This structural fixture exercises the MP4 container checks. The browser case records playable video.
export const box = (id, data) => Buffer.concat([number(8 + data.length), Buffer.from(id), data]);
export const mp4 = Buffer.concat([box('ftyp', Buffer.from('isom0000mp42isom')), box('moov', box('trak', number(0))),
  box('mdat', Buffer.from('media payload'))]);

export function attachmentLab(t, overrides) {
  const lab = workerFixture(t);
  const { id, route } = feature(lab);
  const config = join(lab.knowledge, 'project.yaml');
  if (overrides) writeFileSync(config, stringify({ ...parse(readFileSync(config, 'utf8')), artifacts: overrides }));
  const manifest = join(lab.knowledge, 'artifacts', 'manifest.yaml');
  const data = () => parse(readFileSync(manifest, 'utf8'));
  const source = (ext, bytes, label = 'private name') => {
    const path = join(lab.root, label + '.' + ext);
    writeFileSync(path, bytes);
    return path;
  };
  const upload = (path, args = [], status = 0) => lab.invoke(['ticket', 'artifact', id, path, '--offline', ...args], status);
  const list = (ticket = id) => lab.invoke(['artifact', 'list', '--ticket', ticket, '--offline']).artifacts;
  const output = join(lab.root, 'saved.txt');
  const read = (artifact, status = 0, ticket = id, dest = output) =>
    lab.invoke(['artifact', 'read', artifact, '--ticket', ticket, '--output', dest, '--offline'], status);
  const message = () => lab.invoke(['ticket', 'thread', id, '--offline']).messages;
  const dir = join(lab.home, 'artifacts');
  const payloads = () => readdirSync(dir, { recursive: true }).filter(x => x.includes('payload.')).map(x => join(dir, x));
  return { ...lab, id, route, manifest, data, source, upload, output, list, read, message, dir, payloads, key: randomUUID() };
}
