import assert from 'node:assert/strict';
import { message } from './conversation.mjs';
import { discussionLab, waiting } from './discussion.mjs';

export async function correct(lab, target, text) {
  const view = await lab.read();
  const data = message({ text, corrects: target.id }, view.revision);
  const response = await lab.post(data);
  assert.equal(response.status, 201);
  const record = await response.json();
  assert.equal(record.kind, 'correction');
  assert.equal(record.reply_to, target.id);
  assert.equal(record.corrects, target.id);
  assert.deepEqual(await (await lab.post(data)).json(), record);
  return record;
}

export async function paper(t, mode = 'draft') {
  const lab = await discussionLab(t, mode);
  const revise = (grant, status = 0) => lab.invoke(
    ['ticket', 'revise', lab.id, '--turns', '1', ...(grant ? ['--authorize', grant] : [])], status);
  const finished = () => waiting(lab.read, s => s.status === 'awaiting_review' && s.messages.at(-2)?.kind === 'proposal');
  const first = lab.start(2);
  const question = await lab.question();
  const answer = await lab.submit(question, 'Letter');
  const second = await lab.question(question.pending_question.id);
  return { lab, revise, finished, first, question, answer, second };
}

export async function inspectSpec(lab) {
  const response = await lab.viewer('/v1/tickets/' + lab.id + '/specification');
  assert.equal(response.status, 200);
  return response.json();
}

export async function proposed(t, mode) {
  const fixture = await paper(t, mode);
  const { lab, second, finished } = fixture;
  const reply = await lab.submit(second, 'Landscape');
  await waiting(lab.read, s => s.continuation_error === 'turnLimit');
  lab.discuss(1, lab.discuss(1).revision);
  const draft = (await finished()).messages.at(-2);
  return { ...fixture, draft, reply };
}
