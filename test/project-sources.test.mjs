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
