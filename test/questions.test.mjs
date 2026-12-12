import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { workerFixture } from './daemon.mjs';
import { connectViewer, feature, message } from './conversation.mjs';

const answer = (question, text) => ({
  kind: 'answer', text, reply_to: question.id, visit_id: question.visit_id,
  context_id: question.context_id, question_revision: question.question_revision
});

test('DV-226 · an explicit question blocks Spec, a plain comment queues nothing and one reply wins', async t => {
  const lab = workerFixture(t);
  const { id, route } = feature(lab);
  const ask = ['ticket', 'question', id, '--text', 'Choose the default format.', '--suggestion', 'A4',
    '--suggestion', 'Letter', '--request-id', randomUUID()];
  const worker = await lab.start(['--offline']);
  assert.equal(lab.invoke(ask, 1).code, 'questionUnavailable');
  lab.invoke(['ticket', 'open', id]);
  const before = lab.git('show-ref');
  const viewer = await connectViewer(lab, worker);
  const original = await (await viewer(route)).json();
  assert.equal((await viewer(route, message({ kind: 'question', text: 'Forged.' }, original.revision))).status, 409);
  lab.invoke(['ticket', 'comment', id, '--text', 'Not blocking?']);
  assert.equal(lab.invoke(['ticket', 'show', id]).status, 'awaiting_review');
  const question = lab.invoke(ask);
  assert.deepEqual(lab.invoke(ask), question);
  assert.equal(question.kind, 'question');
  assert.match(question.visit_id, /^visit-/);
  assert.match(question.context_id, /^ctx-/);
  assert.equal(question.recipient, 'local:owner');
  assert.deepEqual(question.suggestions, ['A4', 'Letter']);
  const next = await (await viewer(route)).json();
  assert.equal(next.pending_question.id, question.id);
  assert.equal(next.status, 'waiting_input');
  assert.equal(next.queued.length, 0);
  assert.equal(lab.invoke(['ticket', 'show', id]).pending_question.id, question.id);
  const posted = await viewer(route, message({ text: 'A separate detail' }, next.revision));
  assert.equal(posted.status, 201);
  const note = await (await viewer(route)).json();
  assert.deepEqual(note.pending_question, next.pending_question);
  assert.deepEqual(note.queued, []);
  lab.invoke(['stop']);
  await worker.closed;
  const restarted = await lab.start(['--offline']);
  const left = await connectViewer(lab, restarted);
  const right = await connectViewer(lab, restarted);
  const waiting = await (await left(route)).json();
  assert.deepEqual(waiting.pending_question, next.pending_question);
  const body = answer(question, 'Use Letter.');
  for (const mismatch of [{ visit_id: 'visit-old' }, { context_id: 'ctx-old' }, { reply_to: 'msg-wrong' }, { question_revision: 0 }]) {
    assert.equal((await left(route, message({ ...body, ...mismatch }, waiting.revision))).status, 409);
  }
  assert.equal((await restarted.request(route, message(body, waiting.revision))).status, 409);
  const attempts = [message(body, waiting.revision), message({ ...body, text: 'A4' }, waiting.revision)];
  const results = await Promise.all([left(route, attempts[0]), right(route, attempts[1])]);
  assert.deepEqual(results.map(r => r.status).sort(), [201, 409]);
  const index = results.findIndex(r => r.status === 201);
  const saved = await results[index].json();
  assert.equal(saved.reply_to, question.id);
  assert.equal(saved.visit_id, question.visit_id);
  assert.deepEqual(await (await left(route, attempts[index])).json(), saved);
  const done = await (await right(route)).json();
  assert.equal(done.pending_question, null);
  assert.deepEqual(done.queued, [saved.id]);
  assert.equal(done.status, 'queued');
  assert.deepEqual(done.messages.map(m => m.sequence), [1, 2, 3, 4]);
  const card = lab.invoke(['ticket', 'show', id]);
  assert.equal(card.stage, 'spec');
  assert.equal(card.status, 'queued');
  assert.equal(lab.git('show-ref'), before);
  const source = readFileSync(join(lab.knowledge, 'tickets', id, 'messages', saved.id + '.md'), 'utf8');
  assert.ok(source.includes(question.id) && source.includes(saved.text));
  lab.invoke(['stop']);
  await restarted.closed;
});

test('MT-CHAT-001 · keep one visit and three answer links across explicit CLI follow-ups', async t => {
  const lab = workerFixture(t);
  const { id, route } = feature(lab);
  lab.invoke(['ticket', 'open', id]);
  const worker = await lab.start(['--offline']);
  const viewer = await connectViewer(lab, worker);
  let previous;
  let first;
  for (const title of ['Paper size?', 'Orientation?', 'Margins?']) {
    const ask = ['ticket', 'question', id, '--text', title];
    if (previous) {
      assert.equal(lab.invoke(ask, 1).code, 'questionUnavailable');
      ask.push('--after', previous.id);
    }
    const question = lab.invoke(ask);
    first ??= question;
    assert.equal(question.visit_id, first.visit_id);
    assert.equal(question.context_id, first.context_id);
    const snapshot = await (await viewer(route)).json();
    assert.deepEqual(snapshot.queued, []);
    const response = await viewer(route, message(answer(question, 'Use defaults.'), snapshot.revision));
    assert.equal(response.status, 201);
    previous = await response.json();
    assert.equal(previous.reply_to, question.id);
  }
  const { messages, queued } = await (await viewer(route)).json();
  assert.equal(messages.length, 6);
  assert.deepEqual(queued, [previous.id]);
  assert.equal(lab.invoke(['ticket', 'show', id]).stage, 'spec');
  lab.invoke(['stop']);
  await worker.closed;
});

test('DV-226 · an edited decision cannot redirect a reply or disagree with the immutable question', async t => {
  const { writeFileSync } = await import('node:fs');
  const lab = workerFixture(t);
  const { id, route } = feature(lab);
  lab.invoke(['ticket', 'open', id]);
  const worker = await lab.start(['--offline']);
  const question = lab.invoke(['ticket', 'question', id, '--text', 'Use A4?']);
  const path = join(lab.knowledge, 'tickets', id, 'ticket.md');
  const original = readFileSync(path, 'utf8');
  const viewer = await connectViewer(lab, worker);
  for (const [from, to] of [[question.id, 'msg-elsewhere'], ['Use A4?', 'Other request?'], ['waiting_input', 'queued']]) {
    const changed = original.replace(from, to);
    assert.notEqual(changed, original);
    writeFileSync(path, changed);
    const updated = await (await viewer('/v1/board')).json();
    const card = updated.tickets.find(t => t.id === id);
    const post = message(answer({ ...question, id: card.pending_question.id }, 'Yes'), card.revision);
    const response = await viewer(route, post);
    assert.equal(response.status, 409);
    assert.equal((await response.json()).code, 'threadConflict');
    assert.equal(readFileSync(path, 'utf8'), changed);
  }
  writeFileSync(path, original);
  const reloaded = await (await viewer(route)).json();
  assert.deepEqual(reloaded.messages, [question]);
  assert.deepEqual(reloaded.queued, []);
  lab.invoke(['stop']);
  await worker.closed;
});
