// Deterministic ticket example. No model, account, network, or filesystem operations.
export const clarify = (() => {
  const questions=[
    ['What should the device do when the user holds the button down?', ['Trigger once per press', 'Repeat while held']],
    ['How should the device behave if the button is already pressed at startup?', ['Wait for release', 'Handle it as a new press']],
    ['What observable result would convince you the change works?', ['Run 100 press cycles with no extra events', 'Verify the event log on two boards']]
  ];
  const fields=['Held button','Startup','Acceptance test'];
  const requireC=(ok,why)=>{if(!ok)throw new Error(why)};
  function append(t,kind,author,text,attrs={}){
    const seq=t.messages.length+1;
    const m={seq,id:'m'+seq,kind,author,text,at:new Date().toISOString(),...attrs};
    t.messages.push(m);return m;
  }
  function ask(t,i){
    t.pending=append(t,'question','Spec agent',questions[i][0],{field:i}).id;
    t.status='waiting_input';
  }
  function create(){
    const t={ticket:'LAB-01',visit:'spec-1',context:'ctx-spec-1',session:1,status:'new',pending:null,answers:{},messages:[],cursor:0,turn:null,last:null,receipts:[]};
    append(t,'request','Product owner','The button sometimes triggers twice. Define a predictable behavior for the next firmware release.');
    ask(t,0);t.cursor=t.messages.length;return t;
  }
  const msg=(t,id)=>t.messages.find(m=>m.id===id);
  const summary=t=>fields.map((label,i)=>({label,answer:msg(t,t.answers[i])}));
  function post(current,c){
    requireC(typeof c.request==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(c.request),'Invalid request ID.');
    const signature=JSON.stringify([c.kind,c.text,c.ref,c.visit,c.recover]);
    const old=current.receipts.find(r=>r.id===c.request);
    if(old){requireC(old.signature===signature,'Request ID already in use.');return current}
    requireC(c.visit===current.visit,'That visit has closed.');
    requireC(typeof c.text==='string'&&c.text.trim()&&c.text.length<=2000,'Enter up to 2,000 characters.');
    const t=JSON.parse(JSON.stringify(current)),text=c.text.trim();
    if(c.kind==='comment')append(t,'comment','You',text);
    else{
      requireC(!t.turn,'Wait for the current turn to finish.');
      const target=msg(t,c.ref);
      if(c.kind==='answer')requireC(target&&target.kind==='question'&&t.pending===target.id,'That question has already been answered.');
      else requireC(c.kind==='correction'&&target&&t.answers[target.field]===target.id,'This answer has already been revised.');
      const m=append(t,c.kind,'You',text,{reply_to:c.ref,field:target.field,...(c.kind==='correction'?{supersedes:c.ref}:{})});
      t.answers[m.field]=m.id;
      if(c.kind==='answer')t.pending=null;
      const after=t.cursor;
      if(c.recover)t.session++;
      const payload={ticket:t.ticket,visit:t.visit,context:t.context,mode:c.recover?'fresh_with_checkpoint':'resume',after_seq:after,through_seq:m.seq,
        changes:t.messages.filter(x=>x.author==='You'&&x.seq>after&&x.seq<=m.seq).map(({id,kind,text,reply_to,supersedes})=>({id,kind,text,reply_to,supersedes}))};
      if(c.recover)payload.checkpoint={goal:t.messages[0].text,decisions:summary(current).filter(x=>x.answer).map(x=>[x.label,x.answer.text]),pending:msg(current,current.pending)?.text};
      t.turn={request:c.request,kind:c.kind,payload};t.status='working';
    }
    t.receipts.push({id:c.request,signature});return t;
  }
  function finish(current,key){
    if(!current.turn||current.turn.request!==key)return current;
    const t=JSON.parse(JSON.stringify(current));
    t.last=t.turn.payload;
    if(t.turn.kind==='correction'&&t.pending){
      append(t,'update','Spec agent','I updated the draft. The open question still needs your answer.',{reply_to:'m'+t.last.through_seq});
      t.status='waiting_input';
    }else{
      const i=questions.findIndex((q,i)=>!t.answers[i]);
      if(i>=0)ask(t,i);
      else{
        append(t,'proposal','Spec agent','Proposed acceptance criteria\n'+summary(t).map(x=>x.label+' — '+x.answer.text).join('\n'),{reply_to:'m'+t.last.through_seq});
        t.status='review';
      }
    }
    // A note posted during a turn is still pending for the next input.
    t.cursor=t.last.through_seq;t.turn=null;return t;
  }
  return {create,post,finish,msg,summary,questions};
})();
