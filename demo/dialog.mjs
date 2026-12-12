// Optional loopback demo. The session runner is scripted. No credentials or external services.
import http from 'node:http';
import fs from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { clarify } from './clarify.mjs';

export async function dialogServer(root=join(homedir(),'.dotvibe-demo-v06'),delay=550){
  fs.mkdirSync(root,{recursive:true,mode:0o700});
  if(!fs.lstatSync(root).isDirectory())throw Error('Use an unshared, dedicated demo directory.');
  const token=randomUUID(), file=join(root,'thread.json'),clients=new Set();
  const page=fs.readFileSync(new URL('../dotvibe.html',import.meta.url),'utf8').replace('const dialogToken=null;','const dialogToken="'+token+'";');
  let state=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):clarify.create(),timer;
  const publicState=()=>{const {receipts,...data}=state;return data};
  const frame=()=>`id: ${state.messages.length}\ndata: ${JSON.stringify(publicState())}\n\n`;
  function save(next){
    const tmp=file+'.'+randomUUID();
    fs.writeFileSync(tmp,JSON.stringify(next,null,2),{flag:'wx',mode:0o600});
    fs.renameSync(tmp,file);
    state=next;
    for(const res of clients)res.write(frame());
  }
  function schedule(){
    if(!state.turn||timer)return;
    const key=state.turn.request;
    timer=setTimeout(()=>{
      timer=undefined;
      try{save(clarify.finish(state,key))}
      catch(err){console.error('Could not persist the turn. Restart after fixing storage.',err.message)}
    },delay);
  }
  const srv=http.createServer(async(req,res)=>{
    const send=(code,v)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(v))};
    const host='127.0.0.1:'+srv.address().port;
    res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob:; media-src blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    if(req.headers.host!==host||req.headers.origin&&req.headers.origin!==('http://'+host))return send(403,{error:'Origin refused.'});
    if(req.method==='GET'&&req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(page)}
    if(req.method==='GET'&&req.url==='/events/'+token){
      res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive'});
      clients.add(res);res.on('close',()=>clients.delete(res));res.write(frame());return;
    }
    if(req.method!=='POST'||req.url!=='/messages'||req.headers['x-dotvibe']!==token||req.headers['content-type']!=='application/json')return send(403,{error:'Request refused.'});
    try{
      let body='';req.setEncoding('utf8');
      for await(const part of req){body+=part;if(body.length>14000)throw Error('Message too large.')}
      const c=JSON.parse(body);
      if(!['answer','comment','correction'].includes(c.kind)||typeof c.ref!=='string'||c.ref.length>40||typeof c.recover!=='boolean')throw Error('Invalid message.');
      const next=clarify.post(state,c);
      if(next!==state)save(next);
      schedule();send(200,publicState());
    }catch(error){send(409,{error:error.message})}
  });
  const lock=join(root,'dialog.lock');
  try{fs.mkdirSync(lock)}catch{throw Error('A demo instance may be running. Check the process before removing a stale dialog.lock directory.')}
  try{
    if(!fs.existsSync(file))save(state);
    await new Promise((ok,no)=>{srv.once('error',no);srv.listen(0,'127.0.0.1',ok)});
  }catch(err){fs.rmdirSync(lock);throw err}
  schedule();
  const close=()=>new Promise(resolve=>{
    clearTimeout(timer);
    for(const res of clients)res.end();
    srv.close(()=>{fs.rmdirSync(lock);resolve()});
    srv.closeIdleConnections();
  });
  return {origin:'http://127.0.0.1:'+srv.address().port,token,close};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const demo=await dialogServer();
  console.log('Open the same URL in two tabs to see the ticket update.\n'+demo.origin+'/#dialogue\nScripted example · Ctrl+C to stop.');
  let stopping=false;const stop=()=>{if(!stopping){stopping=true;demo.close()}};
  process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
