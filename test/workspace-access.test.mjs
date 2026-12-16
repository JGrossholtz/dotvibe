import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import {fixture} from './helpers.mjs';

test('DV-343 · same title, stable separate checkouts and readable names', t=>{
  const {root,run}=fixture(t);
  const open=id=>run(['ticket','open',id,'--home',join(root,'worker')]);
  const create=()=>run(['ticket','create','--type','prototype','--branch','trial','--title','Find a clinic']);
  const a=create(), b=create();
  const first=open(a.id);
  assert.match(basename(first.path),/^Find_a_clinic_/);
  assert.notEqual(open(b.id).path,first.path);
  assert.equal(open(a.id).path,first.path);
});
test('DV-343 · commit guide references resolve with the ticket',async()=>{
  const {trailers}=await import('../dist/packages/core/revisions.js');
  const guide=readFileSync('templates/agents/commits.md','utf8');
  assert.match(guide,/100 words/);
  const example=guide.split('```text\n')[1].split('```')[0];
  assert.deepEqual(trailers(example),{tickets:['DV-123'],specs:['SPEC-0001'],requirements:['REQ-0002']});
});
