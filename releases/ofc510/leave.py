"""Client-only OFC departure controls. Only the game server releases a seat."""
CSS = """
dialog.pt510-exit{position:fixed;inset:0;margin:auto;width:min(352px,calc(100vw - 24px));max-height:calc(100dvh - 28px);overflow:auto;padding:20px;color:#f6fbff;line-height:1.35;background:linear-gradient(155deg,#133259,#051427 80%);border:1px solid #579bcc;border-radius:19px;box-shadow:inset 0 1px #bddfff33,0 18px 60px #020711b3;text-align:left}
dialog.pt510-exit::backdrop{background:#010814bd}
dialog.pt510-exit h2{font-size:20px;font-weight:850;margin:0 0 8px}
dialog.pt510-exit p{font-size:14px;color:#d2e6ff;margin:0 0 14px}
dialog.pt510-exit b{font-size:15px;display:block;margin:0 0 16px;color:#ffe293;font-variant-numeric:tabular-nums}
dialog.pt510-exit div{display:flex;gap:8px}
dialog.pt510-exit button{flex:1;min-height:46px;border-radius:12px;padding:7px 8px;font-weight:800;font-size:14px;background:#153457;color:white;border:1px solid #527faa;touch-action:manipulation}
dialog.pt510-exit button:last-child{flex:1.3;background:linear-gradient(#ffdf8e,#eeb44b);border-color:#ffe3a4;color:#20170d}
dialog.pt510-exit button:disabled{opacity:.6}
#root .w491-header .pt510-stay{color:#ffe3a4;border-color:#d69638}
#root .ofc-mast .ofc-back.pt510-leave{flex:0 0 auto;font-size:13px;color:#fff3cf;padding-inline:9px;min-height:38px}
"""
JS = """
function OfcExitConfirm510({world,live,start,stack,busy,accept,cancel}){
 const h=React.createElement,box=React.useRef(null);
 React.useLayoutEffect(()=>{
   const el=box.current;
   if(typeof el.showModal==='function')el.showModal();
   else el.setAttribute('open','');
   return ()=>{if(el.open)el.close?.()};
 },[]);
 const title=world&&live?'Leave after this hand?':'Leave table?';
 const detail=world?(live?
  'Keep this table open and finish your turns. Your remaining chips return to WORLD after scoring. Tap Stay to cancel.':
  'Your remaining chips will return to WORLD when the server releases your seat.'):
  live?'Leaving now counts as a foul. Your remaining chips return to the club after this hand is scored.':
  'Your remaining chips return to the club. If a new hand starts before you leave, leaving counts as a foul.';
 return ReactDOM.createPortal(h('dialog',{className:'pt510-exit',ref:box,dir:'ltr','aria-label':title,
   onCancel:e=>{e.preventDefault();cancel()}},
  h('h2',null,title),h('p',null,detail),
  h('b',null,Number.isFinite(start)?'Start '+ofcChips510(start)+' · ':'','Now '+ofcChips510(stack)+' chips'),
  h('div',null,h('button',{type:'button',onClick:cancel},'Cancel'),
   h('button',{type:'button',disabled:busy,onClick:accept},world&&live?'Leave after hand':!world&&live?'Leave & foul':'Leave now'))),document.body);
}
// The intent lives only in this mounted seat, for the user-confirmed hand.
// No client cash-out, forced play, lobby timer or unattended retries.
function WorldOfcLeave510({t,me,seatId,busy,paused,send,start}){
 const h=React.createElement,[intent,setIntent]=React.useState(null),sent=React.useRef(false);
 const live=t.phase!=='idle'&&!me?.waiting;
 const hand=t.handId||t.results?.handId||'';
 const eligible=!!me&&me.id===seatId&&!paused;
 const current=eligible&&intent?.hand===hand?intent:null;
 const queued=current?.mode==='queue';
 async function leave(){
  if(!eligible||live||busy||sent.current)return;
  sent.current=true;
  setIntent(null);
  try{await send('leave',{seatId,requestId:crypto.randomUUID()},false,{start,amount:me.stack})}
  finally{sent.current=false}
 }
 React.useLayoutEffect(()=>{
  if(intent&&!current){setIntent(null);return}
  if(queued&&!live&&!busy)leave();
 },[intent,current,queued,live,busy]);
 const click=()=>setIntent(queued?null:{mode:'ask',hand});
 const accept=()=>{if(live)setIntent({mode:'queue',hand});else leave()};
 return h(React.Fragment,null,
  h('button',{type:'button',className:'w491-action'+(queued?' pt510-stay':''),disabled:!eligible||busy,
   onClick:click,title:queued?'Cancel leaving after this hand':'Leave table'},queued?'Stay':'Leave'),
  current?.mode==='ask'&&h(OfcExitConfirm510,{world:true,live,start,stack:me.stack,busy,accept,cancel:()=>setIntent(null)}));
}
"""
CLUB = """
  const [exitOpen510,setExitOpen510]=React.useState(false),exitLock510=React.useRef(false);
  const handleLeave=event=>{
    if(!isSeated||game.busy||exitLock510.current)return;
    event.currentTarget.closest('details')?.removeAttribute('open');
    setExitOpen510(true);
  };
  const confirmExit510=async()=>{
    if(!exitOpen510||!isSeated||game.busy||exitLock510.current)return;
    exitLock510.current=true;
    setExitOpen510(false);
    const live=ownBoard&&T.status==='playing';
    try{
      if(!await game.run('leave')||(exitRoute510&&!exitRoute510.current))return;
      const advanced=exitRoute510&&exitRoute510.current.hand!==T.handN;
      showToast?.(live||advanced?'Left table · Remaining chips return after scoring':ofcSessionLine510(stacks510.start[user.uid],me.stack),'info');
      onLeave();
    }finally{exitLock510.current=false}
  };
"""

def patch(s):
    def change(a,b):
        nonlocal s
        assert s.count(a)==1,a
        s=s.replace(a,b,1)
    change('</head>','<style id="pt510-leave">'+CSS+'</style>\n</head>')
    anchor='function WorldCardRoom491('
    change(anchor,JS+'\n'+anchor)
    original="button('Leave',()=>send('leave',{seatId,requestId:crypto.randomUUID()}),!me||!idle&&!me.waiting)"
    change(original,"durak?"+original+":h(WorldOfcLeave510,{key:JSON.stringify([uid,seatId]),t,me,seatId,busy,paused,send,start:stacks510.start[seatId]})")
    anchor="async function send(op,extra={},quiet=false){"
    change(anchor,"async function send(op,extra={},quiet=false,exit510=null){")
    anchor="if(window.fb.auth.currentUser?.uid!==uid||r.playVersion!==1)throw Error();"
    change(anchor,anchor+"""
   if(op==='leave'&&exit510){
    if(extra.seatId!==state.seat?.id||r.seat!==null||!Number.isFinite(r.balance))throw Error();
    forgetOfcSeat510(uid,extra.seatId);
    report(!r.replayed&&state.balance+exit510.amount===r.balance?
      ofcSessionLine510(exit510.start,exit510.amount):'Seat released · WORLD balance '+ofcChips510(r.balance)+' chips');
   }""")
    anchor="const handleLeave=async()=>{if(ownBoard&&T.status==='playing'&&!window.confirm('Leaving now marks this hand as a foul. Your remaining stack returns when the hand finishes. Leave?'))return;if(!isSeated||await game.run('leave'))onLeave();};"
    change(anchor,CLUB)
    # The hand component itself remounts when the server removes the seat.
    # Keep the navigation guard on the table, keyed by table ID and viewer.
    anchor="const handKey = JSON.stringify([tableDocId,user.uid,table?.handN ?? 0,seated]);"
    change(anchor,anchor+"""
  const exitRoute510=React.useRef(null);
  React.useLayoutEffect(()=>{
    exitRoute510.current={hand:table?.handN};
    return ()=>{exitRoute510.current=null};
  },[tableDocId,user.uid,table?.handN]);""")
    for anchor in ("key:handKey + '/' + table.status, user,onLeave,game,ch,review,showToast",
                   "function OFCHandView({user,onLeave,game,ch,review,showToast"):
        change(anchor,anchor+",exitRoute510")
    anchor="h('div', {className:'ofc-role'},"
    change(anchor,"""isSeated?h('button',{type:'button',className:'ofc-back pt510-leave',onClick:handleLeave,disabled:game.busy},'Leave'):"""+anchor)
    anchor="h('header', {className: 'ofc-mast'},"
    change(anchor,"""exitOpen510&&isSeated&&h(OfcExitConfirm510,{world:false,live:ownBoard&&T.status==='playing',start:stacks510.start[user.uid],stack:me.stack,busy:game.busy,accept:confirmExit510,cancel:()=>setExitOpen510(false)}),
  """+anchor)
    return s
