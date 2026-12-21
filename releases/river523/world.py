"""Present authoritative WORLD cash and tournament closing wagers on the existing felt."""

HELPERS = r"""
// WORLD may acknowledge a final call with a fully settled table, without an
// intermediate betting frame. Use only two public snapshots of the same hand.
// The change in the pot must reconcile exactly before showing any new payment.
function worldClosingWagers523(source,final,uid){
 const prev=source.t,settled=final.phase==='idle';
 // The next street can already contain bets. They remain on the rail.
 const fresh=p=>settled?0:(p.bet||0);
 const growth=final.pot-prev.pot-final.seats.reduce((sum,p)=>sum+fresh(p),0);
 if(!Number.isSafeInteger(growth)||growth<=0||
    (settled?!final.seats.some(p=>p.won>0):final.board.length<=prev.board.length)||
    prev.board.some((c,i)=>c.s!==final.board[i]?.s||c.r!==final.board[i]?.r))return null;
 const unchangedStreet=prev.board.length===final.board.length;
 const ids=p=>p.me?uid:'world-seat-'+p.index;
 const rows=prev.seats.map(p=>{
  const q=final.seats.find(v=>v.index===p.index&&!!v.me===!!p.me);
  // Winning stacks already include all awards, even on side pots and ties.
  // A busted seat may disappear or re-enter before the response is sent.
  const playing=!p.waiting&&!p.fold&&p.stack>0;
  const debited=playing&&q?p.stack+(q.won||0)-q.stack-fresh(q):0;
  const wager=playing&&q?(q.bet||0)-(p.bet||0):0;
  const cleared=settled&&playing&&(!q||q.automated&&!q.won&&!q.fold&&debited<0);
  return {p,q,debited,wager,cleared};
 });
 const valid=amounts=>amounts.every((v,i)=>Number.isSafeInteger(v)&&v>=0&&v<=rows[i].p.stack)
  &&amounts.reduce((sum,n)=>sum+n,0)===growth;
 let amounts=rows.map(r=>r.debited);
 if(!valid(amounts)&&unchangedStreet)amounts=rows.map(r=>r.wager);
 if(!valid(amounts))amounts=rows.map(r=>r.cleared?r.p.stack:r.debited);
 if(!valid(amounts))return null;
 const fx=[];
 const seats=rows.map(({p,q},i)=>{
  const id=ids(p),amount=amounts[i],from=source.bets[id]||{left:'50%',top:'50%'};
  if(p.bet>0)fx.push({uid:id,amount:p.bet,collect:true,from});
  if(amount>0)fx.push({uid:id,amount,collect:true,from,fromSeat:true,final:true});
  const label=amount===p.stack&&amount>0?'All-in':q?.label||'';
  return {...p,bet:0,stack:p.stack-amount,won:0,label,fold:q?.fold??p.fold};
 });
 fx[0].sound=true;
 return {fx,phase:final.phase,view:settled?{...prev,seats,turn:null,options:null}:null};
}
function useWorldClosingWagers523(t,uid,scope,paused,field,layout){
 const reduced=useReducedPokerMotion(),blocked=paused||reduced||document.hidden;
 const [source,remember]=React.useState(null);
 // A same-hand idle poll or ready acknowledgment can change the version.
 // Keep the original flights and deadline while that result is on screen.
 const result=t.phase==='idle'?JSON.stringify([scope,t.pot,t.board]):'';
 const closing=React.useMemo(()=>{
  if(blocked||!result||source?.scope!==scope||Date.now()-source.at>30000)return null;
  return worldClosingWagers523(source,t,uid);
 },[blocked,result,scope,source,uid]);
 const street=!blocked&&source?.scope===scope&&source.street?.phase===t.phase?source.street:null;
 const flight=closing||street;
 React.useLayoutEffect(()=>{
  if(blocked||t.phase==='idle'){
   if(!flight)remember(null);
   return;
  }
  const table=field.current,bets=Object.create(null);
  table?.querySelectorAll('.poker-bet[data-player-uid]').forEach(el=>{
   const id=el.dataset.playerUid;
   bets[id]=pokerVisualPoint(table,el.querySelector('.pt-chip-rack')||el,layout.current.now?.[id]?.pos);
  });
  // Live turns always use the new snapshot and its live controls immediately.
  const advanced=source?.scope===scope&&source.t.phase!==t.phase&&Date.now()-source.at<=30000;
  remember({scope,t,bets,at:Date.now(),street:advanced?worldClosingWagers523(source,t,uid):street});
 },[t,blocked,scope]);
 React.useLayoutEffect(()=>{
  if(!flight)return;
  const timer=setTimeout(()=>remember(old=>old?.street===flight?{...old,street:null}:null),760);
  return()=>clearTimeout(timer);
 },[flight]);
 React.useEffect(()=>{
  const reset=()=>{if(document.hidden)remember(null)};
  document.addEventListener('visibilitychange',reset);
  return()=>document.removeEventListener('visibilitychange',reset);
 },[]);
 return flight;
}
// A tournament may return the last settled felt alongside its exit summary.
// Keep it only for a matched payment. Never reconstruct a missing table.
function worldEvent523(e){return e?.eventKey||e?.key||e?.id||e?.title||null}
function useWorldMttEnd523(mode,e,uid,paused){
 const t=mode==='mtt'&&!paused&&!document.hidden?e?.table:null;
 const me=t?.seats?.find(p=>p.me);
 const key=me&&JSON.stringify([uid,worldEvent523(e),e.game,t.bb,t.button,me.index,me.cards]);
 const [last,keep]=React.useState(null);
 const done=!!(e?.won||e?.out);
 const hold=!!(done&&key&&last?.key===key&&t.phase==='idle'&&!t.options&&
   !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches&&
   Date.now()-last.at<=30000&&worldClosingWagers523(last,t,uid));
 React.useLayoutEffect(()=>{
  if(!hold)keep(!done&&key&&t.phase!=='idle'?{t,key,bets:{},at:Date.now()}:null);
 },[t,key,done,hold]);
 React.useLayoutEffect(()=>{
  if(!hold)return;
  const timer=setTimeout(()=>keep(null),1000);
  return()=>clearTimeout(timer);
 },[hold]);
 return hold;
}
"""
def apply(html):
    start='function WorldClubFelt({t,uid,profile,wallet,variant,sb,cap,tour,move,exit,busy,notice,send,now,id,seatId,paused}){'
    finish='// Integrated into the same React tree and account session as WORLD and the club lobby.'
    if html.count(start)!=1 or html.count(finish)!=1 or 'worldClosingWagers523' in html:
        raise ValueError('Unrecognized WORLD table source')
    before,part=html.split(start,1)
    part,after=part.split(finish,1)
    def change(old,new):
        nonlocal part
        if part.count(old)!=1:raise ValueError('Unexpected WORLD felt: '+old[:70])
        part=part.replace(old,new,1)
    changed=start.replace('seatId,paused','seatId,paused,event523')
    change(" const idle=t.phase==='idle',finished=idle&&t.seats.some(p=>p.won>0);\n const list=t.seats.map",r""" const hand523=JSON.stringify([uid,id,seatId,event523,variant,+sb,t.button,self?.index,self?.cards]);
 const closing523=useWorldClosingWagers523(t,uid,hand523,paused,tableVisualRef,betLayoutRef);
 const view523=closing523?.view||t;
 const idle=view523.phase==='idle',finished=idle&&t.seats.some(p=>p.won>0);
 const list=view523.seats.map""")
    change("totalPot=idle?0:t.pot,", "totalPot=idle?0:view523.pot,")
    change(":'waiting':t.phase.toLowerCase(),activeTurnUid:list.find(p=>p.index===t.turn)?.uid,",":'waiting':view523.phase.toLowerCase(),activeTurnUid:list.find(p=>p.index===view523.turn)?.uid,")
    change("board:t.board.map(card),","board:view523.board.map(card),")
    change("  })))}\n const btn=(label,fn,disabled=false)", """  }), closing523?.fx.map(fx=>h(ChipTransfer,{key:(fx.final?'paid-':'rail-')+fx.uid,fx,unit:chipUnit}))))}
 const btn=(label,fn,disabled=false)""")
    change("if(tour||paused||!seatId||!self||t.seatPause", "if(closing523?.view||tour||paused||!seatId||!self||t.seatPause")
    change(" const leaveDisabled=!idle&&!me.waiting;", " const leaveDisabled=t.phase!=='idle'&&!self.waiting;")
    change(" const msg=notice||(o?", " const msg=notice||(closing523?.view?'':o?")
    room="return h(WorldClubFelt,{key:id,t,uid,profile,wallet,variant,sb,cap,tour,move,exit,busy,notice,send,now,id,seatId:tour?null:state.seat.id,paused});"
    if after.count(room)!=1:raise ValueError('Unexpected WORLD table identity')
    after=after.replace(room,room.replace('id,seatId:', 'id,event523:tour?worldEvent523(state.eventInfo):null,seatId:'),1)
    route=" if(mode==='mtt'&&e?.table&&!e.out&&!e.won)return room(e.table);"
    info='  const e=state.eventInfo;'
    if after.count(info)!=1 or after.count(route)!=1:raise ValueError('Unexpected WORLD tournament route')
    after=after.replace(info,info+'\n const closingEvent523=useWorldMttEnd523(mode,e,uid,paused);',1)
    after=after.replace(route," if(mode==='mtt'&&e?.table&&(closingEvent523||!e.out&&!e.won))return room(e.table);",1)
    return before+HELPERS+changed+part+finish+after
