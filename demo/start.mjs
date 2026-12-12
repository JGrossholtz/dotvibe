// Run locally with node start.mjs. Only use an isolated demo repository.
import http from 'node:http';
import fs from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createLab } from './git.mjs';
import { initial, mutate, lookup } from './model.mjs';

export async function server(root=join(homedir(),'.dotvibe-demo-v03')){
 const git=createLab(root);
 const token=randomBytes(24).toString('hex'),file=join(root,'backlog.json');
 const page=fs.readFileSync(new URL('./backlog.html', import.meta.url),'utf8').replace('const liveToken=null;', 'const liveToken="'+token+'";');
 const read=()=>fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):initial();
 const save=(model)=>{
  const path=file+'.tmp-'+randomBytes(8).toString('hex');
  fs.writeFileSync(path,JSON.stringify(model,null,2),{flag:'wx',mode:0o600});fs.renameSync(path,file)
 };
 const srv=http.createServer(async(req,res)=>{
  function send(code,obj){
   res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(obj));
  }
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  const host='127.0.0.1:'+srv.address().port;
  if(req.headers.host!==host||req.headers.origin&&req.headers.origin!=='http://'+host)return send(403,{error:'Origin not allowed.'});
  if(req.method==='GET'&&req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(page)}
  if(req.url!=='/api'||req.method!=='POST'||req.headers['x-dotvibe']!==token||req.headers['content-type']!=='application/json')return send(403,{error:'Request denied.'});
  let locked=false;const lock=join(root,'.backlog-lock');
  try{
   let body='';req.setEncoding('utf8');
   for await (const chunk of req){body+=chunk;if(body.length>16000)throw new Error('Request body too large.')}
   const cmd=JSON.parse(body);
   if(cmd.op==='state')return send(200,{model:read(),repo:git.repo});
   if(cmd.op==='status'){
    if(lookup(read(),cmd.id).type!=='Prototype')throw new Error('This ticket has no prototype.');
    return send(200,git.status(cmd.id));
   }
   fs.mkdirSync(lock);locked=true;
   const result=mutate(read(),cmd,git);
   save(result.model);send(200,result);
  }catch(e){send(409,{error:e.message||'Unable to complete the action.'})}
  finally{if(locked)fs.rmdirSync(lock)}
 });
 await new Promise((ok,no)=>{srv.once('error',no);srv.listen(0,'127.0.0.1',ok)});
 return {srv,token,origin:'http://127.0.0.1:'+srv.address().port,repo:git.repo};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const {origin,repo}=await server();
 console.log('\ndotvibe 0.3   ·   Local demo\n\nOpen '+origin+'/\nDemo repository: '+repo+'\nPress Ctrl+C to stop the server. Your prototypes stay on disk.\n');
}
