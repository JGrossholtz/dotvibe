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

test('DV-342 · a ticket agent proposes names, the worker supplies the numbers and preserves them on rename', async t => {
  const { projectSources } = await import('../dist/packages/core/project-sources.js');
  const { specEditor, previewEdits } = await import('../dist/packages/core/spec-edits.js');
  const {repo,knowledge,git} = fixture(t);
  const project={repo,knowledge};
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const editor=specEditor(projectSources(project,git('rev-parse','HEAD')),project,db);
  const file='.vibe/docs/specs/update.md';
  const propose=(before,after)=>editor.call('edit_specification',{path:file,before,after});
  const draft = source(heading('REQ-NEW-'+path)).raw.replace('SPEC-0013','SPEC-NEW-DEVICE-MANAGEMENT.FIRMWARE-UPDATE').replace('# [SPEC-0013-', '# [SPEC-NEW-');
  assert.equal(propose('',draft).id,'SPEC-0001');
  const text=editor.call('read_source',{path:file}).text;
  assert.ok(text.includes('[REQ-0001-'+path+']'));
  assert.ok(text.includes('[SPEC-0001-DEVICE-MANAGEMENT.FIRMWARE-UPDATE]'));
  propose('REQ-0001-'+path,'REQ-0001-POWER:UPDATE');
  const changes = previewEdits(db,editor.save(db));
  assert.deepEqual(changes[0].requirements,['REQ-0001']);
  assert.match(changes[0].patch,/REQ-0001-POWER:UPDATE/);
});

test('DV-342 · old observations keep their lineage when a second pass omits the repeated name', async () => {
  const {consolidate} = await import('../dist/packages/core/functional.js');
  const facts = Array.from({ length: 49 }, (_, i) => ({ id: i + 1, observation: 'Prior observation ' + i }));
  const outcome = await consolidate(facts,async rows=>{
    if ('observation' in rows[0]) return rows[0].id+' | Update | Condition '+rows[0].id+' | '+path;
    assert.equal(rows[1].path,path);
    return '1,2 | Update | Installation stops on low battery.';
  },()=>{});
  assert.equal(outcome[0].path,path);
  assert.deepEqual(outcome[0].ids,[1,49]);
});

test('DV-342 · invalid names and a model-supplied number cannot redefine an existing key', async () => {
  const {consolidate} = await import('../dist/packages/core/functional.js');
  const rows = await consolidate([{id:1,observation:'Prior observation'}],async()=>[
    '1 | Update | Bad name | DEVICE..UPDATE:INSTALL',
    '1 | Update | Forged number | REQ-0143-DEVICE:INSTALL',
    '1 | Update | Require power | DEVICE:INSTALL'
  ].join('\n'),()=>{});
  assert.deepEqual(rows.map(row=>row.path), ['DEVICE:INSTALL']);
});
