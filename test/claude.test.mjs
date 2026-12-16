import assert from 'node:assert/strict';
import test from 'node:test';
import { chmodSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { claudeProgram, startClaudeReview } from '../dist/packages/core/claude.js';
import { installPeer, opus } from './claude-peer.mjs';

function local(t) {
  const temp = mkdtempSync(join(tmpdir(), 'dotvibe-test-claude-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const home = join(temp, 'worker');
  const repo = join(temp, 'project');
  const project = { repo, knowledge: join(repo, '.vibe') };
  mkdirSync(home);
  mkdirSync(project.knowledge, { recursive: true });
  writeFileSync(join(home, 'worker.yaml'), '{}');
  return { home, load: (model = opus) => claudeProgram(project, home, model) };
}

const input = JSON.stringify({ stage: 'review', stage_prompt: 'Compare with the approved criteria.',
  candidate: 'fixture', criteria: '', design: '', diff: 'Proof', focused: { commit: 'fixture' }, source: '', tests: '' });
const request = { input, instructions: 'Check the label', effort: 'high' };

test('DV-298 · check the local Claude program, worker allowlist and login independently', t => {
  const { home, load } = local(t);
  assert.throws(() => load(), { code: 'claudeDisabled' });
  installPeer(home, 'login');
  assert.throws(() => load(), { code: 'claudeLogin' });
  installPeer(home, 'api');
  assert.throws(() => load(), { code: 'claudeLogin' });
  const executable = installPeer(home);
  assert.throws(() => load('opus'), { code: 'claudeModel' });
  const current = load();
  assert.equal(current.version, '2.1.340');
  assert.equal(current.model, opus);
  assert.equal(current.network, false);
  installPeer(home, 'wrong');
  assert.throws(() => startClaudeReview(current, request, () => {}), { code: 'reviewChanged' });
  chmodSync(executable, 0o777);
  assert.throws(() => load(), { code: 'providerScope' });
});

test('DV-298 · use a fresh restricted reviewer and discard private protocol events', async t => {
  const { home, load } = local(t);
  installPeer(home);
  const progress = [];
  const program = load();
  assert.throws(() => startClaudeReview(program, { ...request, resume: 'private' }, () => {}), { code: 'providerScope' });
  const call = startClaudeReview(program, request, event => progress.push(event));
  const result = await call.done;
  assert.equal(result.status, 'completed', result.reason);
  assert.deepEqual(result.output.fields, { action: 'approved', message: 'The approved label is covered.' });
  assert.deepEqual(progress, ['connected', 'model_verified', 'turn_started', 'responding']);
  assert.doesNotMatch(JSON.stringify(result), /private|session_id|modelUsage/);
});

test('DV-298 · reject mismatched capabilities, models, sessions, tool use and invalid verdicts', async t => {
  const { home, load } = local(t);
  for (const [mode, reason] of Object.entries({
    missing: 'claudeModel', effort: 'invalidEffort', wrong: 'claudeModel', otherUsage: 'claudeModel',
    tools: 'providerScope', tool: 'providerScope', session: 'invalidCompletion', secret: 'invalidCompletion',
    extra: 'invalidCompletion', invalid: 'invalidCompletion', error: 'providerFailed', nonzero: 'providerFailed'
  })) {
    installPeer(home, mode);
    const events = [];
    const result = await startClaudeReview(load(), request, e => events.push(e)).done;
    assert.equal(result.status, 'failed', mode);
    assert.equal(result.reason, reason, mode);
    assert.equal(result.output, undefined);
    if (['missing', 'effort'].includes(mode)) assert.ok(!events.includes('turn_started'));
  }
});

test('DV-298 · expose cancellation and close the isolated Claude process', async t => {
  const { home, load } = local(t);
  installPeer(home, 'wait');
  const events = [];
  const call = startClaudeReview(load(), request, e => {
    events.push(e);
    if (e === 'turn_started') call.cancel();
  });
  assert.equal((await call.done).status, 'cancelled');
  assert.equal(events.at(-1), 'cancelling');
});

test('DV-344 · Claude can inspect the granted checkout and Git without a shell', async t => {
  const { home, load } = local(t);
  installPeer(home,'workspace');
  const path=join(home,'fixture');
  const main=join(home,'main');
  mkdirSync(path);
  mkdirSync(main);
  writeFileSync(join(path,'test.txt'),'Fixture');
  writeFileSync(join(main,'HEAD'),'fixture');
  const mounts=['--ro-bind',path,'/workspace','--ro-bind',main,main];
  const result=await startClaudeReview(load(),{...request,mounts},()=>{}).done;
  assert.equal(result.status,'completed',result.reason);
});
