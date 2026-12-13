import assert from 'node:assert/strict';
import { message } from './conversation.mjs';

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
