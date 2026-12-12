// The standalone preview also uses this module.
export const versions=['2.1','2.2','Unscheduled'];
export const people=['Julien','Camille','Alex','Unassigned'];
export function initial(){
 const rows=[
 ['DV-051','Prevent duplicate button presses','Bug','Julien','2.1','P1',''],
 ['DV-052','Measure board wake-up time','Test','Camille','2.1','P1','Test bench unavailable'],
 ['DV-053','Document button states','Documentation','Julien','2.1','P2',''],
 ['DV-054','Reduce startup time','Feature','Alex','2.2','P1',''],
 ['DV-055','Rerun sleep mode tests','Test','Julien','2.2','P2',''],
 ['DV-056','Investigate idle power consumption','Research','Julien','Unscheduled','P3',''],
 ['DV-057','Fix long-press detection','Bug','Julien','Unscheduled','P0','Waiting for DV-051'],
 ['DV-058','Measure keyboard latency','Test','Unassigned','Unscheduled','P2','']
 ];
 return {version:0, serial:59,order:[...versions],urgent:['DV-057','DV-054'],
 tickets:rows.map(([id,title,type,owner,release,priority,blocked])=>({id,title,type,owner,release,priority,blocked,stage:'ready',note:'',draft:'',log:[]}))};
}
export function lookup(model,id){
 const t=model.tickets.find(t=>t.id===id);
 if(!t) throw new Error('Ticket not found.');
 return t;
}
export function closed(t){return ['integrated','abandoned'].includes(t.stage)}
export function groups(model){
 const buckets=[['Immediate',model.urgent.map(k=>lookup(model,k)).filter(t=>!closed(t))]];
 for(const v of model.order)buckets.push([v,model.tickets.filter(t=>!closed(t)&&t.release===v&&!model.urgent.includes(t.id))]);
 return buckets;
}
export function nextReady(model){
 return groups(model).flatMap(g=>g[1]).find(t=>!t.blocked&&t.stage==='ready'&&t.owner!=='Unassigned');
}
export function visible(t,filter){
 return (!filter.mine||t.owner==='Julien')&&(!filter.release||filter.release===t.release)&&(!filter.proto||t.type==='Prototype')
}
function swap(items,a,b){[items[a],items[b]]=[items[b],items[a]]}
function check(v,msg='Invalid value.'){if(!v)throw new Error(msg)}
function clean(v,max){check(typeof v==='string'&&v.trim()&&v.length<=max,'The text is missing or too long.');return v.trim()}
export function mutate(current,cmd,git){
 const m=JSON.parse(JSON.stringify(current));
 check(cmd.version===current.version,'The backlog changed. Refresh and try again.');
 const {op,id,value}=cmd;
 let t,info;
 if(op==='create'){
  const title=clean(cmd.title,120);
  check(versions.includes(value));
  t={id:'DV-'+String(m.serial++).padStart(3,'0'), title, type:'Prototype',owner:'Julien',release:value,priority:'P2',stage:'trial',blocked:'',note:'',draft:'',log:[]};
  info=git.start(t.id);m.tickets.push(t);
 }else if(op==='group'){
  const i=m.order.indexOf(id);
  check(i>=0&&[1,-1].includes(value)&&m.order[i+value]);swap(m.order,i,i+value);
 }else{
  t=lookup(m,id);
  const isProto=t.type==='Prototype';
  check(!closed(t)||op==='reopen','This ticket is closed.');
  if(op==='urgent'){
   if(m.urgent.includes(id))m.urgent=m.urgent.filter(k=>k!==id);
   else m.urgent.push(id);
  }else if(op==='release'){
   check(versions.includes(value)&&value!==t.release);t.release=value;
   m.tickets=m.tickets.filter(z=>z.id!==id);m.tickets.push(t);
  }else if(op==='assign'){
   check(people.includes(value));t.owner=value;
  }else if(op==='priority'){
   check(['P0','P1','P2','P3'].includes(value));t.priority=value;
  }else if(op==='move'){
   const [label,items]=groups(m).find(g=>g[1].some(z=>z.id===id));
   const other=items.find(z=>z.id===value);
   check(other&&other.id!==id);
   const array=label==='Immediate'?m.urgent:m.tickets;
   const at=x=>array.indexOf(array===m.urgent?x.id:x);
   const pos=at(other);array.splice(at(t),1);array.splice(pos,0,array===m.urgent?t.id:t);
  }else{
   check(isProto);
   if(op==='reopen'){
    check(t.stage==='abandoned');info=git.start(id);t.stage='trial';
   }else if(op==='draft'){
    t.draft=clean(value,2400);
   }else if(op==='abandon'||op==='integrate'){
    check(t.stage==='trial');
    t.note=clean(value,1200);
    if(op==='integrate'){
     info=git.integrate(id,cmd.head);t.stage='integrated';t.integratedHead=info.head;
    }else{
     info=git.abandon(id);t.stage='abandoned';
    }
    m.urgent=m.urgent.filter(k=>k!==id);
   }else throw new Error('Unknown action.');
  }
 }
 if(t)t.log.push({op,at:new Date().toISOString(),text:op==='create'?t.title:op==='urgent'?(m.urgent.includes(id)?'Enabled':'Disabled'):String(value??'')});
 m.version++;return {model:m,selected:t?.id||null,info};
}
