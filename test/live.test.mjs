import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { workerFixture } from './daemon.mjs';
import { connectViewer, feature, message } from './conversation.mjs';
import { browserLab, browserOptions } from './browser.mjs';

async function stream(request, route) {
  const controller = new AbortController();
  const response = await request(route, { signal: controller.signal });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/event-stream/);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  async function next() {
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      while (true) {
        const boundary = buffer.indexOf('\n\n');
        if (boundary < 0) {
          const chunk = await reader.read();
          assert.ok(!chunk.done);
          buffer += chunk.value;
        } else {
          const frame = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const data = frame.split('\n').find(line => line.startsWith('data:'));
          if (data) return JSON.parse(data.slice(5));
        }
      }
    } finally { clearTimeout(timeout); }
  }
  return { next, close: () => controller.abort() };
}

test('DV-226 · authenticate subscriptions, isolate tickets and recover from a cursor without duplicate writes', async t => {
  const lab = workerFixture(t);
  const { id, route } = feature(lab);
  const other = feature(lab, 'Private to another timeline');
  const daemon = await lab.start(['--offline']);
  const request = await connectViewer(lab, daemon);
  const url = '/v1/tickets/' + id + '/events';
  assert.equal((await fetch(daemon.status.url + url)).status, 403);
  const feed = await stream(request, url + '?after=0');
  const initial = await feed.next();
  assert.equal(initial.type, 'snapshot');
  assert.deepEqual(initial.thread.messages, []);
  lab.invoke(['ticket', 'comment', other.id, '--text', 'Other thread']);
  const post = message({ text: 'Once' }, initial.thread.revision);
  const saved = await (await request(route, post)).json();
  assert.deepEqual((await feed.next()).message, saved);
  assert.deepEqual(await (await request(route, post)).json(), saved);
  const second = lab.invoke(['ticket', 'comment', id, '--text', 'Twice']);
  assert.deepEqual((await feed.next()).message, second);
  feed.close();
  const third = lab.invoke(['ticket', 'comment', id, '--text', 'Offline']);
  const resumed = await stream(request, url + '?after=2');
  const replay = await resumed.next();
  assert.equal(replay.type, 'snapshot');
  assert.deepEqual(replay.thread.messages, [saved, second, third]);
  resumed.close();
  lab.invoke(['stop']);
  await daemon.closed;
});

// End timing in the observer process using the same system monotonic clock as the daemon.
// The callback follows a rendered frame in the second page and includes the browser IPC overhead.
async function observe(page) {
  const waiting = new Map();
  await page.exposeFunction('savedFrame', (sequence, text) => {
    const at = process.hrtime.bigint();
    waiting.get(sequence)?.({ at, text });
  });
  await page.evaluate(() => {
    const log = document.querySelector('[role=log]');
    new MutationObserver(() => {
      const row = log.querySelector('article:last-of-type');
      if (!row) return;
      const sequence = Number(row.dataset.sequence);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const bounds = row.getBoundingClientRect();
        const container = log.getBoundingClientRect();
        if (bounds.top < Math.min(innerHeight, container.bottom) && bounds.bottom > Math.max(0, container.top)) {
          window.savedFrame(sequence, row.querySelector('.message p').textContent);
        }
      }));
    }).observe(log, { childList: true });
  });
  return sequence => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Missing saved frame ' + sequence)), 5000);
    waiting.set(sequence, value => {
      clearTimeout(timer);
      waiting.delete(sequence);
      resolve(value);
    });
  });
}

test('AG-226 · two independent Chromium viewers see one decision and 100 locally saved updates', browserOptions, async t => {
  const lab = workerFixture(t);
  const { id, route } = feature(lab);
  lab.invoke(['ticket', 'open', id]);
  const marker = join(lab.root, 'runner-invoked');
  if (process.platform !== 'win32') {
    for (const name of ['codex', 'claude', 'gh']) {
      writeFileSync(join(lab.root, name), '#!/bin/sh\necho called >> "$RUN_MARKER"\nexit 1\n', { mode: 0o755 });
    }
    const previous = process.env.PATH;
    process.env.RUN_MARKER = marker;
    process.env.PATH = lab.root + ':' + previous;
    t.after(() => { process.env.PATH = previous; delete process.env.RUN_MARKER; });
  }
  const daemon = await lab.start(['--offline']);
  const { browser, snapshot, run } = await browserLab(t, 'AG-226');
  const pages = await Promise.all([browser.newPage(), browser.newPage()]);
  const [left, right] = pages;
  const title = /Choose a paper size/;
  const card = page => page.getByRole('button', { name: title });
  const button = (page, name) => page.getByRole('button', { name, exact: true });
  const log = page => page.getByRole('log');
  const errors = [];
  for (const page of pages) {
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(lab.invoke(['view']).url);
    await card(page).waitFor();
  }
  const question = lab.invoke(['ticket', 'question', id, '--text', 'Choose a default.', '--suggestion', 'A4', '--suggestion', 'Letter']);
  for (const page of pages) {
    await card(page).getByText('Choose a default.').waitFor();
    assert.equal(await card(page).getAttribute('data-question-id'), question.id);
    await button(page, 'My decisions').click();
    assert.equal(await card(page).getAttribute('data-question-id'), question.id);
    await card(page).click();
    await log(page).getByText(question.text, { exact: true }).waitFor();
    assert.equal(await log(page).locator('article').getAttribute('id'), question.id);
    await page.getByLabel('Answer question').waitFor();
  }
  await snapshot(right, 'question');
  assert.equal(await button(right, 'Post comment').evaluate(b => {
    const bounds = b.getBoundingClientRect();
    const modal = b.closest('dialog').getBoundingClientRect();
    return bounds.bottom <= modal.bottom;
  }), true, 'Both reply and comment actions fit the initial laptop viewport');
  const comment = async text => {
    await left.getByLabel('Add a comment').fill(text);
    await button(left, 'Post comment').click();
  };
  await comment('Please keep the previous margin.');
  await log(right).getByText('Please keep the previous margin.').waitFor();
  const state = () => lab.invoke(['ticket', 'thread', id]);
  const before = state();
  assert.deepEqual(before.queued, []);
  assert.equal(before.pending_question.id, question.id);
  await button(left, 'Letter').click();
  assert.equal(await left.getByLabel('Answer question').inputValue(), 'Letter');
  await left.getByLabel('Answer question').fill('Use Letter in v1.');
  await button(left, 'Send answer').click();
  for (const page of pages) {
    await log(page).getByText('Use Letter in v1.').waitFor();
    await page.getByRole('dialog').getByText('Queued', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Answer question').count(), 0);
  }
  const answered = state();
  assert.equal(answered.messages[2].reply_to, question.id);
  assert.deepEqual(answered.queued, [answered.messages[2].id]);
  const measure = await observe(right);
  const samples = [];
  for (let sequence = 4; sequence <= 103; sequence++) {
    const text = 'Saved update ' + sequence;
    const frame = measure(sequence);
    const response = left.waitForResponse(r => r.url().endsWith(route) && r.request().method() === 'POST');
    const [rendered, received] = await Promise.all([frame, response, comment(text)]);
    assert.equal(received.status(), 201);
    assert.equal(rendered.text, text);
    const start = BigInt(await received.headerValue('x-dotvibe-received-ns'));
    const ms = Number(rendered.at - start) / 1e6;
    assert.ok(ms >= 0);
    samples.push({ sequence, received_ns: String(start), display_ns: String(rendered.at), ms });
  }
  const p95 = samples.map(s => s.ms).sort((a, b) => a - b)[94];
  const after = state();
  assert.ok(!existsSync(marker), 'An unexpected CLI ran during local delivery');
  const report = { samples, p95, git: 'offline', runner_launches: process.platform === 'win32' ? null : 0,
    message_ids: after.messages.map(m => m.id), queued_after_comment: before.queued.length,
    queued_after_answer: answered.queued.length, queued_at_end: after.queued.length, question_id: question.id };
  writeFileSync(join(run, 'timings.json'), JSON.stringify(report, null, 2));
  t.diagnostic('AG-226 · ' + run + '/timings.json · local p95 ' + p95.toFixed(2) + ' ms');
  assert.deepEqual(after.queued, answered.queued);
  assert.equal(lab.invoke(['ticket', 'show', id]).stage, 'spec');
  const expected = after.messages.map(m => m.id);
  assert.equal(new Set(expected).size, 103);
  for (const page of pages) assert.deepEqual(await log(page).locator('article').evaluateAll(rows => rows.map(r => r.id)), expected);
  await snapshot(right, 'updates');
  await right.goto('about:blank');
  await comment('Saved while disconnected.');
  await log(left).getByText('Saved while disconnected.').waitFor();
  await right.goto(daemon.status.url);
  await card(right).click();
  await log(right).getByText('Saved while disconnected.').waitFor();
  assert.deepEqual(await log(right).locator('article').evaluateAll(rows => rows.map(r => r.id)), state().messages.map(m => m.id));
  assert.deepEqual(errors, []);
  assert.ok(p95 < 250, 'Proposed p95 target missed. Observed ' + p95 + ' ms');
  lab.invoke(['stop']);
  await daemon.closed;
});
