import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { parse } from 'yaml';
import { approvedLab } from './document.mjs';
import { connectViewer, message } from './conversation.mjs';

test('REQ-DOC-004 · retain a reviewed preview on its ticket and replay it after restart', async t => {
  const lab = approvedLab(t);
  const plan = lab.propose();
  const refs = lab.git('show-ref');
  const target = join(lab.knowledge, 'tickets', lab.ticket, 'changes');
  assert.equal(existsSync(target), false);
  const daemon = await lab.start(['--offline']);
  const receipt = lab.propose({}, plan.revision);
  assert.match(receipt.id, /^doc-[a-f0-9-]+$/);
  assert.equal(receipt.actor, 'agent:cli');
  assert.equal(receipt.revision, plan.revision);
  const file = join(target, receipt.id + '.yaml');
  const raw = readFileSync(file, 'utf8');
  assert.deepEqual(parse(raw), { schema_version: 1, ...receipt, ...plan });
  assert.doesNotMatch(raw, /\/tmp\/|bearer |connect=/i);
  lab.invoke(['stop']);
  await daemon.closed;
  await lab.start(['--offline']);
  assert.deepEqual(lab.propose({}, plan.revision), receipt);
  const view = lab.spec(['proposals', '--ticket', lab.ticket]);
  assert.equal(view.proposals.length, 1);
  const [record] = view.proposals;
  assert.equal(record.id, receipt.id);
  assert.equal(record.verified, true);
  assert.deepEqual(record.links, plan.links);
  assert.equal(record.base.raw, lab.old);
  assert.equal(record.patch, plan.patch);
  assert.deepEqual(readdirSync(target), [receipt.id + '.yaml']);
  assert.equal(readFileSync(file, 'utf8'), raw);
  assert.equal(readFileSync(join(lab.root, lab.first), 'utf8'), lab.old);
  assert.equal(lab.git('show-ref'), refs);
});

test('preview and submit through the viewer with strict identity and immutable input', async t => {
  const lab = approvedLab(t);
  const preview = lab.propose();
  const daemon = await lab.start(['--offline']);
  const viewer = await connectViewer(lab, daemon);
  const route = '/v1/tickets/' + lab.ticket + '/changes';
  assert.equal((await fetch(daemon.status.url + route)).status, 403);
  const response = await viewer(route + '/preview', message(lab.input, preview.base.sha256));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), preview);
  const submit = message(lab.input, preview.revision);
  const [one, two] = await Promise.all([viewer(route, submit), viewer(route, submit)]);
  assert.equal(one.status, 200);
  assert.equal(two.status, 200);
  const receipt = await one.json();
  assert.equal(receipt.actor, 'local:owner');
  assert.deepEqual(receipt, await two.json());
  assert.equal((await daemon.request(route, submit)).status, 409);
  const altered = { ...lab.input, impact: 'Review printer rotation.' };
  const collision = await viewer(route, message(altered, preview.revision, submit.headers['Idempotency-Key']));
  assert.equal((await collision.json()).code, 'requestConflict');
  assert.equal((await (await viewer(route, message(altered, preview.revision))).json()).code, 'staleChange');
  assert.equal((await (await viewer(route)).json()).proposals.length, 1);
});

test('changes to the declaring inputs or baseline require another preview', async t => {
  const lab = approvedLab(t);
  const preview = lab.propose();
  const daemon = await lab.start(['--offline']);
  lab.architecture.blocks[0].name = 'Printer engine';
  lab.save();
  assert.equal(lab.propose({}, preview.revision, 1).code, 'staleChange');
  const next = lab.propose();
  const file = join(lab.root, lab.first);
  writeFileSync(file, lab.old.replace('13 mm', '25 mm'));
  assert.equal(lab.propose({}, next.revision, 1).code, 'staleChange');
  const viewer = await connectViewer(lab, daemon);
  const response = await viewer('/v1/tickets/' + lab.ticket + '/changes/preview', message(lab.input, preview.base.sha256));
  assert.equal(response.status, 409);
  assert.equal((await response.json()).code, 'staleChange');
  assert.deepEqual(lab.spec(['proposals', '--ticket', lab.ticket]).proposals, []);
  assert.equal(readFileSync(file, 'utf8'), lab.old.replace('13 mm', '25 mm'));
});

test('reject links out of the ticket and changes to a saved proposal', async t => {
  const lab = approvedLab(t);
  const plan = lab.propose();
  await lab.start(['--offline']);
  const dir = join(lab.knowledge, 'tickets', lab.ticket, 'changes');
  const outside = join(lab.home, 'elsewhere');
  mkdirSync(outside);
  symlinkSync(outside, dir, 'dir');
  assert.equal(lab.propose({}, plan.revision, 1).code, 'unsafePath');
  assert.deepEqual(readdirSync(outside), []);
});

test('detect altered proposal bytes in the original worker', async t => {
  const lab = approvedLab(t);
  const plan = lab.propose();
  await lab.start(['--offline']);
  const { id } = lab.propose({}, plan.revision);
  const file = join(lab.knowledge, 'tickets', lab.ticket, 'changes', id + '.yaml');
  writeFileSync(file, readFileSync(file, 'utf8').replace('17 mm', '19 mm'));
  assert.equal(lab.spec(['proposals', '--ticket', lab.ticket], 1).code, 'changedProposal');
  assert.equal(lab.propose({}, plan.revision, 1).code, 'changedProposal');
});

test('recover the exact export after interruption without overwriting another edit', async t => {
  const lab = approvedLab(t);
  const plan = lab.propose();
  const daemon = await lab.start(['--offline']);
  lab.spec(['proposals', '--ticket', lab.ticket]);
  const db = new DatabaseSync(join(lab.home, 'runtime/runtime.sqlite'));
  db.exec(`CREATE TRIGGER stop_export BEFORE UPDATE OF pending ON document_exports
    BEGIN SELECT RAISE(ABORT, 'crash after export'); END`);
  lab.propose({}, plan.revision, 1);
  const { name, pending } = db.prepare('SELECT * FROM document_exports').get();
  const { result } = db.prepare('SELECT * FROM commands WHERE id = ?').get(plan.revision);
  db.exec('DROP TRIGGER stop_export');
  db.close();
  const file = join(lab.knowledge, 'tickets', lab.ticket, 'changes', name);
  assert.equal(readFileSync(file, 'utf8'), pending);
  lab.invoke(['stop']);
  await daemon.closed;
  writeFileSync(file, 'another edit');
  await lab.start(['--offline']);
  assert.equal(lab.propose({}, plan.revision, 1).code, 'changedProposal');
  assert.equal(readFileSync(file, 'utf8'), 'another edit');
  writeFileSync(file, pending);
  assert.deepEqual(lab.propose({}, plan.revision), JSON.parse(result));
  assert.equal(lab.spec(['proposals', '--ticket', lab.ticket]).proposals.length, 1);
});
