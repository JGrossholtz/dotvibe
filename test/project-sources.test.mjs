import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { command, fixture } from './helpers.mjs';
import { discussionLab, linux } from './discussion.mjs';
import { until } from './runner.mjs';
import { changeTicket } from './pins.mjs';
import { fingerprint } from '../dist/packages/core/fingerprint.js';

test('DV-327 · include pinned modules, keep private paths and unrelated checkouts out of source reads', async t => {
  const { root, repo, git } = fixture(t);
  const local = join(root, 'module');
  mkdirSync(local);
  const sub = (...args) => command(local, 'git', args).stdout.trimEnd();
  sub('init', '-b', 'main');
  sub('config','user.name','Test'); sub('config','user.email','fixture@example.test');
  writeFileSync(join(local,'firmware.c'),'pinned firmware');
  sub('add','.'); sub('commit','-m','pin');
  git('-c','protocol.file.allow=always','submodule','add',local,'device');
  for (const [file, text] of [['.env','hidden'], ['source.ts','public code'], ['tokens.ts','sk-1234567890123456789']]) {
    writeFileSync(join(repo,file),text);
  }
  symlinkSync('source.ts', join(repo,'link'));
  git('add','.'); git('commit','-m','test project');
  const pin = git('rev-parse','HEAD');
  const work = join(root,'ticket');
  git('worktree','add','--detach',work,pin);
  writeFileSync(join(repo,'device/firmware.c'),'unreviewed drift');
  assert.equal(fingerprint({ path: work, base: pin }).candidate,pin);
  const { projectSources } = await import('../dist/packages/core/project-sources.js');
  const src = projectSources({repo, knowledge:join(repo,'.vibe')}, pin);
  const read = path => src.call('read_source',{path});
  assert.equal(read('device/firmware.c').text,'pinned firmware');
  assert.deepEqual(src.call('project_files',{contains:'FIRMWARE'}).paths,['device/firmware.c']);
  assert.equal(read('source.ts').text,'public code');
  assert.deepEqual(src.call('project_files',{contains:'1234567890123456789'}).paths,[]);
  assert.deepEqual(src.call('project_files',{contains:'no-match-in-project'}).paths,[]);
  for (const path of ['link','.git/config','.env','tokens.ts','../source.ts','/etc/passwd','device/../source.ts']) {
    assert.throws(() => read(path), {code:'providerScope'});
  }
  assert.throws(() => src.call('edit_specification',{}),{code:'providerScope'});
});

test('DV-327 · the protocol peer sees the bug type, can read unlinked source, and cannot issue a shell command', linux, async t => {
  const lab=await discussionLab(t,'source');
  changeTicket(lab,{type:'bug'});
  const preview=lab.discuss();
  assert.equal(preview.project_sources?.revision,lab.workspace.base);
  const result=await until(lab,lab.discuss(preview.revision).run_id);
  assert.equal(result.status,'completed',result.reason);
  assert.equal(result.output.text,'Read button behavior.');
  assert.doesNotMatch(JSON.stringify(lab.runs()),/held=repeat/);
  await lab.disconnect();
});

test('DV-327 · an independent reviewer can inspect permitted sources without the developer session or edit tool', linux, async t => {
  const { runnerLab } = await import('./runner.mjs');
  const { feature } = await import('./conversation.mjs');
  const { readFileSync } = await import('node:fs');
  const { parse, stringify } = await import('yaml');
  const lab=runnerLab(t,'review-source');
  const registry=parse(readFileSync(lab.registry,'utf8'));
  Object.assign(registry.profiles.find(p=>p.id==='reviewer'),{runner:'codex',provider:'openai',model:'fixture-a'});
  writeFileSync(lab.registry,stringify(registry));
  const {id}=feature(lab);
  lab.invoke(['ticket','open',id]);
  changeTicket({ticket:join(lab.knowledge,'tickets',id,'ticket.md')},{stage:'review',status:'awaiting_review'});
  const daemon=await lab.start(['--offline']);
  const ask=grant=>lab.invoke(['ticket','ask',id,'--text','Choose a paper size',...(grant?['--authorize',grant]:[])]);
  const plan=ask();
  assert.equal(plan.profile,'reviewer');
  assert.equal(plan.access,'project_read');
  const result=await until({runs:()=>lab.invoke(['ticket','runs',id])},ask(plan.revision).run_id);
  assert.equal(result.status,'completed',result.reason);
  assert.equal(result.discussion,undefined);
  assert.equal(result.implementation,undefined);
  lab.invoke(['stop']);
  await daemon.closed;
});

test('DV-344 · a configured ticket analyst sees the worktree and a sandbox-specific scope', linux, async t => {
  const {connectViewer,message}=await import('./conversation.mjs');
  const lab=await discussionLab(t,'sandbox');
  const owner=await connectViewer(lab,lab.connection(),['--allow-spec']);
  const before=lab.discuss();
  const scope=await (await owner('/v1/sandbox')).json();
  assert.equal((await owner('/v1/sandbox',message({paths:['/usr/bin'],extra:[]},scope.revision))).status,200);
  const review=lab.discuss();
  assert.notEqual(review.revision,before.revision);
  const result=await until(lab,lab.discuss(review.revision).run_id);
  assert.equal(result.status,'completed',result.reason);
  assert.equal(result.output.text,'Read button behavior.');
  await lab.disconnect();
});
