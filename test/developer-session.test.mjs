import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { parse, stringify } from 'yaml';
import { feature } from './conversation.mjs';
import { changeTicket } from './pins.mjs';
import { runnerLab, until } from './runner.mjs';
import { isolated } from './transition.mjs';

// The local peer checks the actual app-server messages. It cannot establish provider availability.
async function implementationLab(t, policy = 'resume_if_compatible', stage = 'dev') {
  const lab = runnerLab(t, 'implementation');
  const { knowledge, invoke } = lab;
  const change = (path, edit) => {
    const file = join(knowledge, path);
    const data = parse(readFileSync(file, 'utf8'));
    edit(data);
    writeFileSync(file, stringify(data));
  };
  change('project.yaml', project => {
    project.actions = { 'project.checks': { script: 'verify.mjs', inputs: ['paper.txt'] } };
  });
  change('agents/index.yaml', registry => {
    Object.assign(registry.profiles.find(p => p.id === 'developer'), { runner: 'codex', provider: 'openai', model: 'fixture-a' });
  });
  change('workflow.yaml', flow => { flow.stages.find(s => s.id === 'fix').session_policy = policy; });
  function task(title) {
    const { id } = feature(lab, title);
    const workspace = invoke(['ticket', 'open', id]);
    const ticket = join(knowledge, 'tickets', id, 'ticket.md');
    changeTicket({ ticket }, { stage, status: 'awaiting_review' });
    const input = join(workspace.path, 'paper.txt');
    writeFileSync(input, 'Letter');
    writeFileSync(join(workspace.path, 'verify.mjs'),
      "import { readFileSync } from 'node:fs'; if (readFileSync('paper.txt', 'utf8') !== 'A4') process.exit(7);");
    const ask = (grant, status = 0, text = 'Where should the size change?') =>
      invoke(['ticket', 'ask', id, '--text', text, ...(grant ? ['--authorize', grant] : [])], status);
    const runs = () => invoke(['ticket', 'runs', id]);
    const launch = async preview => {
      const accepted = ask(preview.revision);
      const result = await until({ runs }, accepted.run_id);
      assert.equal(result.status, 'completed', result.reason);
      assert.equal(result.output.kind, 'message');
      assert.equal(result.implementation_preview, undefined);
      assert.equal(result.discussion, undefined);
      assert.deepEqual(ask(preview.revision), result);
      return result;
    };
    const enter = (result, run) => invoke(['ticket', 'complete-stage', id, '--result', result,
      ...(run ? ['--run', run] : ['--reason', 'Check the current paper size.'])]);
    const check = (status = 1) => invoke(['ticket', 'run', id, '--authorize', invoke(['ticket', 'run', id]).revision], status);
    return { ask, id, runs, launch, enter, check, input, ticket, workspace };
  }
  const main = task('Print on A4');
  let active = await lab.start(['--offline']);
  async function restart() {
    invoke(['stop']);
    await active.closed;
    active = await lab.start(['--offline']);
  }
  const log = () => readFileSync(join(lab.home, 'providers/codex/dev-requests.ndjson'), 'utf8')
    .trim().split('\n').map(line => JSON.parse(line));
  return { ...lab, ...main, log, task, restart };
}

test('MT-AGP-003 · reuse only the original developer after a real failed test across restart', isolated, async t => {
  const lab = await implementationLab(t);
  const plan = lab.ask();
  assert.equal(plan.profile, 'developer');
  assert.equal(plan.network, false);
  assert.equal(plan.implementation.mode, 'fresh');
  assert.equal(plan.implementation.check, null);
  assert.deepEqual(lab.runs(), []);
  assert.ok(plan.files.includes('agents/dev.agent.md'));
  const first = await lab.launch(plan);
  assert.equal(first.implementation.mode, 'fresh');
  const test = lab.enter('completed');
  assert.equal(test.transition.to, 'test');
  const failed = lab.check();
  assert.equal(failed.exit_code, 7);
  const fix = lab.enter('failed', failed.run_id);
  assert.equal(fix.transition.to, 'fix');
  await lab.restart();
  const next = lab.ask();
  assert.equal(next.implementation.mode, 'resume');
  assert.equal(next.implementation.previous_run, first.run_id);
  assert.equal(next.implementation.context, plan.implementation.context);
  assert.equal(next.implementation.visit, fix.transition.next_visit);
  assert.notEqual(next.implementation.visit, first.implementation.visit);
  assert.equal(next.implementation.check.run, failed.run_id);
  assert.equal(next.implementation.check.exit_code, 7);
  assert.equal(next.implementation.check.verdict, 'FAIL');
  assert.equal(next.implementation.check.candidate_revision, fix.transition.candidate_revision);
  assert.equal(lab.ask(next.revision, 1, 'Send something else').code, 'reviewChanged');
  await lab.launch(next);
  const sent = lab.log();
  assert.deepEqual(sent.map(row => row.method), ['start', 'resume']);
  assert.deepEqual(sent[1].input, JSON.parse(next.implementation_preview));
  assert.match(sent[0].input.stage_prompt, /approved behavior/);
  assert.match(sent[1].input.stage_prompt, /Reproduce the reported failure/);
  assert.deepEqual(sent[1].input.check, next.implementation.check);
  assert.doesNotMatch(JSON.stringify(sent), /verify\.mjs|paper\.txt|Letter|fixture-private|worktree|agent:cli/);
  assert.doesNotMatch(JSON.stringify(lab.runs()), /fixture-private|Where should the size change/);
  assert.equal(lab.invoke(['ticket', 'show', lab.id]).stage, 'fix');
  writeFileSync(lab.input, 'A4');
  assert.equal(lab.ask(undefined, 1).code, 'checkStale');
  lab.enter('completed');
  const passed = lab.check(0);
  assert.equal(lab.enter('passed', passed.run_id).transition.to, 'review');
  assert.equal(lab.ask(undefined, 1).code, 'turnStage');
  assert.equal(lab.runs().length, 2);
});

test('REQ-AGP-003 · fresh on Fix and another ticket never inherit the developer conversation', isolated, async t => {
  const lab = await implementationLab(t, 'fresh');
  const a = await lab.launch(lab.ask());
  lab.enter('completed');
  lab.enter('failed', lab.check().run_id);
  const fix = await lab.launch(lab.ask());
  const other = lab.task('Print on Letter');
  const sibling = await other.launch(other.ask());
  assert.equal(new Set([a, fix, sibling].map(run => run.implementation.context)).size, 3);
  assert.deepEqual(lab.log().map(row => row.method), ['start', 'start', 'start']);
  assert.equal(sibling.implementation.check, null);
  assert.equal(fix.implementation.check.exit_code, 7);
  assert.equal(fix.implementation.previous_run, null);
  assert.equal(lab.runs().length, 2);
  assert.equal(other.runs().length, 1);
});

test('DV-216 · an imported Fix label without the verified failing visit cannot request a developer turn', isolated, async t => {
  const lab = await implementationLab(t, 'resume_if_compatible', 'fix');
  assert.equal(lab.ask(undefined, 1).code, 'checkRequired');
  assert.deepEqual(lab.runs(), []);
});

test('DV-216 · loss of the local implementation binding cannot turn a compatible return into a first visit', isolated, async t => {
  const lab = await implementationLab(t);
  await lab.launch(lab.ask());
  lab.enter('completed');
  lab.enter('failed', lab.check().run_id);
  const old = lab.ask();
  assert.equal(old.implementation.mode, 'resume');
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  try { assert.equal(db.prepare('DELETE FROM native_sessions').run().changes, 1); }
  finally { db.close(); }
  assert.equal(lab.ask(old.revision, 1).code, 'sessionConflict');
  assert.equal(lab.ask(undefined, 1).code, 'sessionConflict');
  assert.equal(lab.runs().length, 1);
  assert.equal(lab.log().length, 1);
});
