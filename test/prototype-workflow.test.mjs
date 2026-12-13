import test from 'node:test';
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { changeTicket } from './pins.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { choosePaper } from './prepare.mjs';

test('the pinned prototype route preserves its manual destination and required rechecks', async t => {
  const lab = await choosePaper(t);
  const route = lab.invoke(['workflow', 'show', '--ticket', lab.id]);
  const handoff = route.stages.find(s => s.id === 'handoff');
  assert.equal(handoff.migrate_to, 'standard-sdd');
  assert.deepEqual(handoff.recheck, ['requirements', 'changes', 'tests', 'independent_review', 'human_approval']);
  const path = join(lab.knowledge, 'workflows/prototype.yaml');
  const source = parse(readFileSync(path, 'utf8'));
  source.stages.at(-1).recheck = ['tests', 'tests'];
  writeFileSync(path, stringify(source));
  assert.equal(lab.invoke(['workflow', 'show', '--workflow', 'prototype'], 1).code, 'invalidStage');
  assert.deepEqual(lab.invoke(['workflow', 'show', '--ticket', lab.id]), route);
});

test('an older snapshot recovers omitted fields only from the identical prototype definition', async t => {
  const lab = await choosePaper(t);
  const old = lab.invoke(['workflow', 'show', '--ticket', lab.id]);
  const step = old.stages.find(s => s.id === 'handoff');
  delete step.recheck;
  delete step.migrate_to;
  const bytes = stringify(old, { compat: 'yaml-1.1' });
  const digest = hash('sha256', bytes);
  writeFileSync(join(lab.knowledge, 'workflows/revisions', digest + '.yaml'), bytes);
  changeTicket(lab, { workflow_snapshot: digest });
  assert.equal(lab.invoke(['workflow', 'show', '--ticket', lab.id]).stages.at(-1).migrate_to, 'standard-sdd');
  const path = join(lab.knowledge, 'workflows/prototype.yaml');
  writeFileSync(path, readFileSync(path, 'utf8').replace('standard-sdd', 'another-flow'));
  assert.equal(lab.invoke(['workflow', 'show', '--ticket', lab.id]).stages.at(-1).migrate_to, undefined);
});
