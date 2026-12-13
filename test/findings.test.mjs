import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { connectViewer, feature, message } from './conversation.mjs';
import { findingsLab } from './prototype-spec.mjs';
import { selectionLab, file } from './selection.mjs';

test('a finding binds the real trial revision and local edits, even after retry, correction and abandonment', async t => {
  const lab = await selectionLab(t);
  const refs = lab.git('show-ref');
  const args = ['--text', 'A4 fits on one page.', '--request-id', 'print-1'];
  const first = lab.cli('observe', args);
  assert.equal(first.author, 'agent:cli');
  const snapshot = first.finding;
  assert.equal(snapshot.candidate, lab.head);
  assert.equal(snapshot.base, lab.trial.base);
  assert.equal(snapshot.branch, lab.trial.branch);
  assert.equal(snapshot.repository, lab.cli('show').source.repository);
  assert.equal(snapshot.workspace_state, 'clean');
  assert.match(snapshot.workspace_revision, /^[a-f0-9]{64}$/);

  writeFileSync(join(lab.trial.path, 'personal.txt'), 'uncommitted value');
  assert.deepEqual(lab.cli('observe', args), first);
  const second = lab.cli('observe', ['--text', 'Labels overlap at 200%.']);
  assert.equal(second.finding.candidate, lab.head);
  assert.equal(second.finding.workspace_state, 'dirty');
  assert.notEqual(second.finding.workspace_revision, snapshot.workspace_revision);
  const raw = readFileSync(join(dirname(lab.ticket), 'messages', second.id + '.md'), 'utf8');
  assert.match(raw, new RegExp(lab.head));
  assert.doesNotMatch(raw, /uncommitted value|personal\.txt/);
  assert.ok(!raw.includes(lab.root));
  const note = lab.cli('comment', ['--text', 'Check the contrast.']);
  assert.equal(note.finding, undefined);
  const corrected = lab.cli('comment', ['--corrects', first.id, '--text', 'A4 fits at 100%.']);
  assert.deepEqual(corrected.finding, snapshot);
  lab.cli('abandon', ['--reason', 'We have a measurement']);
  await lab.restart();
  assert.deepEqual(lab.cli('thread').messages, [first, second, note, corrected]);
  assert.deepEqual(lab.cli('observe', args), first);
  assert.equal(lab.cli('observe', ['--text', 'Too late'], 1).code, 'trialRequired');
  assert.equal(lab.git('show-ref'), refs);
});

test('the viewer records the current checkout and cannot forge snapshots or inject a finding into a question', async t => {
  const lab = await selectionLab(t);
  const viewer = await connectViewer(lab, lab.daemon());
  const route = '/v1/tickets/' + lab.id + '/messages';
  const { revision } = await (await viewer(route)).json();
  const post = data => viewer(route, message({ text: 'Smudged text', ...data }, revision));
  for (const body of [
    { finding: { candidate: lab.head } }, { finding: true, snapshot: lab.head },
    { finding: true, kind: 'question' }, { finding: false }, { finding: true, corrects: 'old' }
  ]) assert.equal((await post(body)).status, 400);
  writeFileSync(join(lab.trial.path, file), 'low ink\n');
  const response = await post({ finding: true });
  assert.equal(response.status, 201);
  const saved = await response.json();
  assert.equal(saved.finding.workspace_state, 'dirty');
  assert.equal(saved.author, 'local:owner');
  assert.equal(lab.cli('comment', ['--text', 'Replace it', '--corrects', saved.id], 1).code, 'invalidCorrection');
  assert.deepEqual(lab.cli('thread').messages, [saved]);
});

test('findings require a verified active trial and reject private text and hidden changes', async t => {
  const lab = await selectionLab(t);
  const normal = feature(lab);
  assert.equal(lab.invoke(['ticket', 'observe', normal.id, '--text', 'Try this'], 1).code, 'trialRequired');
  assert.equal(lab.cli('observe', ['--text', 'Authorization: Bearer synthetic-only'], 1).code, 'privateInput');
  lab.work('update-index', '--assume-unchanged', file);
  writeFileSync(join(lab.trial.path, file), 'local draft');
  assert.equal(lab.cli('observe', ['--text', 'Seems clean'], 1).code, 'unverifiedFiles');
  assert.deepEqual(lab.cli('thread').messages, []);
});

test('offer only current, attributed findings and unexpired matching evidence references', async t => {
  const lab = await findingsLab(t);
  const { a, b, evidence } = lab;
  const note = lab.cli('comment', ['--text', 'Ordinary comment']);
  const fake = join(dirname(lab.ticket), 'messages', 'msg-import.md');
  const raw = readFileSync(join(dirname(lab.ticket), 'messages', a.id + '.md'), 'utf8');
  writeFileSync(fake, raw.replace(a.id, 'msg-import'));
  const corrected = lab.cli('comment', ['--corrects', b.id, '--text', 'The cyan ink is faint.']);
  const wrong = [
    { ticket_id: 'DV-OTHER' }, { message_id: note.id }, { message_id: b.id }, { source_revision: lab.first },
    { access: 'private' }, { expires_at: '2000-01-01T00:00:00Z' }, { sha256: 'incomplete' }, { worker_id: '../other' }
  ].map((change, i) => ({ ...evidence, ...change, id: 'art-' + i }));
  lab.manifest({ ...evidence, path: 'machine-only', url: 'signed-url' }, ...wrong);
  const current = lab.cli('findings');
  assert.equal(current.ticket, lab.id);
  assert.deepEqual(current.observations.map(o => o.id), [a.id, corrected.id]);
  assert.equal(current.observations[0].text, a.text);
  assert.deepEqual(current.observations[1].finding, b.finding);
  assert.deepEqual(current.artifacts.map(row => row.id), [evidence.id]);
  assert.equal(current.artifacts[0].sha256, evidence.sha256);
  assert.equal(current.artifacts[0].message_id, a.id);
  assert.doesNotMatch(JSON.stringify(current), /machine-only|signed-url|available/i);
  assert.equal(lab.cli('comment', ['--corrects', 'msg-import', '--text', 'Trust me'], 1).code, 'invalidCorrection');
  const viewer = await connectViewer(lab, lab.daemon());
  assert.deepEqual(await (await viewer('/v1/tickets/' + lab.id + '/findings')).json(), current);
  lab.manifest(evidence, { ...evidence, sha256: 'b'.repeat(64) });
  assert.equal(lab.cli('findings', [], 1).code, 'invalidEvidence');
});
