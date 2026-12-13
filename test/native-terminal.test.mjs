import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { message } from './conversation.mjs';
import { waiting } from './discussion.mjs';
import { isolated } from './transition.mjs';
import { connectTakeover } from './takeover.mjs';
import { terminalLab, connectPty } from './native-terminal.mjs';

async function fixture(t, model, scenario) {
  const lab = terminalLab(t, model, scenario);
  const daemon = await lab.start(['--offline']);
  const access = await connectTakeover(lab, daemon);
  const { request, viewer, route } = access;
  lab.invoke(['ticket', 'comment', lab.id, '--text', 'Keep the size.']);
  const preview = async (status = 200) => {
    const response = await viewer(route + '/preview');
    const body = await response.json();
    assert.equal(response.status, status, JSON.stringify(body));
    return body;
  };
  await preview(409);
  await request({ action: 'pause' }, await request());
  const open = (proposal, code = 200, key) =>
    request({ action: 'open', grant: proposal.grant, terminal: 'current' }, proposal, code, key);
  return { lab, daemon, ...access, preview, open };
}

test('DV-225 · launch the reviewed native model, link one note and inspect changes before return', isolated, async t => {
  const { lab, daemon, request, check, preview, open, viewer, route } = await fixture(t);
  const ticket = readFileSync(lab.ticket);
  const before = lab.git('show-ref');
  const proposal = await preview();
  assert.equal(proposal.model, 'gpt-6.3-astra');
  assert.equal(proposal.network, false);
  assert.deepEqual(proposal.messages.map(m => m.text), ['Keep the size.']);
  assert.doesNotMatch(JSON.stringify(proposal), /protocol-peer|private-thread|auth.json|fixture-private|\/tmp\//);
  const body = { action: 'open', grant: proposal.grant, terminal: 'current' };
  await request(body, proposal, 403, 'cli-launch', daemon.request);
  await request({ ...body, command: 'echo bad' }, proposal, 400);
  const accepted = await open(proposal, 200, 'launch');
  assert.deepEqual(await open(proposal, 200, 'launch'), accepted);
  const connecting = await check();
  assert.equal(connecting.phase, 'connecting');
  await request({ action: 'resume' }, connecting, 409);
  const attach = route + '/attach';
  assert.equal((await viewer(attach, message({ run: accepted.run_id, pid: process.pid }, connecting.revision))).status, 403);
  const tty = await connectPty(t, lab, accepted.run_id);
  const ready = await waiting(request, v => v.phase === 'review' || v.note_ids.length === 1);
  assert.equal(ready.phase, 'interactive', tty.output() + JSON.stringify(ready.history));
  assert.equal(lab.ask(undefined, 1).code, 'runReserved');
  const thread = lab.invoke(['ticket', 'thread', lab.id]);
  assert.equal(thread.messages.length, 2);
  const note = thread.messages[1];
  assert.equal(note.author, 'agent:native');
  assert.equal(note.run_id, accepted.run_id);
  assert.equal(note.text, 'Keep the paper size at A4.');
  assert.deepEqual(ready.note_ids, [note.id]);
  assert.equal((await check()).phase, 'interactive');
  await request({ action: 'resume' }, ready, 409);
  const path = join(lab.workspace.path, 'manual.txt');
  writeFileSync(path, 'unchanged by the runner');
  tty.child.stdin.write('close\n');
  const [code] = await tty.closed;
  assert.equal(code, 0, tty.output());
  assert.match(tty.output(), /fixture-terminal gpt-6.3-astra/);
  const review = await check();
  assert.equal(review.phase, 'review');
  assert.equal(review.history.at(-1).exit_code, 0);
  assert.deepEqual(review.changed_files, ['manual.txt']);
  assert.equal(lab.ask(undefined, 1).code, 'runReserved');
  await request({ action: 'resume' }, review);
  const after = await check();
  assert.deepEqual(after.history.map(e => e.action), ['pause', 'open', 'started', 'closed', 'resume']);
  assert.equal(after.history.at(-1).run_id, accepted.run_id);
  assert.equal(after.phase, 'automatic');
  assert.equal(lab.ask().reason, 'review_required');
  assert.equal(lab.git('show-ref'), before);
  assert.deepEqual(readFileSync(lab.ticket), ticket);
  assert.equal(readFileSync(path, 'utf8'), 'unchanged by the runner');
  assert.doesNotMatch(JSON.stringify([thread, after]), /fixture-terminal|protocol-peer|private-thread|auth.json|\/tmp\//);
});

test('DV-225 · stop a Sol terminal and withhold automation until a separate resume', isolated, async t => {
  const { lab, request, check, preview, open } = await fixture(t, 'gpt-6.2-sol', 'sol');
  const offered = await preview();
  writeFileSync(join(lab.workspace.path, 'size'), 'A3');
  await open(offered, 409);
  const fresh = await preview();
  assert.equal(fresh.model, 'gpt-6.2-sol');
  const start = await open(fresh);
  const tty = await connectPty(t, lab, start.run_id);
  const ready = await waiting(request, v => v.phase === 'review' || v.note_ids.length);
  assert.equal(ready.phase, 'interactive', tty.output());
  const second = await connectPty(t, lab, start.run_id);
  assert.equal((await second.closed)[0], 1);
  const session = await check();
  assert.match(session.stop_revision, /^[a-f0-9]{64}$/);
  writeFileSync(join(lab.workspace.path, 'size'), 'A2');
  await request({ action: 'stop' }, session, 409);
  await request({ action: 'stop' }, { revision: session.stop_revision });
  assert.equal((await tty.closed)[0], 0, tty.output());
  const stopped = await check();
  assert.equal(stopped.phase, 'review');
  assert.deepEqual(stopped.history.slice(-2).map(e => e.action), ['stop', 'closed']);
  assert.equal(lab.ask(undefined, 1).code, 'runReserved');
  await request({ action: 'resume' }, stopped);
});

test('DV-225 · never substitute an unavailable model or attach after the reviewed inputs change', isolated, async t => {
  const { lab, open, request, preview } = await fixture(t, 'gpt-6.3-astra', 'unknown');
  const proposal = await preview();
  const start = await open(proposal);
  const tty = await connectPty(t, lab, start.run_id);
  assert.equal((await tty.closed)[0], 1);
  const refused = await request();
  assert.equal(refused.phase, 'review');
  assert.equal(refused.history.at(-1).reason, 'modelUnavailable');
  assert.deepEqual(refused.note_ids, []);
  await request({ action: 'resume' }, refused);
  await request({ action: 'pause' }, await request());
  const next = await open(await preview());
  lab.invoke(['ticket', 'comment', lab.id, '--text', 'An additional note.']);
  const late = await connectPty(t, lab, next.run_id);
  assert.equal((await late.closed)[0], 1);
  const stale = await request();
  assert.equal(stale.history.at(-1).reason, 'takeoverChanged');
  assert.deepEqual(stale.note_ids, []);
  assert.equal(lab.runs().length, 0);
});

test('DV-225 · a lost terminal supervisor retains its hold across a worker restart', isolated, async t => {
  const { lab, daemon, open, request, preview } = await fixture(t);
  const grant = await open(await preview());
  const tty = await connectPty(t, lab, grant.run_id);
  const active = await waiting(request, v => v.phase === 'review' || v.note_ids.length > 0);
  assert.equal(active.phase, 'interactive', tty.output());
  daemon.child.kill('SIGKILL');
  await daemon.closed;
  assert.equal((await tty.closed)[0], 1, tty.output());
  const restarted = await connectTakeover(lab, await lab.start(['--offline']));
  const blocked = await restarted.check();
  assert.equal(blocked.phase, 'uncertain');
  assert.deepEqual(blocked.note_ids, active.note_ids);
  await restarted.request({ action: 'resume' }, blocked, 409);
  assert.equal(lab.ask(undefined, 1).code, 'runReserved');
});

test('DV-225 · the worker must separately allow interactive access', isolated, async t => {
  const lab = terminalLab(t);
  delete lab.data.runners.codex.interactive;
  lab.save();
  const { request, viewer, route } = await connectTakeover(lab, await lab.start(['--offline']));
  await request({ action: 'pause' }, await request());
  const result = await viewer(route + '/preview');
  assert.equal(result.status, 409);
  assert.equal((await result.json()).code, 'nativeDisabled');
  assert.equal((await request()).phase, 'paused');
  await request({ action: 'resume' }, await request());
});

test('DV-225 · a native process crash restores terminal settings and leaves the workspace in review', isolated, async t => {
  const { lab, open, request, preview } = await fixture(t);
  const grant = await open(await preview());
  const tty = await connectPty(t, lab, grant.run_id);
  await waiting(async () => tty.output(), output => output.includes('fixture-terminal'));
  tty.child.stdin.write('crash\n');
  const [code] = await tty.closed;
  assert.equal(code, 1, tty.output());
  const state = await request();
  assert.equal(state.phase, 'review');
  assert.equal(state.history.at(-1).reason, 'terminalStopped');
  assert.equal(lab.ask(undefined, 1).code, 'runReserved');
});
