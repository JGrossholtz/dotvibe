import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { stringify } from 'yaml';
import { post, printLab } from './print-lab.mjs';
import { agentProject } from './workflow-runner.mjs';

const question = view => !!view.run.question;
const proposed = view => view.stage === 'spec' && view.changes.length === 1;
const record = lab => join(lab.repo, '.vibe/tickets', lab.id, 'run.yaml');

test('DV-292 · one confirmed ticket covers continued chat and the handoff to the designer', async t => {
  const lab = await agentProject(t);
  const started = await lab.send('start');
  const raw = data => lab.request(lab.route, post(data, started.revision));
  assert.equal((await raw({ action: 'message', text: 'Not started' })).status, 409);
  assert.equal((await raw({ action: 'discuss', turns: 10 })).status, 400);
  assert.equal(lab.calls().length, 0);
  await lab.send('discuss');
  const first = await lab.until(question);
  assert.equal((await lab.request(lab.route, post({ action: 'discuss' }, first.revision))).status, 409);
  const context = first.run.live.attempts[0].context;
  for (let i = 1; i <= 12; i++) {
    if (i === 10) {
      await lab.send('note', { text: 'Keep this local' });
      await lab.restart();
      assert.equal(lab.calls().length, 10);
    }
    const text = 'Proof label revision ' + i;
    await lab.send('message', { text });
    const current = await lab.until(proposed);
    assert.equal(current.run.live.attempts.at(-1).context, context);
    assert.equal(current.messages.filter(m => m.text === text).length, 1);
    assert.equal(current.run.head, started.run.head);
    assert.equal(lab.calls().length, i + 1);
    assert.equal(lab.calls().at(-1).input.request, text);
  }
  assert.doesNotMatch(JSON.stringify(lab.calls()), /Keep this local/);
  assert.doesNotMatch(readFileSync(record(lab), 'utf8'), /^(?:turns| +remaining):/m);
  await lab.send('approveSpec');
  const design = await lab.until(v => v.stage === 'design' && v.changes.length);
  assert.equal('turns' in design.run, false);
  assert.equal(lab.calls().length, 14);
  assert.equal(lab.calls().at(-1).stage, 'design');
  assert.equal(lab.git(lab.repo, 'rev-parse', 'main'), started.run.head);
});

// Model a previously authorized ticket on disk, including the portable mirror.
function earlierTicket(lab, pending) {
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  try {
    const run = JSON.parse(db.prepare('SELECT state FROM print_runs WHERE id=?').get(lab.id).state);
    delete run.discussion;
    run.turns = { total: 1, remaining: 0 };
    if (pending) {
      run.live.request = 'Proof on older paper';
      run.live.pending = true;
    }
    db.prepare('UPDATE print_runs SET state=? WHERE id=?').run(JSON.stringify(run), lab.id);
    writeFileSync(record(lab), stringify(run, { aliasDuplicateObjects: false, lineWidth: 0 }));
  } finally { db.close(); }
}

test('DV-292 · never silently extend a legacy provider grant or replay a saved request twice', async t => {
  const lab = await agentProject(t);
  await lab.send('start');
  await lab.send('discuss');
  const original = await lab.until(question);
  earlierTicket(lab, true);
  await lab.restart();
  const paused = await lab.view();
  assert.deepEqual(paused.messages, original.messages);
  assert.equal(paused.run.live.needsGrant, 'legacy');
  assert.equal('turns' in paused.run, false);
  await lab.send('note', { text: 'An internal note' });
  assert.equal(lab.calls().length, 1);
  const grant = post({ action: 'discuss' }, (await lab.view()).revision);
  for (let i = 0; i < 2; i++) assert.equal((await lab.request(lab.route, grant)).status, 200);
  const resumed = await lab.until(proposed);
  assert.equal(lab.calls().length, 2);
  assert.equal(lab.calls()[1].input.request, 'Proof on older paper');
  assert.equal(resumed.run.live.needsGrant, undefined);
  await lab.restart();
  await lab.send('message', { text: 'Another Proof revision' });
  await lab.until(proposed);
  assert.equal(lab.calls().length, 3);
});

test('DV-292 · an offline ticket can continue straight past its old limit', async t => {
  const lab = await printLab(t);
  await lab.send('start');
  await lab.send('discuss');
  earlierTicket(lab, false);
  await lab.restart();
  for (let i = 1; i <= 12; i++) {
    const view = await lab.send('message', { text: 'A5, ' + i + ' mm' });
    assert.equal(view.run.settings.margin, i);
    assert.equal(view.stage, 'spec');
    assert.equal('turns' in view.run, false);
  }
});

test('DV-292 · updating legacy access does not retry an interrupted request', async t => {
  const lab = await agentProject(t, 'wait');
  await lab.send('start');
  await lab.send('discuss');
  await lab.until(v => v.activity === 'turn_started');
  await lab.interrupt();
  const blocked = await lab.until(v => !!v.run.blocked);
  earlierTicket(lab, false);
  await lab.restart();
  const checked = await lab.send('discuss');
  assert.equal(checked.run.blocked, blocked.run.blocked);
  await lab.restart();
  assert.equal(lab.calls().length, 1);
  await lab.send('retry');
  await lab.until(question);
  assert.equal(lab.calls().length, 2);
});

test('DV-292 · recovery from a legacy worker fault still requires a reviewed start', async t => {
  const lab = await agentProject(t);
  await lab.send('start');
  await lab.send('discuss');
  await lab.until(question);
  earlierTicket(lab, true);
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  try { db.prepare('INSERT INTO print_faults VALUES (?,?)').run(lab.id, 'Worker fault'); }
  finally { db.close(); }
  await lab.restart();
  assert.equal((await lab.view()).fault, 'Worker fault');
  const recovered = await lab.send('retry');
  assert.equal(recovered.fault, undefined);
  assert.ok(recovered.run.live.needsGrant);
  assert.equal(lab.calls().length, 1);
  await lab.send('discuss');
  await lab.until(proposed);
  assert.equal(lab.calls().length, 2);
});
