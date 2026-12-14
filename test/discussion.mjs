import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { connectViewer, message } from './conversation.mjs';
import { runnerLab } from './runner.mjs';

export const linux = { skip: process.platform !== 'linux' || !existsSync('/usr/bin/bwrap') };

export async function waiting(read, predicate, timeout = 12000) {
  const end = Date.now() + timeout;
  do {
    const snapshot = await read();
    if (predicate(snapshot)) return snapshot;
    await delay(35);
  } while (Date.now() < end);
  throw Error('Expected discussion state was not reached');
}

export async function discussionLab(t, mode = 'good') {
  const lab = runnerLab(t, mode);
  const route = '/v1/tickets/' + lab.id + '/messages';
  const discuss = (grant, status = 0) => lab.invoke(
    ['ticket', 'discuss', lab.id, ...(grant ? ['--authorize', grant] : [])], status);
  const recover = (grant, status = 0) => lab.invoke(
    ['ticket', 'recover', lab.id, ...(grant ? ['--authorize', grant] : [])], status);
  const start = () => discuss(discuss().revision);
  // Recreate a pre-upgrade provider decision without changing the saved messages.
  function legacy() {
    const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
    try {
      const row = db.prepare("SELECT revision, result FROM action_runs WHERE json_extract(result,'$.discussion.visit') IS NOT NULL ORDER BY rowid DESC LIMIT 1").get();
      const saved = JSON.parse(row.result);
      assert.equal(saved.status, 'completed');
      delete saved.discussion.authorization;
      Object.assign(saved.discussion, { limit: 1, remaining: 0 });
      db.prepare('UPDATE action_runs SET result=? WHERE revision=?').run(JSON.stringify(saved), row.revision);
    } finally { db.close(); }
  }
  const inputs = () => {
    const file = join(lab.home, 'providers/codex/fixture-inputs.ndjson');
    return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').map(line => JSON.parse(line)) : [];
  };
  let daemon, viewer;
  const connect = async () => {
    daemon = await lab.start(['--offline']);
    viewer = await connectViewer(lab, daemon);
  };
  const disconnect = async () => {
    lab.invoke(['stop']);
    await daemon.closed;
  };
  await connect();
  const read = async () => {
    const response = await viewer(route);
    assert.equal(response.status, 200);
    return response.json();
  };
  const post = data => viewer(route, data);
  const note = async text => {
    const response = await post(message({ text }, (await read()).revision));
    assert.equal(response.status, 201);
    return response.json();
  };
  const answer = (snapshot, text, patch = {}) => {
    const q = snapshot.pending_question;
    return message({ kind: 'answer', reply_to: q.id, visit_id: q.visit_id, context_id: q.context_id,
      question_revision: q.question_revision, text, ...patch }, snapshot.revision);
  };
  const question = after => waiting(read, s => s.pending_question && s.pending_question.id !== after);
  const submit = async (snapshot, text) => {
    const response = await post(answer(snapshot, text));
    assert.equal(response.status, 201);
    return response.json();
  };
  return { ...lab, discuss, recover, start, legacy, inputs, connection: () => daemon, read, post, note, answer, question, submit, disconnect, connect,
    viewer: (...args) => viewer(...args) };
}
