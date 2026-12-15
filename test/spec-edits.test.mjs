import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { discussionLab, linux } from './discussion.mjs';
import { until } from './runner.mjs';
import { inspectSpec } from './corrections.mjs';
import { message } from './conversation.mjs';
import { browserLab, browserOptions } from './browser.mjs';
import { command } from './helpers.mjs';

const path = '.vibe/docs/specs/button.md';
const body = '## [REQ-BUTTON-001] — Hold\n\nRepeat while held.\n';
const raw = '---\nid: SPEC-BUTTON-001\ntitle: Button\nrevision: 1\nstatus: draft\n---\n' + body;

async function review(t) {
  const lab = await discussionLab(t,'edit');
  const root = lab.workspace.path;
  const git = (...args) => command(root,'git',args).stdout.trimEnd();
  mkdirSync(join(root,'.vibe/docs/specs'),{recursive:true});
  writeFileSync(join(root,path),raw);
  git('add',path);
  git('commit','-m','Initial behavior');
  const head = git('rev-parse','HEAD');
  const plan=lab.discuss();
  assert.equal(plan.access,'project_read_spec_edit');
  const result=await until(lab,lab.discuss(plan.revision).run_id);
  assert.equal(result.status,'completed',result.reason);
  const review=await inspectSpec(lab);
  assert.equal(review.gate,'awaiting_approval');
  assert.match(review.latest.edits[0].patch,/\+Stop on release/);
  assert.equal(git('rev-parse','HEAD'),head);
  assert.equal(git('status','--porcelain'),'');
  assert.equal(readFileSync(join(root,path),'utf8'),raw);
  const grant=message({decision:'approve',proposal:review.latest.id},review.latest.revision);
  return {lab,root,git,head,approve:()=>lab.viewer('/v1/tickets/'+lab.id+'/specification/approve',grant)};
}

test('DV-327 · review a real edit, restart, approve exactly once and keep the source branch unchanged',linux,async t=>{
  const {lab,root,git,head,approve}=await review(t);
  await lab.disconnect();
  await lab.connect();
  const response=await approve();
  const saved=await response.json();
  assert.equal(response.status,201,JSON.stringify(saved));
  assert.equal(saved.approved_commit,git('rev-parse','HEAD'));
  assert.equal(git('rev-parse','HEAD^'),head);
  assert.equal(git('diff','--name-only',head),path);
  assert.match(git('log','-1','--format=%B'),/Requirement: REQ-BUTTON-001/);
  assert.match(readFileSync(join(root,path),'utf8'),/revision: 2[\s\S]*Stop on release/);
  assert.equal(git('status','--porcelain'),'');
  assert.equal((await inspectSpec(lab)).gate,'approved');
  assert.deepEqual(await (await approve()).json(),saved);
  assert.equal(git('rev-parse','HEAD'),saved.approved_commit);
  assert.equal(lab.git('rev-parse','HEAD'),lab.workspace.base);
  assert.equal(existsSync(join(lab.repo,path)),false);
  writeFileSync(join(root,'button.txt'),'unexpected edit');
  assert.equal((await inspectSpec(lab)).gate,'stale');
  await lab.disconnect();
});

test('DV-327 · stale edits cannot be committed',linux,async t=>{
  const {lab,root,git,head,approve}=await review(t);
  writeFileSync(join(root,path),'owner edit');
  assert.equal((await approve()).status,409);
  assert.equal(git('rev-parse','HEAD'),head);
  assert.equal(readFileSync(join(root,path),'utf8'),'owner edit');
  await lab.disconnect();
});

test('DV-327 · review the actual changed lines and commit from the ticket', {skip:linux.skip || browserOptions.skip}, async t=>{
  const {lab,git,head}=await review(t);
  const {browser,snapshot}=await browserLab(t,'DV-327');
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  page.setDefaultTimeout(7500);
  await page.goto(lab.invoke(['view']).url);
  await page.getByRole('button',{name:/Choose a paper size/}).click();
  const panel=page.getByRole('region',{name:'Specification review'});
  await panel.getByRole('button',{name:'Review changes'}).click();
  assert.match(await panel.innerText(),/button\.md/);
  const patch=panel.getByRole('region',{name:path});
  assert.match(await patch.textContent(),/-Repeat while held\.\n\+Stop on release\./);
  const approve=panel.getByRole('button',{name:'Approve and commit'});
  assert.equal(await approve.isDisabled(),true);
  assert.equal(git('rev-parse','HEAD'),head);
  await snapshot(page,'pending');
  await panel.getByRole('checkbox').check();
  await approve.click();
  await panel.getByText('Approved',{exact:true}).waitFor();
  const commit=git('rev-parse','HEAD');
  assert.notEqual(commit,head);
  await panel.getByText(commit.slice(0,12),{exact:true}).waitFor();
  await lab.disconnect();
});

test('DV-327 · draft a new specification and child, reject scope violations and preserve identifiers', async t=>{
  const { DatabaseSync } = await import('node:sqlite');
  const { fixture } = await import('./helpers.mjs');
  const { projectSources } = await import('../dist/packages/core/project-sources.js');
  const { specEditor, previewEdits, commitEdits } = await import('../dist/packages/core/spec-edits.js');
  const {repo,root,git}=fixture(t);
  const base=git('rev-parse','HEAD');
  const branch='dotvibe/test-spec';
  const work=join(root,'isolated');
  git('worktree','add','-b',branch,work,base);
  const src=projectSources({repo,knowledge:join(repo,'.vibe')},base);
  const editor=specEditor(src);
  const edit=(path,before,after)=>editor.call('edit_specification',{path,before,after});
  for (const bad of ['button.txt','.vibe/docs/specs/../x.md','.vibe/docs/arch/plan.md','.vibe/docs/specs/.env.md']) {
    assert.throws(()=>specEditor(src).call('edit_specification',{path:bad,before:'',after:raw}),{code:'invalidChange'});
  }
  assert.throws(()=>edit(path,'',raw.replace('draft','approved')),{code:'invalidChange'});
  assert.equal(edit(path,'',raw).revision,1);
  assert.throws(()=>edit(path,'REQ-BUTTON-001','REQ-BUTTON-999'),{code:'invalidChange'});
  assert.throws(()=>edit(path,'Repeat','sk-1234567890123456'),{code:'invalidChange'});
  assert.equal(edit(path,'Repeat','Repeat once').revision,1);
  assert.match(editor.call('read_source',{path}).text,/Repeat once/);
  const child='.vibe/docs/specs/button/release.md';
  edit(child,'',raw.replace('title: Button','parent: SPEC-BUTTON-001\ntitle: Release')
    .replace('SPEC-BUTTON-001','SPEC-RELEASE-001').replace('REQ-BUTTON-001','REQ-RELEASE-001'));
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const key=editor.save(db);
  const changes=previewEdits(db,key);
  assert.deepEqual(changes.map(e=>e.path),[path,child]);
  assert.match(changes[0].patch,/\+Repeat once/);
  assert.match(changes[0].patch,/^diff --git a\/\.vibe\/docs\/specs\/button.md b\/\.vibe\/docs\/specs\/button.md/);
  assert.match(changes[0].patch,/--- \/dev\/null/);
  const partial=specEditor(src);
  partial.call('edit_specification',{path,before:'',after:raw});
  assert.throws(()=>partial.call('edit_specification',{path:child,before:'',after:'broken'}));
  assert.throws(()=>partial.save(db),{code:'invalidChange'});
  const applied=commitEdits(db,key,{path:work,branch,id:'DV-327',base},base);
  assert.equal(git('rev-parse',branch),applied.commit);
  assert.equal(git('rev-parse','HEAD'),base);
  assert.deepEqual(git('diff','--name-only',base,branch).split('\n'),[path,child]);
});
