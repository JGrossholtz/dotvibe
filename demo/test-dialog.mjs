import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {clarify as flow} from './clarify.mjs';
import {dialogServer} from './dialog.mjs';

const reply=(t,request,text,fields={})=>({kind:'answer',visit:t.visit,request,ref:t.pending,text,recover:false,...fields});
const note=(t,id,text)=>flow.post(t,reply(t,id,text,{kind:'comment',ref:''}));
const send=(d,c)=>fetch(d.origin+'/messages',{method:'POST',headers:{'content-type':'application/json','x-dotvibe':d.token},body:JSON.stringify(c)});
async function watch(d){
 const res=await fetch(d.origin+'/events/'+d.token,{signal:AbortSignal.timeout(6000)});
 assert.equal(res.status,200);
 const reader=res.body.getReader(),decoder=new TextDecoder();
 let buf='';
 return {cancel:()=>reader.cancel(),next:async()=>{
   while(!buf.includes('\n\n')){
     const {value,done}=await reader.read();assert.ok(!done);buf+=decoder.decode(value,{stream:true});
   }
   const i=buf.indexOf('\n\n'),data=buf.slice(0,i);buf=buf.slice(i+2);
   return JSON.parse(data.split('data: ')[1]);
 }};
}
test('comments wait until the next answer, including notes written during inference',()=>{
 const t=note(flow.create(),'note','Board B');
 assert.equal(t.turn,null);assert.equal(t.pending,'m2');
 let s=flow.post(t,reply(t,'r1','Once'));
 assert.deepEqual(s.turn.payload.changes.map(m=>m.id),['m3','m4']);
 s=flow.finish(note(s,'note2','Board C too'),'r1');
 const f=flow.post(s,reply(s,'r2','Release'));
 assert.equal(f.turn.payload.after_seq,4);assert.deepEqual(f.turn.payload.changes.map(m=>m.id),['m5','m7']);
 assert.equal(f.turn.payload.changes[1].reply_to,'m6');assert.equal(f.session,1);
});
test('retries, superseded answers, stale visits and conflicting submissions',()=>{
 const t=flow.create(),c=reply(t,'r1','Once');
 const s=flow.post(t,c);
 assert.equal(flow.post(s,c),s);
 assert.throws(()=>flow.post(s,{...c,text:'Repeat'}),/already in use/);
 assert.throws(()=>flow.post(t,{...c,visit:'spec-0'}),/closed/);
 const n=flow.finish(s,'r1');
 assert.equal(flow.finish(n,'r1'),n);
 assert.throws(()=>flow.post(n,{...c,request:'r2'}),/already been answered/);
 const edit=reply(n,'fix','Repeat',{ref:'m3',kind:'correction'});
 const v=flow.finish(flow.post(n,edit),'fix');
 assert.equal(v.pending,n.pending);assert.equal(flow.msg(v,'m5').supersedes,'m3');
 assert.equal(flow.msg(v,'m3').text,'Once');assert.equal(flow.summary(v)[0].answer.text,'Repeat');
 assert.throws(()=>flow.post(v,{...edit,request:'x'}),/revised/);
});
test('lost session uses a checkpoint, keeps the visit and stops before approval',()=>{
 let t=flow.create();
 for(const [request,text] of [['1','Once'],['2','Wait'],['3','Count presses']]){
   const next=flow.post(t,reply(t,request,text,{recover:request==='2'}));
   if(request==='2'){
     const p=next.turn.payload;
     assert.equal(p.mode,'fresh_with_checkpoint');assert.equal(p.checkpoint.decisions[0][1],'Once');
     assert.equal(p.checkpoint.pending,flow.questions[1][0]);assert.equal(p.changes.length,1);
   }
   t=flow.finish(next,request);
 }
 assert.equal(t.session,2);assert.equal(t.visit,'spec-1');assert.equal(t.pending,null);
 assert.equal(t.status,'review');assert.equal(t.messages.at(-1).kind,'proposal');
});
test('two local viewers see the saved answer, then one follow-up, and can reconnect',async()=>{
 const root=mkdtempSync(join(tmpdir(),'dotvibe-test-'));
 const d=await dialogServer(root,50);
 try{
   assert.match(await (await fetch(d.origin)).text(),new RegExp('const dialogToken="'+d.token+'"'));
   const both=await Promise.all([watch(d),watch(d)]);
   const read=async()=>{const [a,b]=await Promise.all(both.map(v=>v.next()));assert.deepEqual(a,b);return a};
   const t=await read(),c=reply(t,'live','Live reply');
   assert.equal((await send(d,c)).status,200);
   const answer=await read();assert.equal(answer.status,'working');assert.equal(answer.messages.at(-1).text,'Live reply');
   const next=await read();assert.equal(next.pending,'m4');assert.equal(next.session,1);
   assert.deepEqual(await (await send(d,c)).json(),next);assert.equal((await send(d,{...c,request:'other'})).status,409);
   await Promise.all(both.map(v=>v.cancel()));
   const re=await watch(d);assert.deepEqual(await re.next(),next);await re.cancel();
 }finally{await d.close();rmSync(root,{recursive:true,force:true})}
});
test('pending turn is recovered once across a clean restart',async()=>{
 const root=mkdtempSync(join(tmpdir(),'dotvibe-test-'));
 let d=await dialogServer(root,60000);
 try{
   const c=reply(flow.create(),'restart','Once');
   assert.equal((await send(d,c)).status,200);
   await d.close();d=await dialogServer(root,40);
   const w=await watch(d);let t=await w.next();if(t.turn)t=await w.next();
   assert.equal(t.pending,'m4');assert.equal(t.messages.length,4);assert.equal(t.messages[2].text,c.text);
   assert.deepEqual(await (await send(d,c)).json(),t);await w.cancel();
 }finally{await d.close();rmSync(root,{recursive:true,force:true})}
});
