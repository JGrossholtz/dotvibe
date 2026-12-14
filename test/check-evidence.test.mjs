import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { discussionLab, linux, waiting } from './discussion.mjs';
import { changeTicket, linkSpec } from './pins.mjs';

async function tested(t, ignored = false) {
  const lab = await discussionLab(t, ignored ? 'slow' : 'good');
  const spec = linkSpec(lab);
  const manifest = join(lab.knowledge, 'project.yaml');
  const definition = parse(readFileSync(manifest, 'utf8'));
  definition.actions = { 'project.checks': { script: 'verify.mjs', inputs: ignored ? ['ignored.txt'] : ['button.txt'] } };
  writeFileSync(manifest, stringify(definition));
  const path = lab.workspace.path;
  const git = (...args) => lab.git('-C', path, ...args);
  writeFileSync(join(path, 'verify.mjs'), "console.log('private-test-output');\n");
  if (ignored) {
    writeFileSync(join(git('rev-parse', '--path-format=absolute', '--git-common-dir'), 'info/exclude'), '/ignored.txt\n');
    writeFileSync(join(path, 'ignored.txt'), 'checked input');
  }
  git('add', 'verify.mjs');
  git('commit', '-qm', 'Add a local check');
  // Provide the stage that the workflow transition task will own.
  changeTicket(lab, { stage: 'test', status: 'queued' });
  const preview = lab.invoke(['ticket', 'run', lab.id]);
  const check = lab.invoke(['ticket', 'run', lab.id, '--authorize', preview.revision]);
  assert.equal(check.status, 'completed');
  assert.equal(check.exit_code, 0);
  assert.equal(check.candidate, git('rev-parse', 'HEAD'));
  changeTicket(lab, { stage: 'spec', status: 'awaiting_review' });
  lab.start();
  const first = await lab.question();
  const facts = first.messages.at(-1).checkpoint;
  assert.equal(facts.workspace_state, 'clean');
  assert.deepEqual(facts.changed_files, ['verify.mjs']);
  assert.equal(facts.results.length, 1);
  assert.equal(facts.results[0].run, check.run_id);
  assert.equal(facts.results[0].verdict, 'PASS');
  assert.equal(facts.results[0].candidate_revision, check.candidate);
  assert.equal(facts.results[0].current, true);
  assert.deepEqual(facts.evidence, [check.run_id]);
  assert.doesNotMatch(JSON.stringify(facts), /private-test-output/);
  lab.legacy();
  await lab.submit(first, 'Letter');
  await waiting(lab.read, s => s.continuation_error === 'discussionReview');
  return { lab, check, first, spec, path, git };
}

for (const change of ['candidate', 'criteria', 'none']) {
  test('DV-213 · recheck the local result on recovery after changing ' + change, linux, async t => {
    const { lab, check, first, spec, path, git } = await tested(t);
    const earlier = lab.recover();
    assert.deepEqual(earlier.discussion.recovery.stale_results, []);
    if (change === 'candidate') {
      writeFileSync(join(path, 'button.txt'), 'new candidate\n');
      git('commit', '-qam', 'Change the candidate');
    } else if (change === 'criteria') {
      spec.save(3, 10);
      spec.pin(3);
    }
    const current = lab.recover();
    assert.deepEqual(current.discussion.recovery.stale_results, change === 'none' ? [] : [check.run_id]);
    if (change !== 'none') assert.equal(lab.recover(earlier.revision, 1).code, 'reviewChanged');
    lab.recover(current.revision);
    const next = await lab.question(first.pending_question.id);
    const input = lab.inputs()[1].recovery;
    assert.equal(input.results.length, change === 'none' ? 1 : 0);
    assert.equal(input.candidate_revision, git('rev-parse', 'HEAD'));
    assert.doesNotMatch(JSON.stringify(input), /private-test-output|approved|allow-fs-read|linux-bwrap/);
    assert.ok(input.results.every(result => !('receipt' in result)));
    const status = next.messages.at(-1).checkpoint.results[0];
    assert.equal(status.current, change === 'none');
    assert.equal(status.candidate_revision, check.candidate);
    assert.equal(status.verdict, 'PASS');
    assert.equal(lab.invoke(['ticket', 'show', lab.id]).stage, 'spec');
    await lab.disconnect();
  });
}

test('DV-213 · changing a declared ignored input during recovery invalidates the response', linux, async t => {
  const { lab, path, first } = await tested(t, true);
  const grant = lab.recover();
  assert.equal(grant.discussion.recovery.results[0].current, true);
  lab.recover(grant.revision);
  await waiting(lab.inputs, inputs => inputs.length === 2);
  writeFileSync(join(path, 'ignored.txt'), 'edited during inference');
  const end = await waiting(lab.read, s => s.status !== 'working');
  assert.equal(end.continuation_error, 'sessionConflict');
  assert.equal(end.messages.filter(m => m.kind === 'handoff').length, 1);
  assert.equal(end.messages.at(-1).reply_to, first.pending_question.id);
  assert.equal(lab.recover().discussion.recovery.stale_results.length, 1);
  await lab.disconnect();
});
