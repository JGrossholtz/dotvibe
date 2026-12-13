// Check generated views and actions without running a browser or an agent.
import test from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const html=readFileSync(new URL('../dotvibe.html',import.meta.url),'utf8');
const source=html.split('<script>').at(-1).split('</script>')[0];

function view(hash=''){
 const el=()=>({innerHTML:'',value:'',getBoundingClientRect:()=>({top:0}),scrollIntoView(){}});
 const nodes=new Map();
 function querySelector(id){
   if(!nodes.has(id))nodes.set(id,el());
   return nodes.get(id);
 }
 const env={document:{querySelector,querySelectorAll:()=>[],addEventListener(){}},
  window:{addEventListener(){},scrollTo(){},location:{hash}},location:{hash},innerWidth:1280,innerHeight:900};
 runInNewContext(source+'\nthis.graph={issues:graphIssues,cmd:wfCmd,walk:()=>walk,add:addStage,save:saveExit,drop:dropStage,stage:stageByKey,load:readGraph,export:exportGraph,choose:wfChoose};this.show=go;this.dataSet=data;this.edit=editStage;this.snapshot=()=>draft;',env);
 return {graph:env.graph,edit:env.edit,snapshot:env.snapshot,main:()=>querySelector('#main').innerHTML,nav:()=>querySelector('#nav').innerHTML,show:env.show,data:env.dataSet};
}
test('the project opens on the release plan and separates unassigned scope',()=>{
 const ui=view();
 assert.match(ui.nav(),/Agent context/);assert.match(ui.main(),/DV-025/);
 assert.match(ui.main(),/Prototype · P0/);assert.match(ui.main(),/DV-039/);assert.match(ui.main(),/DV-026/);
 assert.equal((ui.main().match(/data-act="release"/g)||[]).length,4);
 ui.show('release','');assert.match(ui.main(),/No tickets in this group/);
 for(const id of Object.keys(ui.data.releases)){
   ui.show('release',id);assert.ok(ui.main().includes(ui.data.releases[id].name));
   assert.equal(ui.main().includes('DV-005'),id==='VER-002');
   assert.ok(ui.main().includes(ui.data.releases[id].acceptance_test));
   assert.ok(view('#'+id).main().includes(ui.data.releases[id].objective));
   if(id==='VER-004')assert.match(ui.main(),/No delivery commitment/);
 }
});
test('all ticket, spec and architecture views resolve',()=>{
 const ui=view();
 // UI-to-API contracts share one project arrow regardless of count and declaration order.
 ui.data.interfaces.reverse();
 ui.show('object','BLK-CORE');
 const shared=ui.data.interfaces.filter(e=>e.source==='BLK-UI'&&e.target==='BLK-API');
 assert.ok(shared.some(e=>e.id==='IF-08'));
 assert.match(ui.main(),new RegExp('data-act="contracts"[^>]*>'+shared.length+' interfaces<'));
 ui.show('contracts','IF-07');
 const list=ui.main().split('id="detail"').at(-1);
 for(const entry of shared)assert.ok(list.includes('data-id="'+entry.id+'"'),entry.id);
 ui.show('object','IF-08');
 assert.match(ui.main(),/Ticket attachments/);
 assert.doesNotMatch(list,/data-id="IF-04"/);
 ui.show('object','IF-07');
 assert.match(ui.main(),/Documentation review/);
 assert.match(ui.main(),/Project <span>\/<\/span> Overview/);
 ui.show('in');ui.show('list');
 assert.match(ui.main(),/data-id="IF-04"/);
 assert.doesNotMatch(ui.main(),/data-id="IF-07"/);
 ui.show('diagram');
 // Exercise a different topology with a known ID so the static drawing falls back to the full list.
 const moved=ui.data.interfaces.find(e=>e.id==='IF-07');
 const old=moved.target;
 moved.target='BLK-GIT';
 ui.show('out');
 assert.match(ui.main(),/data-act="diagram" disabled/);
 assert.match(ui.main(),/data-id="IF-07"/);
 moved.target=old;
 for(const [kind,items] of [['work',Object.values(ui.data.tickets)],['doc',Object.values(ui.data.specs)],['object',ui.data.blocks],['object',ui.data.interfaces]]){
   for(const obj of items){
     ui.show(kind,obj.id);
     assert.ok(ui.main().includes(obj.id),obj.id);assert.doesNotMatch(ui.main(),/undefined|\[object Object\]/);
   }
 }
});
test('complete ticket sections remain visible and escaped in the release plan',()=>{
 const ui=view();
 const detail=id=>{
   ui.show('work',id);
   return ui.main().split('id="workdetail"')[1].split('Agentic tests · definitions only')[0];
 };
 const project=detail('DV-025');
 assert.ok(project.includes('Current scope'));
 assert.ok(project.includes('Acceptance criteria'));
 assert.ok(project.indexOf('Current scope')>project.indexOf('Acceptance criteria'));
 assert.ok(project.includes('Only the project reader, linked files and local note command'));
 ui.data.tickets['DV-025'].body='# Title\r\n\r\nWhy?\r\n\r\nMore context.\r\n\r\n## Scope <b>\r\nFirst <img>\r\n\r\nSecond.\r\n\r\n## Acceptance criteria\r\n\r\nFinal & safe.';
 const content=detail('DV-025');
 assert.match(content,/Why\?[\s\S]*More context\.[\s\S]*Scope &lt;b&gt;[\s\S]*First &lt;img&gt;[\s\S]*Second\.[\s\S]*Acceptance criteria[\s\S]*Final &amp; safe\./);
 assert.doesNotMatch(content,/<img>|# Title/);
 ui.data.tickets['DV-025'].body='A ticket with no headings.';
 assert.match(detail('DV-025'),/A ticket with no headings\./);
 assert.doesNotMatch(detail('DV-025'),/Acceptance criteria/);
});
function recorded(ui,sha){
 const card=ui.main().split('data-commit="'+sha+'"')[1]?.split('</section>')[0];
 assert.ok(card,'No development record for '+sha);
 return card;
}
test('real development checks open through their ticket and linked specifications',()=>{
 const sha='c1bc260ea2bede6820609ce49e0ca1bc6d834cc3';
 for(const id of ['DV-205','SPEC-PROTO-001','SPEC-I18N-001']){
   const ui=view('#'+id), entry=recorded(ui,sha);
   assert.ok(entry.includes('IT-I18N-001'));
   assert.ok(entry.includes('native-DV-205-c1bc260ea2be-catalog'));
   assert.ok(entry.includes('node --test test/catalog.test.mjs'));
   assert.ok(entry.includes('9 localization checks.'));
   assert.ok(entry.includes('All three match the commit'));
   assert.equal(entry.split(sha).length,2);
   assert.ok(entry.includes('Human review'));
   assert.ok(entry.includes('Release acceptance'));
   assert.ok(entry.includes('NOT RUN'));
   assert.equal(ui.main().split('data-commit="'+sha+'"').length,2);
 }
 const ui=view('#DV-025');
 assert.ok(!ui.main().includes('data-commit="'+sha+'"'));
 ui.show('trace');
 assert.doesNotMatch(ui.main(),/data-commit=/);
});
test('development checks keep failures, a blocked attempt and its rerun separate',()=>{
 const ui=view('#DV-205');
 const failed=recorded(ui,'f6fed75aca60a64352aaf485b95477f8f873c073');
 assert.match(failed,/tag fail">FAIL</);
 assert.match(failed,/AG-205[\s\S]*?tag good">PASS</);
 assert.match(failed,/Human review[\s\S]*?tag wait">pending</);
 assert.doesNotMatch(failed,/tag good">[^<]*(?:FAIL|BLOCKED|pending|NOT RUN)/);
 ui.show('work','DV-235');
 assert.match(recorded(ui,'937e52c3f7f247a6aad8b6d20ba9b9fe8d6d054a'),/Bootstrap[\s\S]*?tag fail">FAIL</);
 ui.show('work','DV-208');
 const worker=recorded(ui,'f21fd51d2c67d7a81c8ef9b65d72709c23b3373f');
 assert.match(worker,/AG-208[\s\S]*?tag wait">BLOCKED<[\s\S]*?AG-208[\s\S]*?tag good">PASS</);
 assert.ok(worker.includes('AG-208-20261212T203544Z-f21fd51-independent'));
 assert.ok(worker.includes('AG-208-20261212T230415Z-f21fd51-independent'));
});
test('development checks preserve unknown outcomes and flag mixed inputs without rendering markup',()=>{
 const ui=view();
 const entry=ui.data.observations.find(x=>x.run_id==='native-DV-205-c1bc260ea2be-catalog');
 Object.assign(entry,{result:'PASSING <em>',subject:'<script>',human_review:'<img>',summary:'unsafe & <b>',
   command:'<do>',test_revision:'other',run_id:'<request>',release_acceptance:null});
 ui.show('work','DV-205');
 const card=recorded(ui,entry.commit);
 assert.match(card,/PASSING &lt;em&gt;/);
 assert.match(card,/&lt;script&gt;/);
 assert.match(card,/&lt;request&gt;/);
 assert.match(card,/&lt;img&gt;/);
 assert.match(card,/Recorded revisions differ/);
 assert.ok(card.includes('Not recorded'));
 assert.doesNotMatch(card,/tag good|<script>|<request>|<img>|<do>|<b>unsafe/);
 Object.assign(entry,{result:'PASS',test_revision:null});
 ui.show('work','DV-205');
 assert.match(recorded(ui,entry.commit),/Missing revision/);
 assert.doesNotMatch(recorded(ui,entry.commit),/tag good|All three match/);
});
test('session scenarios show the decisions computed by the Python policy',()=>{
 const ui=view();
 for(const [i,name] of ['first_implementation','test_action','fix_failed_test','new_worker','review','approval','unknown_launch'].entries()){
   ui.show('scenario',String(i+1));
   assert.ok(ui.main().includes('>'+ui.data.decisions[name].mode+'<'),name);
 }
});
test('all tabs render without a network or a real runner',()=>{
 const ui=view();
 for(let i=0;i<9;i++){
  ui.show('tab',String(i));assert.ok(ui.main().includes('<h1>'));assert.doesNotMatch(ui.main(),/undefined|\[object Object\]/);
 }
});
test('a project link opens the requested decision, spec or ticket',()=>{
 assert.match(view('#context').main(),/Resume implementation/);
 assert.match(view('#SPEC-CTX-001').main(),/REQ-CTX-003/);
 assert.match(view('#DV-034').main(),/MT-CTX-004/);
 assert.match(view('#unrecognized').main(),/Building dotvibe/);
});

test('workflow draft decouples the stage, profile and conversation',()=>{
 const ui=view('#workflow');
 const get=k=>ui.snapshot().stages.find(x=>x.id===k);
 assert.match(ui.main(),/Standard workflow/);
 for(const step of ui.snapshot().stages){ui.show('stage',step.id);assert.doesNotMatch(ui.main(),/undefined/)}
 ui.show('stage','fix');
 assert.equal(get('fix').agent_id,get('dev').agent_id);
 ui.edit('wf-policy','fresh');
 assert.equal(get('fix').agent_id,'developer');
 assert.equal(get('fix').session_group,undefined);
 assert.equal(get('dev').session_group,'implementation');
 ui.edit('wf-agent','');assert.equal(get('fix').mode,'manual');assert.equal(get('fix').agent_id,undefined);
 ui.show('stage','design');ui.edit('wf-agent','developer');
 assert.equal(get('design').session_policy,'fresh');
 ui.show('stage','review');ui.edit('wf-agent','developer');assert.equal(get('review').agent_id,'reviewer');
 ui.show('stage','validation');ui.edit('wf-agent','developer');assert.equal(get('validation').agent_id,undefined);
 ui.show('restore-workflow','');assert.equal(get('fix').agent_id,'developer');
 assert.equal(get('design').mode,'manual');
});

test('outcomes, abandonment, and bounded returns are distinct execution paths',()=>{
 const w=view('#workflow').graph;
 assert.equal(w.issues().length,0);
 const start=['start','approved','completed','completed'];
 const run=outcomes=>{w.cmd('simulate');for(const o of outcomes)w.cmd('step:'+o);return w.walk()};
 assert.equal(run([...start,'failed','abandon']).stop,'Abandoned');
 assert.equal(run([...start,'passed','ready','abandon']).stop,'Abandoned');
 assert.equal(run([...start,'passed','ready','revise_spec']).current,'spec');
 assert.equal(run([...start,'failed','completed','passed','ready','approved','merged']).stop,'Completed');
 assert.match(run([...start,'failed','completed','failed','completed','failed','completed']).stop,/Limit/);
});
test('add and connect stages, reject duplicate exits, redirect, undo and redo',()=>{
 const ui=view('#workflow'),g=ui.graph;
 g.add('Bench check','manual','implementation');
 assert.ok(g.issues().length>0);
 g.save('test','Needs hardware','bench_check');
 g.save('bench_check','Passed','review');
 g.save('bench_check','Failed','fix');
 assert.equal(g.issues().length,0);
 assert.throws(()=>g.save('test','Needs hardware','done'),/already/);
 assert.throws(()=>g.save('abandoned','Start','dev'),/nonterminal/);
 g.save('bench_check','Retry','test',{from:'bench_check',out:'failed'});
 assert.equal(g.stage('bench_check').transitions.retry,'test');
 g.cmd('undo');assert.equal(g.stage('bench_check').transitions.failed,'fix');
 g.cmd('redo');assert.equal(g.stage('bench_check').transitions.retry,'test');
 g.drop('bench_check');assert.equal(g.stage('test').transitions.needs_hardware,undefined);
 g.cmd('undo');assert.equal(g.stage('test').transitions.needs_hardware,'bench_check');
});
test('insert stage, detect a closed loop, round-trip a draft with layout',()=>{
 const ui=view('#workflow'),g=ui.graph;
 g.add('Verify board','action','implementation',{from:'test',out:'failed',to:'fix'});
 const q=g.stage('verify_board');q.action='verify';
 assert.equal(g.stage('test').transitions.failed,q.id);
 assert.equal(q.transitions.completed,'fix');
 const draft=g.export();draft.layout.verify_board=[420,740];
 g.load(JSON.stringify(draft));assert.equal(ui.snapshot().layout.verify_board[1],740);
 g.save('verify_board','Retry','verify_board',{from:'verify_board',out:'completed'});
 assert.match(g.issues().join(' '),/no route/);
 g.cmd('check');assert.match(ui.main(),/no route/);
 assert.throws(()=>g.load('{}'),/Choose a draft/);
});
test('inspector and connection controls render in each mode',()=>{
 const ui=view('#workflow'),g=ui.graph;
 g.cmd('connect');g.choose('test');g.choose('spec');
 assert.match(ui.main(),/Exit outcome/);g.cmd('cancel');
 g.cmd('edge:0');assert.match(ui.main(),/Save arrow/);
 g.cmd('insert');assert.match(ui.main(),/Insert stage/);g.cmd('cancel');
 g.cmd('delete');assert.match(ui.main(),/connected arrows/);g.cmd('cancel');
 g.cmd('new');assert.match(ui.main(),/Stage name/);g.cmd('cancel');
 g.cmd('check');assert.match(ui.main(),/All routes connected/);
});
test('the offline ticket discussion shows a reply, suggestions and the active session',()=>{
 const ui=view('#dialogue');assert.match(ui.main(),/Waiting for your answer/);
 for(const label of ['Answer question #2','Trigger once per press','Send answer','ctx-spec-1','SPEC-CHAT-001'])assert.ok(ui.main().includes(label),label);
});
test('the offline form submits a suggestion and accepts a correction',async()=>{
 const nodes={},handlers={},jobs=[];
 const document={querySelector:id=>nodes[id]??={innerHTML:'',value:''},querySelectorAll:()=>[],
   addEventListener:(kind,callback)=>(handlers[kind]??=[]).push(callback)};
 const location={hash:'#dialogue'};
 runInNewContext(source,{document,location,window:{addEventListener(){},location},innerWidth:1280,innerHeight:900,setTimeout:fn=>jobs.push(fn)});
 const click=op=>handlers.click.forEach(fn=>fn({target:{closest:s=>s==='[data-chat6]'?{dataset:{chat6:op}}:null}}));
 const submit=()=>Promise.all(handlers.submit.map(fn=>fn({target:{id:'form6'},preventDefault(){}})));
 const main=()=>nodes['#main'].innerHTML;
 click('pick-0');await submit();assert.match(main(),/is drafting/);jobs.shift()();
 assert.match(main(),/Answer question #4/);click('edit-m3');
 handlers.input.forEach(fn=>fn({target:{id:'msg6',value:'Repeat <slowly>'}}));
 await submit();jobs.shift()();
 assert.match(main(),/Replaces #3/);assert.match(main(),/Repeat &lt;slowly&gt;/);assert.match(main(),/Answer question #4/);
});
test('walk from a release to its epic, task, agentic check and specification',()=>{
 const ui=view('#VER-001');
 assert.match(ui.main(),/AG-R1/);
 ui.show('work','DV-026');assert.match(ui.main(),/Tracking only/);
 ui.show('work','DV-200');
 for(const id of ['DV-026','AG-200','REQ-PROTO-001','SPEC-PROTO-001'])assert.ok(ui.main().includes(id));
 for(const spec of Object.values(ui.data.specs)){
   ui.show('doc',spec.id);
   for(const req of spec.reqs){
     const c=Object.values(ui.data.agentic).find(c=>c.scope!=='release'&&c.requirements.includes(req));
     assert.ok(c&&ui.main().includes(c.id),req);
   }
 }
});
