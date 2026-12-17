"""Ordinary WORLD cash seats signal presence automatically to the existing table RPC."""

BEFORE = """function WorldClubFelt({t,uid,profile,wallet,variant,sb,cap,tour,move,exit,busy,notice,send,now,id}){"""
START = """function WorldClubFelt({t,uid,profile,wallet,variant,sb,cap,tour,move,exit,busy,notice,send,now,id,seatId,paused}){
 // A waiting flag on an idle seat may belong to the previous hand.
 // Only a foreground, funded seat may request a deal. The server owns
 // eligibility, blinds, version conflict detection and all chip movement.
 const startRef=React.useRef(null);
 const self=t.seats.find(p=>p.me);
 const activeSeat=p=>!p.sitOut&&!p.sittingOut&&!p.sitOutNext&&!p.leaveReq&&!p.left&&!p.busted&&!p.leavingAt&&p.status!=='out'&&p.status!=='busted';
 const peers=t.seats.filter(p=>!p.me&&activeSeat(p)&&(p.stack>0||p.automated));
 const canStart=!tour&&!!seatId&&t.phase==='idle'&&self?.stack>0&&activeSeat(self)&&peers.length>0;
 const review=t.phase==='idle'&&t.seats.some(p=>p.won>0);
 const dealKey=JSON.stringify([uid,seatId,review?[t.button,t.board,self?.cards]:null]);
 React.useEffect(()=>{
  if(!canStart){startRef.current=null;return}
  const initial=Date.now();
  if(startRef.current?.key!==dealKey){
   startRef.current={key:dealKey,reviewUntil:initial+(review?5000:150),retryAt:0,attempts:0};
  }
  const pending=startRef.current;
  // A new opponent can appear on a poll without a version change.
  // In that case an existing, still-valid signal may need one new nudge.
  const roster=peers.map(p=>p.index).sort().join(',');
  if(self.ready){
   pending.retryAt=0;pending.attempts=0;
   if(pending.sent===roster||!peers.every(p=>p.ready||p.automated))return;
  }
  if(paused||busy)return;
  let timer;
  function arm(){
   clearTimeout(timer);
   if(document.hidden)return;
   const retry=pending.version===t.version?pending.retryAt:0;
   timer=setTimeout(()=>{
    if(document.hidden||pending!==startRef.current)return;
    pending.sent=roster;
    pending.version=t.version;
    pending.retryAt=Date.now()+Math.min(15000,1500*2**Math.min(4,pending.attempts++));
    send('table',{seatId,action:'ready',version:t.version});
   },Math.max(0,Math.max(pending.reviewUntil,retry)-Date.now()));
  }
  arm();
  document.addEventListener('visibilitychange',arm);
  return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',arm)};
 },[uid,seatId,dealKey,canStart,t,busy,paused]);"""

def replace(s,a,b):
    assert s.count(a)==1,a[:90]
    return s.replace(a,b)

def apply(s):
    s=replace(s,BEFORE,START)
    s=replace(s,"h(WorldClubFelt,{key:id,t,uid,profile,wallet,variant,sb,cap,tour,move,exit,busy,notice,send,now,id})",
                "h(WorldClubFelt,{key:id,t,uid,profile,wallet,variant,sb,cap,tour,move,exit,busy,notice,send,now,id,seatId:tour?null:state.seat.id,paused})")
    s=replace(s,"h(WorldCardRoom491,{t,send,seatId:state.seat.id,now,busy,notice,uid,canInspect:",
                "h(WorldCardRoom491,{t,send,seatId:state.seat.id,now,busy,notice,uid,paused,canInspect:")
    s=replace(s,"    if(seq===sequence.current&&r.table?.phase==='idle'&&!(r.table.seats||r.table.players||[]).find(p=>p.me)?.ready)report('Table updated. Tap Ready to confirm.')",
                "    if(seq===sequence.current)report('')")
    s=replace(s,"actionText:p.ready?'READY':p.waiting?'Waiting':p.label||''",
                "actionText:idle?'':p.waiting?'Waiting':p.label||''")
    s=replace(s,"me.ready?'Waiting for another ready player':finished?'Hand complete':'Two ready players start a hand'",
                "!activeSeat(self)?'Sitting out':!peers.length?'Waiting for another player…':finished?'Hand complete · Next hand starts automatically':'Starting automatically…'")
    s=replace(s,",!tour&&idle&&btn(me.ready?'Ready ✓':finished?'Next hand':'Ready',()=>move('ready'),me.ready||!me.stack)","")
    s=replace(s," .world-between button:nth-child(3){background:linear-gradient(#ffd888,#e7a941);color:#171000}\n","")
    # WORLD does not expose the club-only sit-in RPC or a fixed bot lineup.
    a=s.index("function WorldClubFelt(")
    b=s.index("// Integrated into the same React tree",a)
    felt=s[a:b]
    first=felt.index('p.sitOut && (() => {')
    last=felt.index('!p.sitOut && p.sitOutNext',first)
    assert 'fixedLineup' in felt[first:last]
    felt=felt[:first]+"""p.sitOut && React.createElement("div", {
      className: "absolute -top-2 right-0 z-30 text-[9px] font-black bg-slate-950/90 border border-amber-500/50 text-amber-300 rounded-full px-2 py-0.5",
      dir: "ltr"
    }, "Sitting out"), """+felt[last:]
    first=felt.index('isMe && p.sitOut && React.createElement("button"')
    last=felt.index('showCards && !isMe && fanBelow',first)
    assert 'toggleSitOut()' in felt[first:last]
    s=s[:a]+felt[:first]+felt[last:]+s[b:]
    # The cash-table engine starts at two eligible seats. Do not offer a
    # non-functional choice of three or four in the creation form.
    a=s.index('    label: "Auto-start from "')
    b=s.index('    label: "Ante (per player, every hand)"',a)
    assert 'value: s.autoStart' in s[a:b] and b-a<400
    s=s[:a]+"""    label: "Auto-start"
  }, React.createElement("div", {className:sel}, "2 active players")), React.createElement(Field, {
"""+s[b:]
    s=replace(s,"  const eligibleCount = Object.values(players).filter(p => p.stack > 0).length;",
        """  const eligibleCount = Object.values(players).filter(p => p.stack > 0).length;
  const cashCount = Object.values(players).filter(p => !p.sitOut && !p.left && p.status!=='out' &&
    (p.pendingTopUp>0 || (p.stack>0 && p.status!=='busted'))).length;""")
    s=replace(s,"'Waiting for players... ('+eligibleCount+'/'+(setts.autoStart||2)+')'",
        "setts.spinMode?'Waiting for players… ('+eligibleCount+'/3)':tableState.closeRequested?'Table closing':cashCount<2?'Waiting for another player…':'Starting automatically…'")
    return s
