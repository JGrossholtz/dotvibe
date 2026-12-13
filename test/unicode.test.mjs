import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { workerFixture } from './daemon.mjs';
import { feature } from './conversation.mjs';
import { cli, command } from './helpers.mjs';

test('MT-I18N-003 · preserve multilingual comments byte for byte across Markdown export and a second checkout format', t => {
  const lab = workerFixture(t);
  const title = 'Café · Cafe\u0301 · 東京 · مرحبًا · 📐';
  const task = feature(lab, title);
  const body = '\n  ' + title + '\r\nПривет\r$& {count}\n\n---\n  ';
  const saved = lab.invoke(['ticket', 'comment', task.id, '--text', body, '--offline']);
  assert.deepEqual(Buffer.from(saved.text), Buffer.from(body));
  assert.equal(lab.invoke(['ticket', 'show', task.id]).title, title);
  const markdown = join(lab.knowledge, 'tickets', task.id, 'messages', saved.id + '.md');
  const bytes = readFileSync(markdown, 'utf8');
  assert.ok(bytes.includes(title));
  assert.ok(!bytes.includes('\r'), 'Portable Markdown uses LF');
  writeFileSync(markdown, bytes.replaceAll('\n', '\r\n'));
  const load = (home, status = 0) => {
    const result = command(lab.repo, process.execPath, [cli, 'ticket', 'thread', task.id,
      '--home', join(lab.root, home), '--offline', '--json'], status);
    return JSON.parse(result.stdout || result.stderr.split('\n').find(line => line.startsWith('{')));
  };
  assert.deepEqual(load('other-worker').messages, [saved]);
  assert.deepEqual(load('worker').messages, [saved]);
  writeFileSync(markdown, bytes.replace('Привет', 'Привет\nextra line'));
  assert.equal(load('fresh-worker', 1).code, 'threadConflict');
});
