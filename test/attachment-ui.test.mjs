import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { attachmentLab, note, pdf, png, sha } from './attachments.mjs';
import { browserLab, browserOptions } from './browser.mjs';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const modal = (page, name = 'Attachment details') => page.getByRole('dialog', { name, exact: true });
const inspect = (page, index) => button(page, 'Inspect attachment #' + index);

async function open(lab, browser, width = 1280) {
  const page = await browser.newPage({ viewport: { width, height: 850 } });
  page.setDefaultTimeout(7500);
  const traffic = [], errors = [], downloads = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('popup', () => errors.push('Unexpected viewer'));
  page.on('dialog', d => { errors.push(d.type()); void d.dismiss(); });
  page.on('download', d => downloads.push(d.suggestedFilename()));
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.protocol === 'blob:') return;
    if (url.hostname !== '127.0.0.1') errors.push(url.hostname);
    if (url.pathname.includes('/artifacts')) traffic.push([request.method(), url.pathname, url.search]);
  });
  await page.goto(lab.invoke(['view']).url);
  await page.getByRole('button', { name: /Choose a paper size/ }).click();
  await page.getByRole('log').waitFor();
  return { page, errors, downloads, uploads: () => traffic.filter(e => e[0] === 'POST'),
    reads: () => traffic.filter(e => e[1].endsWith('/content')) };
}

async function choose(page, ext, mimeType, buffer) {
  await page.getByRole('button', { name: 'Attach file', exact: true, disabled: false }).press('Enter');
  const dialog = modal(page, 'Attach a file');
  const input = dialog.getByLabel('Local file', { exact: true });
  await input.setInputFiles({ name: 'private name.' + ext, mimeType, buffer });
  return dialog;
}

async function fits(dialog) {
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
}

test('AG-211 · wait for the first thread snapshot before opening the file chooser by keyboard', browserOptions, async t => {
  const lab = attachmentLab(t);
  await lab.start(['--offline']);
  const { browser } = await browserLab(t, 'AG-211');
  const page = await browser.newPage();
  page.setDefaultTimeout(7500);
  const stream = /\/v1\/tickets\/[^/]+\/events\?after=0$/;
  const first = Promise.withResolvers();
  await page.route(stream, async route => { await first.promise; await route.continue(); }, { times: 1 });
  await page.goto(lab.invoke(['view']).url);
  const requested = page.waitForRequest(stream);
  await page.getByRole('button', { name: /Choose a paper size/ }).click();
  await requested;
  assert.ok(await button(page, 'Attach file').isDisabled());
  const opening = choose(page, 'png', 'image/png', png());
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  first.resolve();
  const dialog = await opening;
  assert.equal(await dialog.isVisible(), true);
  await page.keyboard.press('Escape');
  await page.getByRole('log').waitFor();
  assert.deepEqual(lab.invoke(['artifact', 'list', '--ticket', lab.id]).artifacts, []);
});

test('AT-04 · attach to a pending question across two viewers without losing the answer or the comment', browserOptions, async t => {
  const lab = attachmentLab(t);
  lab.invoke(['ticket', 'open', lab.id]);
  await lab.start(['--offline']);
  const question = lab.invoke(['ticket', 'question', lab.id, '--text', 'Which output?', '--suggestion', 'Paper']);
  const { browser, snapshot } = await browserLab(t, 'AG-211');
  const left = await open(lab, browser);
  const right = await open(lab, browser, 360);
  const { page } = left;
  const comment = page.getByLabel('Add a comment');
  await comment.fill('Keep this comment');
  await right.page.getByLabel('Answer question').fill('Use A4.');
  const dialog = await choose(page, 'txt', 'text/plain', note);
  await dialog.getByLabel('Link to message').selectOption(question.id);
  await dialog.getByText('Keep for 7 days').waitFor();
  assert.match(await dialog.innerText(), /Up to 16 MiB/);
  assert.equal(left.uploads().length, 0);
  await snapshot(page, 'attach-file');
  await button(dialog, 'Attach').click();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await comment.inputValue(), 'Keep this comment');
  for (const viewer of [left, right]) {
    const log = viewer.page.getByRole('log');
    await inspect(viewer.page, 2).waitFor();
    assert.equal(await log.locator('article').count(), 2);
    assert.equal(await log.locator('article').last().getByRole('link', { name: 'Original' }).getAttribute('href'), '#' + question.id);
    assert.doesNotMatch(await log.innerText(), /private name|Printer settings/);
    assert.equal(viewer.reads().length, 0);
    assert.deepEqual(viewer.downloads, []);
  }
  assert.equal(left.uploads().length, 1);
  assert.deepEqual(lab.invoke(['ticket', 'thread', lab.id]).queued, []);
  await inspect(right.page, 2).press('Enter');
  const preview = modal(right.page);
  await preview.locator('pre').waitFor();
  assert.equal(await preview.locator('pre').textContent(), note.toString());
  assert.equal(await preview.locator('img,iframe,object,embed').count(), 0);
  await preview.getByText(sha(note), { exact: true }).waitFor();
  await fits(preview);
  await snapshot(right.page, 'attachment-text-phone');
  await right.page.keyboard.press('Escape');
  assert.equal(await right.page.getByLabel('Answer question').inputValue(), 'Use A4.');
  await button(right.page, 'Send answer').click();
  await page.getByRole('log').getByText('Use A4.').waitFor();
  const after = lab.invoke(['ticket', 'thread', lab.id]);
  assert.equal(after.messages[2].reply_to, question.id);
  assert.deepEqual(after.queued, [after.messages[2].id]);
  assert.equal(await comment.inputValue(), 'Keep this comment');
  assert.deepEqual([...left.errors, ...right.errors], []);
});

test('AT-13 · show a PDF warning and verify a deliberate download without opening the document', browserOptions, async t => {
  const lab = attachmentLab(t, { max_file_bytes: 4096 });
  const item = lab.upload(lab.source('pdf', pdf));
  await lab.start(['--offline']);
  // Snap Chromium uses a separate temporary namespace. Both processes must see the downloaded bytes.
  const downloadsPath = mkdtempSync(join(homedir(), 'dotvibe-test-downloads-'));
  t.after(() => rmSync(downloadsPath, { recursive: true, force: true }));
  const { browser, snapshot } = await browserLab(t, 'AG-211', downloadsPath);
  const viewer = await open(lab, browser, 360);
  const { page, downloads, reads } = viewer;
  await inspect(page, 1).getByText(/PDF/).waitFor();
  await inspect(page, 1).scrollIntoViewIfNeeded();
  await snapshot(page, 'attachment-link-phone');
  assert.ok(await inspect(page, 1).getByText('Inspect').evaluate(el => el.clientHeight <= parseFloat(getComputedStyle(el).lineHeight) + 1));
  await inspect(page, 1).click();
  const preview = modal(page);
  await preview.getByText(/PDFs may contain active content/).waitFor();
  assert.equal(await preview.locator('iframe,img,video,embed,object,a').count(), 0);
  await preview.getByText(item.sha256, { exact: true }).waitFor();
  await fits(preview);
  await snapshot(page, 'attachment-document-phone');
  assert.deepEqual(reads(), []);
  assert.deepEqual(downloads, []);
  const saved = page.waitForEvent('download');
  await button(preview, 'Download copy').click();
  const file = await saved;
  assert.equal(file.suggestedFilename(), item.name);
  assert.deepEqual(readFileSync(await file.path()), pdf);
  assert.match(reads()[0][2], /&download=1/);
  const [copy] = lab.payloads();
  writeFileSync(copy, Buffer.alloc(pdf.length, 'y'));
  await button(preview, 'Download copy').click();
  await preview.getByRole('alert').filter({ hasText: /failed verification/ }).waitFor();
  assert.equal(downloads.length, 1);
  await page.keyboard.press('Escape');
  rmSync(copy);
  await inspect(page, 1).click();
  await preview.getByText(/stored copy is missing/).waitFor();
  assert.equal(await button(preview, 'Download copy').count(), 0);
  await page.keyboard.press('Escape');
  for (const [ext, mime, bytes, expected] of [['svg', 'image/svg+xml', Buffer.from('<svg></svg>'), /UTF-8 TXT/],
    ['txt', 'text/plain', Buffer.alloc(4097, 'a'), /size limit/]]) {
    const dialog = await choose(page, ext, mime, bytes);
    await dialog.getByRole('alert').filter({ hasText: expected }).waitFor();
    assert.ok(await button(dialog, 'Attach').isDisabled());
    await fits(dialog);
    await button(dialog, 'Cancel').click();
  }
  assert.equal(viewer.uploads().length, 0);
  assert.equal(lab.data().artifacts.length, 1);
  assert.deepEqual(viewer.errors, []);
});

async function clip(page) {
  return Buffer.from(await page.evaluate(async () => {
    const mimeType = ['video/mp4;codecs=vp9', 'video/mp4;codecs=avc1.42E01E', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t));
    if (!mimeType) throw new Error('This browser needs an MP4 recorder for the video fixture.');
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    const stream = canvas.captureStream(10);
    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks = [];
    recorder.ondataavailable = event => chunks.push(event.data);
    const done = new Promise(resolve => { recorder.onstop = resolve; });
    recorder.start();
    for (let frame = 0; frame < 8; frame++) {
      context.fillStyle = '#d7e8e2';
      context.fillRect(0, 0, 96, 64);
      context.fillStyle = '#196e57';
      context.fillRect(14 + 7 * frame, 21, 21, 21);
      await new Promise(resolve => setTimeout(resolve, 110));
    }
    recorder.stop();
    await done;
    stream.getTracks().forEach(track => track.stop());
    return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()));
  }));
}

test('AG-211 · zoom a verified static PNG and seek in a real MP4 through local blob URLs', browserOptions, async t => {
  const lab = attachmentLab(t);
  await lab.start(['--offline']);
  const { browser, snapshot } = await browserLab(t, 'AG-211');
  const { page, reads, errors } = await open(lab, browser);
  await page.evaluate(() => {
    const revoke = URL.revokeObjectURL;
    window.revoked = [];
    URL.revokeObjectURL = url => { window.revoked.push(url); revoke.call(URL, url); };
  });
  const image = await choose(page, 'png', 'image/png', png());
  await button(image, 'Attach').click();
  await inspect(page, 1).click();
  const dialog = modal(page);
  const img = dialog.locator('img');
  await img.waitFor();
  await page.waitForFunction(() => document.querySelector('dialog img')?.naturalWidth === 1);
  const before = (await img.boundingBox()).width;
  await button(dialog, 'Zoom in').click();
  assert.ok((await img.boundingBox()).width > before);
  await button(dialog, 'Zoom out').click();
  const blob = await img.getAttribute('src');
  assert.match(blob, /^blob:/);
  await page.keyboard.press('Escape');
  await page.waitForFunction(url => window.revoked.includes(url), blob);
  const movie = await clip(page);
  const video = await choose(page, 'mp4', 'video/mp4', movie);
  await button(video, 'Attach').click();
  await video.waitFor({ state: 'hidden' });
  assert.equal(reads().length, 1);
  await inspect(page, 2).click();
  await dialog.locator('video').waitFor();
  await page.waitForFunction(() => document.querySelector('video')?.readyState >= 1);
  const result = await dialog.locator('video').evaluate(async el => {
    const stopped = el.paused;
    await el.play();
    el.pause();
    const done = new Promise(resolve => el.addEventListener('seeked', resolve, { once: true }));
    el.currentTime = 0.25;
    await done;
    return { stopped, position: el.currentTime, controls: el.controls, width: el.videoWidth };
  });
  assert.ok(result.stopped && result.controls);
  assert.equal(result.width, 96);
  assert.equal(result.position, 0.25);
  await snapshot(page, 'attachment-video');
  assert.deepEqual(lab.data().artifacts.map(a => a.sha256), [sha(png()), sha(movie)]);
  assert.deepEqual(errors, []);
});

test('DV-211 · reject altered response bytes in the viewer and end an open preview at its deadline', browserOptions, async t => {
  const lab = attachmentLab(t);
  const item = lab.upload(lab.source('txt', note));
  await lab.start(['--offline']);
  const { browser } = await browserLab(t, 'AG-211');
  const { page, errors } = await open(lab, browser);
  const path = '**/v1/artifacts/*/content?ticket=*';
  await page.route(path, async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: Buffer.alloc(note.length, 'x') });
  });
  const preview = modal(page);
  await inspect(page, 1).click();
  await preview.getByRole('alert').filter({ hasText: /SHA-256/ }).waitFor();
  assert.equal(await preview.locator('pre').count(), 0);
  await page.keyboard.press('Escape');
  await page.unroute(path);
  const deadline = Date.parse(item.expires_at);
  await page.clock.install({ time: deadline - 60000 });
  await inspect(page, 1).click();
  await preview.locator('pre').waitFor();
  await page.clock.fastForward(61000);
  await preview.getByRole('alert').filter({ hasText: /expired/ }).waitFor();
  assert.equal(await preview.locator('pre').count(), 0);
  assert.equal(await button(preview, 'Download copy').count(), 0);
  assert.deepEqual(errors, []);
});

test('DV-211 · inspect only the exact expiring attachment selected from My decisions', browserOptions, async t => {
  const lab = attachmentLab(t, { retention_days: { attachment: 1 } });
  const comment = lab.invoke(['ticket', 'comment', lab.id, '--text', 'Two versions', '--offline']);
  const add = text => lab.upload(lab.source('txt', Buffer.from(text)), ['--message', comment.id]);
  const first = add('First draft');
  const second = add('Second draft');
  await lab.start(['--offline']);
  const { browser } = await browserLab(t, 'AG-211');
  const { page, reads, errors } = await open(lab, browser);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 380, height: 812 });
  await button(page, 'My decisions').click();
  await page.getByRole('button', { name: new RegExp('Expiring evidence.*' + second.id) }).click();
  await page.locator('.ticket-context').waitFor({ state: 'visible' });
  await page.locator('.inbox-proof').getByText(second.id).waitFor();
  assert.equal(reads().length, 0);
  await button(page, 'Inspect expiring file').click();
  const preview = modal(page);
  await preview.getByText(second.id, { exact: true }).waitFor();
  assert.equal(await preview.locator('pre').textContent(), 'Second draft');
  assert.equal(reads().length, 1);
  assert.ok(reads()[0][1].includes(second.id));
  assert.ok(!reads()[0][1].includes(first.id));
  await page.keyboard.press('Escape');
  await page.locator('.ticket-context').getByText('View attachments').click();
  await inspect(page.locator('.ticket-context'), 2).click();
  await preview.getByText(first.id, { exact: true }).waitFor();
  assert.equal(await preview.locator('pre').textContent(), 'First draft');
  assert.deepEqual(errors, []);
});
