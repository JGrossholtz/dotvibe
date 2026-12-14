import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { installPeer, opus } from './claude-peer.mjs';
import { agentProject } from './workflow-runner.mjs';
import { newTicket, post } from './print-lab.mjs';

const profile = {
  stage: 'review', agent: 'reviewer', copy: true, prompt: 'Compare with the approved criteria.',
  settings: { name: 'Claude reviewer', markdown: '# Independent\n\nCheck the label.', runner: 'claude', model: opus, effort: 'high' }
};
const reviewer = view => view.profiles.find(p => p.id === view.stages.find(s => s.id === 'review').agent_id);
async function mixed(t, mode) {
  const lab = await agentProject(t);
  installPeer(lab.home, mode);
  const old = await lab.get('agents');
  const response = await lab.request('agents', post(profile, old.revision));
  assert.equal(response.status, 200, JSON.stringify(await response.json()));
  return lab;
}
async function toTests(lab) {
  await lab.send('message', { text: 'Add an optional Proof label to the SVG.' });
  await lab.until(v => v.changes.length);
  await lab.send('approveSpec');
  await lab.until(v => v.stage === 'design' && v.changes.length);
  await lab.send('approveDesign');
}
const guided = v => v.stage === 'human_validation' && !v.run.live.pending;

test('DV-298 · restrict Claude to the independent reviewer and pin settings to the ticket', async t => {
  const lab = await mixed(t, 'finding');
  await lab.restart();
  const base = lab.git(lab.repo, 'rev-parse', 'main');
  const initial = await lab.get('agents');
  assert.equal(reviewer(initial).provider, 'anthropic');
  assert.equal(reviewer(initial).runner, 'claude');
  assert.equal(reviewer(initial).effort, 'high');
  const deny = [
    { ...profile, stage: 'dev', agent: 'developer' }, { ...profile, stage: 'spec', agent: 'analyst' },
    { ...profile, session: 'self' }, { ...profile, settings: { ...profile.settings, effort: 'quick' } },
    { ...profile, settings: { ...profile.settings, model: 'opus' } }
  ];
  for (const body of deny) assert.ok(!(await lab.request('agents', post(body, initial.revision))).ok);
  assert.equal((await lab.get('agents')).revision, initial.revision);
  const prepared = await lab.send('start');
  assert.equal(reviewer(prepared).model, opus);
  assert.equal(prepared.claude_issue, undefined);
  assert.deepEqual(lab.calls(), []);
  await lab.send('note', { text: 'Internal only. Never send this.' });
  await lab.authorize();
  await lab.send('discuss');
  await lab.until(v => v.run.question);
  const change = await lab.request('agents', post({ stage: 'review', agent: 'reviewer' }, initial.revision));
  assert.equal(change.status, 200);
  assert.equal(reviewer(await lab.view()).model, opus);
  const second = await newTicket(lab, 'Second ticket', 'Another label');
  assert.equal(reviewer(await second.view()).runner, 'codex');
  await toTests(lab);
  const view = await lab.until(guided, 28000);
  const { run } = view;
  const reviews = run.live.attempts.filter(a => a.stage === 'review');
  assert.equal(reviews.length, 2);
  assert.notEqual(reviews[0].context, reviews[1].context);
  assert.ok(reviews.every(a => a.runner === 'claude' && a.status === 'completed' && a.verified &&
    !a.resumed && a.model === opus && a.effort === 'high'));
  const dev = run.live.attempts.filter(a => a.stage === 'dev');
  assert.equal(dev.length, 2);
  assert.equal(dev[0].context, dev[1].context);
  assert.equal(dev[1].context, run.live.attempts.at(-1).context);
  assert.equal(run.checks.at(-1).scope, 'global');
  assert.equal(run.checks.at(-1).outcome, 'PASS');
  assert.ok(view.messages.some(m => m.text === 'The approved label is covered.'));
  assert.ok(!lab.calls().some(c => c.stage === 'review'));
  assert.equal(lab.git(lab.repo, 'rev-parse', 'main'), base);
  assert.equal(run.integration, undefined);
  assert.equal(run.delivery, undefined);
  assert.doesNotMatch(readFileSync(join(lab.repo, '.vibe/tickets', lab.id, 'run.yaml'), 'utf8'),
    /private-|session_id|modelUsage|credentials|test-claude/);
});

test('DV-298 · a missing login leaves authors usable, then pauses and requires fresh access for review', async t => {
  const lab = await mixed(t, 'login');
  const ready = await lab.send('start');
  assert.match(ready.claude_issue, /claude auth login/);
  await lab.authorize();
  await lab.send('discuss');
  await lab.until(v => v.run.question);
  await toTests(lab);
  const blocked = await lab.until(v => v.run.blocked);
  assert.equal(blocked.stage, 'review');
  assert.match(blocked.run.blocked, /claude auth login/);
  assert.ok(blocked.run.live.needsGrant);
  assert.ok(!blocked.run.live.attempts.some(a => a.stage === 'review'));
  assert.ok(!(await lab.request(lab.route, post({ action: 'discuss' }, blocked.revision))).ok);
  installPeer(lab.home, 'ok');
  assert.equal((await lab.request(lab.route, post({ action: 'discuss' }, blocked.revision))).status, 409);
  await lab.authorize();
  await lab.send('discuss');
  const final = await lab.until(guided);
  assert.equal(final.run.live.attempts.at(-1).context, blocked.run.live.attempts.at(-1).context);
  assert.ok(!lab.calls().some(c => c.stage === 'review'));
});

test('DV-298 · replacing Claude needs renewed permission and Stop never falls back to another reviewer', async t => {
  const lab = await mixed(t, 'ok');
  const initial = await lab.send('start');
  installPeer(lab.home, 'wait');
  assert.equal((await lab.request(lab.route, post({ action: 'discuss' }, initial.revision))).status, 409);
  await lab.authorize();
  await lab.send('discuss');
  await lab.until(v => v.run.question);
  installPeer(lab.home, 'wait');
  await toTests(lab);
  const paused = await lab.until(v => v.run.blocked);
  assert.equal(paused.stage, 'review');
  assert.ok(paused.run.live.needsGrant);
  await lab.authorize();
  await lab.send('discuss');
  await lab.until(v => v.activity === 'turn_started');
  await lab.send('stop');
  const cancelled = await lab.until(v => v.run.blocked);
  assert.equal(cancelled.run.live.attempts.at(-1).status, 'cancelled');
  await lab.restart();
  const old = await lab.view();
  assert.equal(old.stage, 'review');
  assert.equal(old.run.live.attempts.length, cancelled.run.live.attempts.length);
  installPeer(lab.home, 'wrong');
  await lab.send('retry');
  await lab.until(v => v.run.live.needsGrant);
  await lab.authorize();
  await lab.send('discuss');
  const denied = await lab.until(v => v.run.blocked);
  assert.equal(denied.stage, 'review');
  assert.equal(denied.run.live.attempts.at(-1).reason, 'claudeModel');
  assert.equal(denied.run.head, paused.run.head);
  assert.ok(!lab.calls().some(c => c.stage === 'review'));
  assert.ok(!denied.run.checks.some(c => c.scope === 'global'));
});
