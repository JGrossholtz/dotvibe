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

test('DV-344 · read a linked checkout, Git and selected tools with private scratch space', {skip: process.platform!=='linux'}, async t=>{
  const {sandboxSettings,workspaceTools}=await import('../dist/packages/core/sandbox.js');
  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const {repo,root,knowledge,git}=fixture(t);
  const project={repo,knowledge};
  const home=join(root,'worker');
  mkdirSync(home);
  const path=join(root,'tree');
  git('worktree','add','--detach',path,'HEAD');
  const extra=join(root,'extras');
  mkdirSync(extra);
  writeFileSync(join(extra,'help'),'reference');
  writeFileSync(join(root,'outside'),'private');
  const settings=sandboxSettings(db,project,home);
  assert.throws(()=>settings.save(['/'],[]));
  assert.throws(()=>settings.save([], [root]));
  const grant=settings.save(['/usr/bin'],[extra]);
  assert.deepEqual(sandboxSettings(db,project,home).current(),grant);
  const tools=workspaceTools(grant,path,repo);
  const run=command=>tools.call('workspace_shell',{command});
  const result=await run(`git rev-parse HEAD && cat button.txt && cat '${extra}/help' && test ! -f '${root}/outside' && touch /tmp/probe`);
  assert.equal(result.exit,0,JSON.stringify(result));
  assert.ok(result.output.includes(git('rev-parse','HEAD')));
  assert.ok(result.output.includes('reference'));
  assert.notEqual((await run('touch button.txt')).exit,0);
  assert.notEqual((await run('git branch unauthorized')).exit,0);
  assert.equal(existsSync('/tmp/probe'),false);
});

test('DV-344 · populate the pinned local submodule without moving its active checkout',async t=>{
  const {populateModules}=await import('../dist/packages/core/sandbox.js');
  const {repo,root,git}=fixture(t);
  const original=fixture(t);
  git('-c','protocol.file.allow=always','submodule','add',original.repo,'lib');
  git('commit','-qm','Link library');
  const pinned=git('-C','lib','rev-parse','HEAD');
  const path=join(root,'isolated');
  git('worktree','add','--detach',path,'HEAD');
  writeFileSync(join(repo,'lib/button.txt'),'unpublished');
  populateModules(repo,path);
  populateModules(repo,path);
  assert.equal(git('-C',join(path,'lib'),'rev-parse','HEAD'),pinned);
  assert.notEqual(readFileSync(join(path,'lib/button.txt'),'utf8'),'unpublished');
});

test('DV-348 · sandbox agents can look up checkout documentation without edit permissions',{skip:process.platform!=='linux'},async t=>{
  const {workspaceTools}=await import('../dist/packages/core/sandbox.js');
  const {repo}=fixture(t);
  const root=join(repo,'.vibe/docs/specs');
  mkdirSync(root,{recursive:true});
  writeFileSync(join(root,'bill.md'),'---\nid: SPEC-BILL-001\nrevision: 1\nstatus: draft\ntitle: Bills\n---\n## [REQ-BILL-001] — Pay a bill\nShow a receipt.');
  const tools=workspaceTools({paths:[],extra:[]},repo,repo);
  assert.match((await tools.call('documentation',{action:'show',id:'REQ-BILL-001'})).text,/receipt/);
  assert.ok(!tools.tools.some(t=>t.name==='edit_documentation'));
});
