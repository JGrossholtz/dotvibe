import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {chmodSync,mkdtempSync,mkdirSync,existsSync,writeFileSync,readFileSync,rmSync,statSync,symlinkSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {once} from 'node:events';

const linux={skip:process.platform!=='linux'};
const cli=resolve('dist/apps/cli/dotvibe.js');
function lab(t) {
  const root=mkdtempSync(join(tmpdir(),'dotvibe-xdg-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const env={PATH:process.env.PATH,HOME:root,NODE_NO_WARNINGS:'1',XDG_RUNTIME_DIR:join(root,'run')};
  mkdirSync(env.XDG_RUNTIME_DIR,{mode:0o700});
  const repo=join(root,'demo');
  mkdirSync(repo,{mode:0o755});
  const git=(...args)=>execFileSync('git',args,{cwd:repo,env,encoding:'utf8'}).trim();
  git('init','-b','main');
  writeFileSync(join(repo,'README.md'),'Test');
  git('add','README.md');
  git('-c','user.name=Tester','-c','user.email=test@example.invalid','commit','-qm','Initial');
  const run=(...args)=>JSON.parse(execFileSync(process.execPath,[cli,...args,'--json'],{cwd:repo,env,encoding:'utf8',stdio:'pipe'}));
  async function start() {
    const child=spawn(process.execPath,[cli,'start','--offline'],{cwd:repo,env,stdio:'ignore'});
    const closed=once(child,'close');
    try {
      for (let i=0;i<50 && child.exitCode===null;i++) {
        await delay(80);
        try { const status=run('status'); return {status,close:async()=>{run('stop'); await closed;}}; } catch {}
      }
      throw Error('Worker failed to start');
    } finally { t.after(()=>child.kill()); }
  }
  return {root,repo,env,git,run,start};
}

test('DV-347 · Linux defaults isolate clones and share linked worktrees without writing on preview',linux,t=>{
  const {root,repo,git,env,run}=lab(t);
  env.XDG_DATA_HOME='relative';
  env.XDG_CONFIG_HOME='';
  const paths=run('paths');
  assert.match(paths.key,/^demo-[a-f0-9]{12}$/);
  for(const [kind,base] of Object.entries({config:'.config',data:'.local/share',cache:'.cache',state:'.local/state',runtime:'run'})) {
    assert.equal(paths[kind],join(root,base,'dotvibe/projects',paths.key));
  }
  assert.equal(run('init').registry.path,join(paths.config,'projects.yaml'));
  assert.ok(!existsSync(paths.config) && !existsSync(paths.data));
  const other=join(root,'other/demo');
  git('clone','-q',repo,other);
  assert.notEqual(run('paths','--repo',other).data,paths.data);
  const linked=join(root,'linked');
  git('worktree','add','--detach',linked);
  assert.deepEqual(run('paths','--repo',linked),paths);
  env.DOTVIBE_HOME=join(root,'custom');
  assert.equal(run('paths').database,join(env.DOTVIBE_HOME,'runtime/runtime.sqlite'));
  assert.equal(run('paths','--home',root).data,root);
});

test('DV-347 · custom XDG bases keep the database and sandbox across daemon restarts',linux,async t=>{
  const {root,env,run,start,git}=lab(t);
  for(const name of ['DATA','CONFIG','STATE','CACHE']) env['XDG_'+name+'_HOME']=join(root,name);
  delete env.XDG_RUNTIME_DIR;
  const paths=run('paths');
  assert.equal(paths.runtime,join(paths.state,'runtime'));
  assert.equal(paths.database,join(root,'DATA/dotvibe/projects',paths.key,'runtime.sqlite'));
  run('init','--apply');
  assert.ok(existsSync(join(paths.config,'projects.yaml')));
  const managed=join(paths.data,'audits/abc123def456');
  git('worktree','add','--detach',managed);
  assert.deepEqual(run('paths','--repo',managed),paths);
  const first=await start();
  assert.ok(existsSync(join(paths.config,'worker.yaml')));
  assert.ok(existsSync(join(paths.runtime,'daemon.json')));
  assert.equal(statSync(paths.data).mode & 0o077,0);
  assert.ok(existsSync(paths.database));
  const url=new URL(run('view','--allow-spec').url);
  const code=new URLSearchParams(url.hash.slice(1)).get('connect');
  const session=await fetch(url.origin+'/v1/session',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code})});
  const headers={authorization:'Bearer '+(await session.json()).token};
  const endpoint=url.origin+'/v1/sandbox';
  const scope=await (await fetch(endpoint,{headers})).json();
  const response=await fetch(endpoint,{method:'POST',headers:{...headers,'content-type':'application/json','if-match':'"'+scope.revision+'"','idempotency-key':crypto.randomUUID()},body:JSON.stringify({paths:['/usr/bin'],extra:[]})});
  assert.equal(response.status,200);
  assert.match(readFileSync(join(paths.config,'sandbox.yaml'),'utf8'),/usr\/bin/);
  await first.close();
  assert.equal(existsSync(join(paths.runtime,'daemon.json')),false);
  rmSync(paths.cache,{force:true,recursive:true});
  const second=await start();
  assert.equal(first.status.worker.id,second.status.worker.id);
  await second.close();
  assert.ok(!existsSync(join(root,'.dotvibe')));
});

test('DV-347 · shared cache, unsafe roots and public runtime directories',linux,t=>{
  const {root,repo,env,run}=lab(t);
  chmodSync(repo,0o755); env.XDG_RUNTIME_DIR=repo; // public directory
  assert.equal(run('paths').runtime,join(run('paths').state,'runtime'));
  env.XDG_CACHE_HOME=join(root,'.local/share');
  assert.throws(()=>run('init','--apply'));
  delete env.XDG_CACHE_HOME;
  env.XDG_CONFIG_HOME=repo;
  assert.throws(()=>run('init','--apply'));
  delete env.XDG_CONFIG_HOME;
  const config=run('paths').config;
  mkdirSync(join(config,'..'),{recursive:true});
  symlinkSync(repo,config);
  assert.throws(()=>run('init','--apply'));
  assert.ok(!existsSync(join(repo,'.vibe')));
});

function trial(t) {
  const fixture=lab(t);
  const {root,repo,env,run}=fixture;
  writeFileSync(join(root,'dotvibe'),'#!/bin/sh\nexec "'+process.execPath+'" "'+cli+'" "$@"\n',{mode:0o755});
  env.PATH=root+':'+env.PATH;
  run('init','--apply');
  const reset=()=>execFileSync('python3',[resolve('tools/reset-project.py')],{cwd:repo,env,stdio:'pipe',encoding:'utf8'});
  return {...fixture,reset,paths:run('paths')};
}

test('DV-347 · repeated trial reset keeps local edits, backs up knowledge and retires only merged audits',linux,t=>{
  const {repo,git,run,reset,paths}=trial(t);
  const head=git('rev-parse','HEAD');
  const audit=join(paths.data,'audits/abc123def456');
  git('worktree','add','-qb','dotvibe/audit-abc123def456',audit);
  writeFileSync(join(repo,'README.md'),'Edited');
  writeFileSync(join(repo,'.vibe/notes.md'),'Trial notes');
  try {
    const output=reset();
    const backup=output.match(/^Backup (.*)$/m)?.[1];
    assert.equal(readFileSync(join(backup,'knowledge/notes.md'),'utf8'),'Trial notes');
    assert.ok(!existsSync(audit));
    assert.equal(git('branch','--list','dotvibe/audit-*'),'');
    assert.ok(output.includes('http://127.0.0.1:'));
    const first=run('status').worker.id;
    reset();
    assert.notEqual(run('status').worker.id,first);
    assert.equal(readFileSync(join(repo,'README.md'),'utf8'),'Edited');
    assert.equal(git('rev-parse','HEAD'),head);
    assert.ok(!existsSync(join(repo,'.vibe/notes.md')));
  } finally {try { run('stop'); } catch {}}
});

test('DV-347 · reset refuses tracked knowledge and dirty or unmerged audit work',linux,t=>{
  const {repo,git,reset,paths}=trial(t);
  const audit=join(paths.data,'audits/abc123def456');
  git('worktree','add','-qb','dotvibe/audit-abc123def456',audit);
  writeFileSync(join(audit,'README.md'),'Unique');
  assert.throws(reset,/changed audit/i);
  git('-C',audit,'-c','user.name=Tester','-c','user.email=test@example.invalid','commit','-qam','Unmerged');
  assert.throws(reset,/unmerged/i);
  git('add','.vibe/project.yaml');
  assert.throws(reset,/tracked knowledge/i);
  assert.ok(existsSync(join(repo,'.vibe/project.yaml')));
  assert.equal(readFileSync(join(audit,'README.md'),'utf8'),'Unique');
});
