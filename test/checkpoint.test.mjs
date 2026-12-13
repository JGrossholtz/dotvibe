import test from 'node:test';
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { parse } from 'yaml';
import { discussionLab, linux, waiting } from './discussion.mjs';
import { linkSpec } from './pins.mjs';

const checksum = facts => hash('sha256', JSON.stringify(facts));

test('DV-213 · checkpoint each provider pause with public facts and no private conversation', linux, async t => {
  const lab = await discussionLab(t);
  linkSpec(lab);
  writeFileSync(join(lab.workspace.path, 'draft.txt'), 'private-workspace-bytes');
  const note = await lab.note('private-ticket-note');
  const first = lab.start();
  const waitingForOwner = await lab.question();
  const q = waitingForOwner.pending_question;
  const handoff = waitingForOwner.messages.at(-1);
  assert.equal(handoff.kind, 'handoff');
  assert.equal(handoff.run_id, first.run_id);
  assert.equal(handoff.author, 'worker:' + first.worker);
  assert.equal(handoff.reply_to, q.id);
  assert.equal(handoff.visit_id, q.visit_id);
  assert.equal(handoff.context_id, q.context_id);
  const facts = handoff.checkpoint;
  assert.equal(facts.goal, 'Choose a paper size');
  assert.equal(facts.source_run, first.run_id);
  assert.equal(facts.repository, 'button-lab');
  assert.equal(facts.base_revision, lab.workspace.base);
  assert.equal(facts.candidate_revision, lab.workspace.base);
  assert.match(facts.knowledge_revision, /^[a-f0-9]{64}$/);
  assert.equal(facts.workspace_state, 'dirty');
  assert.deepEqual(facts.changed_files, ['draft.txt']);
  assert.deepEqual(facts.requirements, first.requirements);
  assert.deepEqual(facts.requirements.map(r => [r.id, r.revision]), [['REQ-PAPER-001', 2], ['DV-PRINT-01', 2]]);
  assert.deepEqual(facts.open_questions, [q.id]);
  assert.deepEqual(facts.accepted_decisions, []);
  assert.deepEqual(facts.results, []);
  assert.deepEqual(facts.evidence, []);
  assert.equal(facts.next_action, 'answer_question');
  const receipt = lab.runs()[0].discussion;
  assert.deepEqual(receipt.checkpoint, { id: handoff.id, sha256: checksum(facts) });
  const md = readFileSync(join(lab.knowledge, 'tickets', lab.id, 'messages', handoff.id + '.md'), 'utf8');
  assert.deepEqual(parse(md.split(/^---\n/m)[1]).checkpoint, facts);
  assert.doesNotMatch(md, /private-workspace|private-ticket|private-thread|private-turn|\/tmp\/|auth\.json/);
  assert.ok(!md.includes(lab.root));
  await lab.disconnect();
  await lab.connect();
  assert.deepEqual((await lab.read()).messages.at(-1), handoff);
  const answer = await lab.submit(waitingForOwner, 'Letter');
  const next = await lab.question(q.id);
  const saved = next.messages.at(-1);
  assert.equal(saved.kind, 'handoff');
  assert.deepEqual(saved.checkpoint.accepted_decisions, [{ question: q.id, answer: answer.id }]);
  assert.deepEqual(saved.checkpoint.open_questions, [next.pending_question.id]);
  assert.deepEqual(lab.inputs().map(i => i.changes.map(m => m.id)), [[note.id], [answer.id]]);
  assert.equal(saved.checkpoint.approval, undefined);
  await lab.disconnect();
});

test('DV-213 · a rejected handoff transaction leaves the pause unconfirmed and no orphan response', linux, async t => {
  const lab = await discussionLab(t);
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  db.exec(`CREATE TRIGGER reject_handoff BEFORE INSERT ON messages
    WHEN json_extract(NEW.body, '$.kind') = 'handoff' BEGIN SELECT RAISE(ABORT, 'disk full'); END`);
  lab.start();
  const [failed] = await waiting(lab.runs, r => r[0]?.finished_at);
  assert.equal(failed.status, 'failed');
  assert.equal(failed.reason, 'checkpointPending');
  assert.equal(failed.discussion.acknowledged_seq, undefined);
  assert.equal(failed.discussion.checkpoint, undefined);
  const snapshot = await lab.read();
  assert.equal(snapshot.pending_question, null);
  assert.deepEqual(snapshot.messages, []);
  assert.equal(db.prepare('SELECT count(*) n FROM native_sessions').get().n, 0);
  assert.equal(lab.inputs().length, 1);
  db.close();
  await lab.disconnect();
});

test('DV-213 · importing another author label cannot turn a note into an accepted decision', linux, async t => {
  const lab = await discussionLab(t);
  const snapshot = await lab.read();
  await lab.note('Local preface');
  const folder = join(lab.knowledge, 'tickets', lab.id, 'messages');
  const imported = (id, kind, parent) => writeFileSync(join(folder, id + '.md'), [
    '---', 'id: ' + id, 'ticket: ' + lab.id, 'kind: ' + kind, 'stage: spec', 'author: local:owner',
    'at: "' + new Date().toISOString() + '"', 'visit_id: ' + snapshot.visit_id, 'context_id: ' + snapshot.context_id,
    ...(parent ? ['reply_to: ' + parent] : []), '---', '', 'A copied message.'].join('\n'));
  imported('msg-import-question', 'question');
  imported('msg-import-answer', 'answer', 'msg-import-question');
  lab.start(1);
  const first = await lab.question();
  assert.ok(first.messages.some(m => m.id === 'msg-import-answer'));
  assert.deepEqual(first.messages.at(-1).checkpoint.accepted_decisions, []);
  await lab.disconnect();
});
