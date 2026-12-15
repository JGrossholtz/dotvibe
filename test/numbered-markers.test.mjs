import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from './helpers.mjs';
import { specSource, criteria } from '../dist/packages/core/requirements.js';
import { specTree } from '../dist/packages/core/spec-tree.js';
import { parseSpecLink } from '../dist/packages/core/spec-link.js';
import { trailers } from '../dist/packages/core/revisions.js';

const path = 'DEVICE-MANAGEMENT.FIRMWARE-UPDATE:INSTALL.LOW-BATTERY';
const marker = 'REQ-0143-' + path;
const source = value => specSource('device.md', '---\nid: SPEC-0013\ntitle: Update\nstatus: draft\nrevision: 1\n---\n# [SPEC-0013-DEVICE-MANAGEMENT.FIRMWARE-UPDATE] Update\n\n' + value);
const heading = key => '## [' + key + '] — Block the update\n\nWait for charge.\n';

test('DV-342 · moves keep the numeric key and history, links and duplicates use that key', () => {
  const tree = specTree([source(heading(marker))]);
  assert.equal(tree.owners.get('REQ-0143')?.id, 'SPEC-0013');
  assert.equal(tree.show(marker).requirement, 'REQ-0143');
  assert.equal(tree.list('LOW-BATTERY').matches[0].requirement, 'REQ-0143');
  const moved = 'REQ-0143-POWER:UPDATE';
  assert.equal(specTree([source(heading(moved))]).show(marker).requirement, 'REQ-0143');
  assert.throws(() => specTree([source(heading(marker) + heading(moved))]), {code:'specDuplicate'});
  assert.equal(parseSpecLink('#spec=SPEC-0013-DEVICE-MANAGEMENT.FIRMWARE-UPDATE&requirement=' + marker).requirement, 'REQ-0143');
  assert.deepEqual(trailers('test\n\nSpec: SPEC-0013-DEVICE-MANAGEMENT.FIRMWARE-UPDATE\nRequirement: [' + marker + ']\n'),
    { tickets: [], specs: ['SPEC-0013'], requirements: ['REQ-0143'] });
  assert.equal([...criteria(heading('REQ-OLD-001'))][0].id, 'REQ-OLD-001');
});

test('DV-342 · independent counters survive deletion, restart, four-digit overflow and separate projects', async t => {
  const { markerBook } = await import('../dist/packages/core/marker-book.js');
  const { repo, root, git } = fixture(t);
  const dir = join(repo,'.vibe/docs/specs');
  mkdirSync(dir,{recursive:true});
  const file = join(dir,'prior.md');
  writeFileSync(file,source(heading('REQ-9999-DEVICE:INSTALL')).raw);
  git('add','-f',file);
  git('commit','-m','Prior identifiers');
  rmSync(file);
  git('add','-u',file);
  git('commit','-m','Retire prior IDs');
  const db = new DatabaseSync(join(root,'reserved.sqlite'));
  const book = markerBook(db,{repo,knowledge:join(repo,'.vibe')});
  assert.equal(book('SPEC','DEVICE','domain'), 'SPEC-0014-DEVICE');
  assert.equal(book('REQ',path,'behavior'), 'REQ-10000-' + path);
  db.close();
  const next = new DatabaseSync(join(root,'reserved.sqlite'));
  t.after(()=>next.close());
  const again = markerBook(next,{repo,knowledge:join(repo,'.vibe')});
  assert.equal(again('REQ','POWER:UPDATE','behavior'), 'REQ-10000-POWER:UPDATE');
  assert.equal(again('REQ','POWER:UPDATE','distinct'), 'REQ-10001-POWER:UPDATE');
  const other = fixture(t).repo;
  assert.equal(markerBook(next,{repo:other,knowledge:join(other,'.vibe')})('REQ','POWER:UPDATE','distinct'), 'REQ-0001-POWER:UPDATE');
});

test('DV-342 · trace mark resolves the stable key and writes both readable markers', async t => {
  const {repo,knowledge,git,run} = fixture(t);
  const dir=join(knowledge,'docs/specs');
  mkdirSync(dir,{recursive:true});
  writeFileSync(join(dir,'device.md'),source(heading(marker)).raw);
  mkdirSync(join(repo,'tests'), {recursive:true});
  const file='tests/update.test.ts';
  writeFileSync(join(repo,file),'test();\n');
  git('add',file);
  const comment = '// [SPEC-0013-DEVICE-MANAGEMENT.FIRMWARE-UPDATE] ['+marker+']';
  assert.equal(run(['trace','mark','REQ-0143',file]).comment,comment);
  assert.equal(run(['trace','mark',marker,file,'--apply']).changed,true);
  assert.equal(git('grep','-F','[REQ-0143-', '--',file),file+':'+comment);
});
