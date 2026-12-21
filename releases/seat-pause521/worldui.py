"""WORLD cash poker. Show controls only on live, authorized seat projections."""


def patch(html: str) -> str:
    def once(source, old, new):
        if source.count(old) != 1:
            raise ValueError(f"Unexpected WORLD seat anchor {old[:70]!r}")
        return source.replace(old, new, 1)

    start, end = 'function WorldClubFelt({', '// Integrated into the same React tree'
    if html.count(start) != 1 or html.count(end) != 1 or 'worldPauseSelection521' in html:
        raise ValueError('Unexpected WORLD poker source')
    prefix, _, rest = html.partition(start)
    felt, _, suffix = rest.partition(end)
    # The displayed UID contains only an index. Bind the open popover to the
    # requesting account, session, server version and projected occupant.
    felt = once(felt, 'setPeek({uid:p.uid,name:isMe?',
                'setPeek({uid:p.uid,pauseKey:worldPauseSelection521(p),name:isMe?')
    anchor = " const leaveDisabled=!idle&&!me.waiting;"
    felt = once(felt, anchor, """ function worldPauseSelection521(p){
  if(tour||paused||!seatId||!self||t.seatPause!==1||typeof t.version!=='string'||!t.version||
     typeof t.pauseRevision!=='string'||
     uid!==window.fb?.auth?.currentUser?.uid||!isGodUser(profile)||!p||p.me||p.uid===uid||
     p.automated!==true||p.pauseAllowed!==true||!Number.isSafeInteger(p.index)||p.index<0||
     p.index>=cap||p.left||p.leaveReq||p.leavingAt||p.busted)return null;
  return JSON.stringify([uid,id,seatId,t.version,t.pauseRevision,p.index,p.alias,!!p.sitOut,!!p.sitOutNext]);
 }
 const selected521=peek&&players[peek.uid];
 const pauseSeat521=peek?.pauseKey&&peek.pauseKey===worldPauseSelection521(selected521)?selected521:null;
 // Keep seat management independent of the user's live betting controls.
 const pauseLock521=React.useRef(null);
 const [changing521,setChanging521]=React.useState(false),[pauseError521,showPauseError521]=React.useState(null);
 React.useLayoutEffect(()=>{
  setChanging521(false);showPauseError521(null);
  return()=>{pauseLock521.current=null};
 },[uid,id,seatId,paused]);
 React.useEffect(()=>{
  if(!pauseError521)return;
  const timer=setTimeout(()=>showPauseError521(null),3500);
  return()=>clearTimeout(timer);
 },[pauseError521]);
 async function pausePlayer521(){
  if(pauseLock521.current||busy||document.hidden||!pauseSeat521||
     worldPauseSelection521(pauseSeat521)!==peek.pauseKey)return;
  const token={};
  pauseLock521.current=token;
  setPeek(null);setChanging521(true);showPauseError521(null);
  try{
   const ack=await window.fb.fx('pkWorld',{op:'bot-sitout',seatId,version:t.version,
     pauseRevision:t.pauseRevision,seatIndex:pauseSeat521.index,enabled:!pauseSeat521.sitOut&&!pauseSeat521.sitOutNext});
   if(ack?.ok!==true)throw Error();
  }catch(err){
   if(pauseLock521.current===token&&isGodUser(profile))showPauseError521(token);
  }finally{
   if(pauseLock521.current===token){
    pauseLock521.current=null;setChanging521(false);
    if(window.fb?.auth?.currentUser?.uid===uid)send('table',{seatId},true);
   }
  }
 }
""" + anchor)
    old = """ peek&&h('div',{className:'ww-menu'},btn(peek.name+' · '+formatShort(players[peek.uid]?.stack)+' · Close',()=>setPeek(null))),"""
    felt = once(felt, old, """ pauseError521&&isGodUser(profile)&&!peek&&!menu&&h('div',{role:'status',dir:'ltr',
  className:'absolute top-14 left-2 right-2 z-50 rounded-xl bg-slate-950 text-amber-200 text-center text-sm p-2 pointer-events-none'
 },'Seat not confirmed · Reopen the player to retry'),
 peek&&h('div',{className:'ww-menu',style:{maxWidth:'calc(100% - 20px)'}},
  btn(peek.name+' · '+formatShort(players[peek.uid]?.stack)+' · Close',()=>setPeek(null)),
  pauseSeat521&&h('button',{type:'button',dir:'ltr',disabled:busy||changing521,onClick:pausePlayer521,
    className:'w-full bg-slate-800 border border-amber-500/50 text-amber-200 py-2 rounded-xl font-black text-xs',
    style:{minHeight:44,opacity:busy||changing521?0.6:1}
  },pauseSeat521.sitOut?'Back In':pauseSeat521.sitOutNext?'Cancel Sit Out':'Sit Out')),""")
    # Existing public badges handle both states. Do not show phantom hole
    # cards at a paused seat or hide real cards for a queued sit-out.
    felt = once(felt, "status:p.fold?'folded':p.waiting?", "status:p.sitOut&&(!idle||!p.cards?.length)?'sitout':p.fold?'folded':p.waiting?")
    felt = once(felt, 'cardCount:p.waiting||p.fold&&!p.me?', 'cardCount:p.sitOut||p.waiting||p.fold&&!p.me?')
    felt = once(felt, "actionText:idle?'':p.waiting?", "actionText:idle||p.sitOut?'':p.waiting?")
    felt = once(felt, "list.filter(p=>!idle&&p.label)", "list.filter(p=>!idle&&!p.sitOut&&p.label)")
    return prefix + start + felt + end + suffix
