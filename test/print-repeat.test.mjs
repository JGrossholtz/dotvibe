import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { parse } from 'yaml';
import { newTicket, post, printLab, toDesign, waitForStage } from './print-lab.mjs';

const model = '.vibe/docs/arch/printing.yaml';
const contract = 'Use one shared minimum. Report the first invalid input before drawing.';
const rendering = 'Draw the approved rectangle and preserve its dimensions when exporting.';

test('DV-284 · use a clear ticket request only after the person starts the discussion', async t => {
  const lab = await printLab(t);
  const ticket = await newTicket(lab, 'Change the margin to 12 mm');
  const prepared = await ticket.send('start');
  assert.equal(prepared.changes.length, 0);
  await ticket.send('note', { text: 'I used 7 mm on an earlier run' });
  const proposal = await ticket.send('discuss', { turns: 10 });
  assert.equal(proposal.run.question, null);
  assert.deepEqual(proposal.run.settings, { size: 'Letter', margin: 12 });
  assert.equal(proposal.run.turns.remaining, 9);
  assert.match(proposal.changes[0].patch, /\+Leave at least 12 mm/);
  const correction = await ticket.send('message', { text: 'Finalement A4 et 15 mm' });
  assert.deepEqual(correction.run.settings, { size: 'A4', margin: 15 });
  assert.equal((await lab.request(ticket.route, post({ action: 'approveSpec' }, proposal.revision))).status, 409);
  assert.equal(lab.git(proposal.workspace, 'rev-parse', 'HEAD'), proposal.run.base);
  const second = await newTicket(lab, 'Format A5', 'Marges de 15 mm');
  await second.send('start');
  const combined = await second.send('discuss', { turns: 1 });
  assert.deepEqual(combined.run.settings, { size: 'A5', margin: 15 });
  assert.equal(combined.run.turns.remaining, 0);
  await second.send('discuss', { turns: 2 });
  assert.equal((await second.view()).run.turns.remaining, 2);
});

test('DV-284 · ambiguous or contradictory ticket text requires a chat answer', async t => {
  const lab = await printLab(t);
  for (const ticket of [lab, await newTicket(lab, 'Pick A5 or A4'), await newTicket(lab, 'A4, 12 mm', 'Use 14 mm instead')]) {
    await ticket.send('start');
    const waiting = await ticket.send('discuss', { turns: 10 });
    assert.ok(waiting.run.question);
    assert.deepEqual(waiting.changes, []);
    assert.equal((await lab.request(ticket.route, post({ action: 'approveSpec' }, waiting.revision))).status, 409);
    const draft = await ticket.send('message', { text: 'A5, 14 mm' });
    assert.equal(draft.run.question, null);
    assert.equal(draft.changes.length, 1);
  }
});

test('DV-284 · a second design updates defaults and keeps edited blocks and interfaces', async t => {
  const lab = await printLab(t);
  await toDesign(lab);
  await lab.send('editDesign', { field: 'contract', value: contract });
  await lab.send('editDesign', { field: 'renderer', value: rendering });
  await lab.send('approveDesign');
  const first = await waitForStage(lab, 'merge');
  await lab.send('merge');
  await lab.send('deploy');
  const second = await newTicket(lab, 'Change the margin to 12 mm');
  const next = await toDesign(second, 'standard', '12 mm');
  assert.equal(next.run.base, first.run.head);
  assert.equal(next.run.design_revision, first.run.design_revision);
  const document = parse(next.changes[0].after);
  assert.equal(document.interfaces[0].policy, contract);
  assert.equal(document.blocks[2].responsibility, rendering);
  assert.match(document.blocks[0].responsibility, /A5 and 12 mm/);
  assert.match(document.blocks[1].responsibility, /12 to 50 mm/);
  assert.equal(document.revision, first.run.design_revision + 1);
  await lab.restart();
  assert.equal((await second.view()).revision, next.revision);
  await second.send('approveDesign');
  const reviewed = await waitForStage(second, 'merge');
  assert.deepEqual(parse(lab.git(lab.repo, 'show', reviewed.run.design + ':' + model)), document);
  assert.equal(reviewed.run.checks.at(-1).outcome, 'PASS');
});

test('DV-284 · reject an altered baseline diagram before creating a worktree', async t => {
  const lab = await printLab(t);
  const { writeFileSync, readFileSync } = await import('node:fs');
  const path = join(lab.repo, model);
  writeFileSync(path, readFileSync(path, 'utf8').replace('IF-CHECK', 'IF-UNKNOWN'));
  lab.git(lab.repo, 'commit', '-am', 'Unrecognized diagram');
  const before = lab.git(lab.repo, 'worktree', 'list', '--porcelain');
  const reply = await lab.request(lab.route, post({ action: 'start' }, (await lab.view()).revision));
  assert.equal(reply.status, 409);
  assert.equal(lab.git(lab.repo, 'worktree', 'list', '--porcelain'), before);
  assert.equal((await lab.view()).stage, 'backlog');
});
