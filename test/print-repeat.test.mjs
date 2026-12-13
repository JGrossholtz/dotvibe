import test from 'node:test';
import assert from 'node:assert/strict';
import { newTicket, post, printLab } from './print-lab.mjs';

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
