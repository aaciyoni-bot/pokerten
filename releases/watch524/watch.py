"""WORLD read-only room entry and exact-table buy-in."""
import felt,view
STYLE = r"""
<style id="watch524">
#root .ww-top .pt-view524::before{display:none}
#root .watch-warn524{position:absolute;top:52px;z-index:88;align-self:center;border-radius:10px;padding:5px 12px;background:#0e2436;color:#f8d295;font-size:12px;pointer-events:none}
#root .w13 .x-list .pt-pool:has(> .watch-enter524){
 display:grid;grid-template-columns:1fr 1fr;grid-template-rows:auto 40px;gap:0;margin:2cqw 0;
 border-radius:14px;background:linear-gradient(135deg,#13293c,#071421);box-shadow:inset 0 0 0 1px #304659;
}
#root .w13 .x-list .pt-pool:has(> .watch-enter524)>.x-row{grid-column:1/3;width:100%;margin:0;border-radius:14px 14px 0 0;border-bottom-color:#304659}
#root .w13 .x-list .pt-pool:has(> .watch-enter524)>.wr-stakes{grid-column:1/3}
#root .w13 .pt-pool :is(.watch-enter524,.watch-join524){
 display:flex;align-items:center;justify-content:center;flex-wrap:nowrap;gap:7px;padding:0 4px;
 min-width:0;border:none;box-shadow:none;background:none;cursor:pointer;
 font:700 clamp(12px,3.6cqw,16px)/1.05 system-ui,sans-serif;text-shadow:none;color:#aff0ff;
}
#root .w13 .pt-pool .watch-join524{color:#f5d387;border-left:1px solid #304659}
#root .w13 .pt-pool .watch-join524:disabled{opacity:.58}
#root .w13 .pt-pool :is(.watch-enter524,.watch-join524):is(:hover,:focus-visible){background:#487a9e30}
#root .watch-room524{
 margin:auto;padding:0;border:0;box-sizing:border-box;position:fixed;inset:0;width:100%;height:100%;
 max-width:none;max-height:none;overflow:hidden;color:#eef8ff;background:#061426;outline:none;
}
#root .watch-room524[open]{display:flex;flex-direction:column}
#root .watch-room524::backdrop{background:#04101f}
#root .watch-room524 .watch-dock524{
 flex:none;position:relative;z-index:75;background:linear-gradient(#10263c,#071526);
 border-top:1px solid #314b64;padding:10px 12px max(10px,env(safe-area-inset-bottom));
}
#root .watch-room524 button:not(.pt-view506):not(.watch-back524){
 border:1px solid #41617b;color:#e5f3ff;border-radius:12px;font:750 14px/1.14 system-ui,sans-serif;
 background:linear-gradient(#254867,#122941);min-height:44px;padding:7px 14px;cursor:pointer;min-width:0;
}
#root .watch-room524 button:is(.watch-sit524,.watch-confirm524){background:linear-gradient(#ffe59a,#e7a038);border-color:#ffdc8a;color:#30200a;font-weight:850}
#root .watch-room524 button:disabled{cursor:default;opacity:.65}
#root .watch-room524 button:focus-visible{outline:2px solid #aff2ff;outline-offset:1px}
#root .watch-row524{display:flex;justify-content:space-between;align-items:center;gap:10px;width:100%;max-width:520px;margin:auto}
#root .watch-row524>div{flex:1 0 auto;display:grid;gap:3px}
#root .watch-row524 b{font-size:15px;font-variant-numeric:tabular-nums;color:#f5faff}
#root .watch-row524 small{font-size:12px;color:#abc9dd}
#root .watch-row524 .watch-sit524{flex:1}
#root .watch-shade524{position:absolute;inset:0;z-index:150;display:flex;justify-content:center;align-items:flex-end;background:#0010219e}
#root .watch-sheet524{width:min(100%,480px);border:1px solid #446281;background:linear-gradient(#142f47,#08192b);padding:18px 18px max(18px,env(safe-area-inset-bottom));border-radius:24px 24px 0 0;max-height:95%;overflow:auto;box-shadow:0 -10px 42px #0006}
#root .watch-sheet524 input{width:100%;display:block;accent-color:#ffcf6e;height:42px;margin:6px 0}
#root .watch-sheet524 .watch-row524>button{flex:1}
#root .watch-sheet524 small,#root .watch-sheet524 p{font:500 13px/1.4 system-ui,sans-serif;color:#c4dae9}
#root .watch-sheet524 p{margin:12px auto}
#root .watch-room524 .watch-status524{margin:auto;text-align:center;display:grid;gap:14px;padding:22px}
#root .watch-side524{display:flex;flex-direction:column;height:100%;min-height:0;background:radial-gradient(ellipse,#0c4256,#061527 77%);color:#f7fbff}
#root .watch-side524 .ws-mat{display:grid;margin:auto;align-content:center;width:min(100%,650px);gap:12px;padding:16px;overflow:auto;min-height:0}
#root .watch-side524 header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px;background:#071723}
#root .watch-side524 article{padding:12px;border-radius:14px;border:1px solid #2d5168;background:#08273cde}
#root .watch-side524 article.on{border-color:#42dbbb}
#root .watch-side524 .ws-strip{display:flex;gap:3px;padding-top:5px;flex-wrap:wrap}
</style>
"""
LABELS = """  Object.assign(messages,{
    "Sit down":["Sentarse","להתיישב","Сесть","الجلوس","S’asseoir"],
    "Seat unavailable":["Asiento no disponible","המקום אינו זמין","Место недоступно","المقعد غير متاح","Place indisponible"],
    "Check your seat in the lobby":["Comprueba tu asiento en la sala","יש לבדוק את מצב הישיבה בלובי","Проверьте место в лобби","تحقق من مقعدك في الردهة","Vérifiez votre place dans le lobby"]
  });
"""
PUBLIC = r"""
function watchData524(reply,room){
 const t=reply?.table;
 const check=ok=>{if(!ok)throw Error()};
 const amount=n=>Number.isSafeInteger(n)&&n>=0;
 const card=c=>c===null?null:(Number.isInteger(c?.r)&&c.r>=2&&c.r<=14&&['♠','♥','♦','♣'].includes(c.s)||
  room.game==='OFC'&&c?.r===0&&c.s==='🃏')?{r:c.r,s:c.s}:null;
 const strip=(cs,n)=>Array.isArray(cs)?cs.slice(0,n).map(card):[];
 const poker=!['OFC','DURAK'].includes(room.game);
 check(reply?.watchVersion===1&&Number.isFinite(reply.serverNow)&&t?.observing===true&&t.privileged===false&&
   t.id===room.id&&t.pool===room.pool&&t.game===room.game&&t.capacity===room.capacity&&
   t.sb===room.sb&&t.bb===room.bb&&amount(t.pot)&&Array.isArray(t.seats)&&t.seats.length<=t.capacity&&
   typeof t.joinable==='boolean'&&typeof t.phase==='string'&&typeof t.version==='string'&&
   (poker?['Preflop','Flop','Turn','River','idle']:['card','idle']).includes(t.phase));
 const board=strip(t.board,5),taken=new Set();
 check(Array.isArray(t.board)&&board.length===t.board.length&&board.every(Boolean)&&
   (poker?t.phase==='idle'?[0,3,4,5].includes(board.length):board.length===({Preflop:0,Flop:3,Turn:4,River:5})[t.phase]:!board.length));
 const seats=t.seats.map(p=>{
  check(p&&!p.me&&!taken.has(p.index)&&amount(p.index)&&p.index<room.capacity&&amount(p.stack));
  taken.add(p.index);
  const revealed=poker&&t.phase==='idle'&&board.length===5&&p.revealed===true&&!p.fold&&!p.waiting;
  return {index:p.index,stack:p.stack,bet:amount(p.bet)?p.bet:0,won:amount(p.won)?p.won:0,
    alias:typeof p.alias==='string'?p.alias.slice(0,32):'',label:['Fold','Call','Check','Raise','Bet'].includes(p.label)?p.label:'',
    sittingOut:!!p.sitOut,sitOut:!!p.sitOut,waiting:!!p.waiting,fold:!!p.fold,out:!!p.out,
    cardCount:amount(p.cardCount)?p.cardCount:0,revealed,cards:revealed?strip(p.cards,7):[],
    top:strip(p.top,3),mid:strip(p.mid,5),bot:strip(p.bot,5)};
 });
 return {seats,board,version:t.version,phase:t.phase,pot:t.pot,turn:t.turn,button:t.button,deadline:t.deadline,
  joinable:t.joinable&&seats.length<t.capacity,blocked:t.seatBlocked===true,stock:amount(t.stock)?t.stock:0,
  pairs:Array.isArray(t.pairs)?t.pairs.slice(0,6).map(p=>[card(p?.a),card(p?.d)]):[],trump:card(t.trump)};
}
function SideRail524({t,room,back,dock}){
 const h=React.createElement,ofc=room.game==='OFC';
 const row=(cs,key)=>cs.length>0&&h('div',{className:'ws-strip',key},cs.map((c,i)=>
  c?.r===0?h('span',{key:i},'★'):h(PCard,{key:i,hidden:!c,size:'xs',card:c?{val:String(({11:'J',12:'Q',13:'K',14:'A'})[c.r]||c.r),suit:c.s}:null})));
 return h('div',{className:'watch-side524',dir:'ltr'},
   h('header',null,h('button',{type:'button',className:'watch-return524',onClick:back},ptL518.t('Back')),
    h('b',null,gameName519(ofc?'Chinese Poker':'Durak')),h('small',null,ptL518.t('Spectating'))),
   h('section',{className:'ws-mat'},
    !t.seats.length&&h('p',null,ptL518.t('Waiting for players')),
    !ofc&&t.phase==='card'&&h('article',null,ptL518.t('Stock ')+t.stock,row([...(t.trump?[t.trump]:[]),...t.pairs.flat().filter(Boolean)],'pairs')),
    t.seats.map(p=>h('article',{key:p.index,className:p.index===t.turn?'on':''},
     h('div',{className:'watch-row524'},h('b',null,p.alias||'#'+(p.index+1)),h('span',null,formatShort(p.stack))),
     ofc?[row(p.top,0),row(p.mid,1),row(p.bot,2)]:row(Array(Math.min(p.cardCount,10)).fill(null),0)))),
   dock);
}
function WorldWatch524({uid,room,profile,wallet,state,busy,now,back,join}){
 const h=React.createElement,L=ptL518.t,fmt=n=>n.toLocaleString('en-US');
 const ref=React.useRef(null),focus=React.useRef(null),flight=React.useRef(false),last=React.useRef(null);
 const [t,show]=React.useState(null),[error,fail]=React.useState(false),[refresh,retry]=React.useReducer(v=>v+1,0);
 const [buy,choose]=React.useState(null),[interrupted,interrupt]=React.useState(false);
 const current=()=>window.fb?.auth?.currentUser?.uid===uid&&!document.hidden;
 const escape=React.useRef(null);
 const leave=()=>{if(!flight.current)buy!==null?choose(null):back()};
 escape.current=leave;
 React.useLayoutEffect(()=>{
  const d=ref.current,origin=document.activeElement;
  if(d.showModal)d.showModal();else d.setAttribute('open','');
  const handle=()=>{escape.current();if(flight.current||focus.current){push()}};
  function push(){try{history.pushState({...history.state,watchRoom524:true},'');ptModalBack506=handle}catch{}}
  push();
  return()=>{
   if(ptModalBack506===handle){ptModalBack506=null;if(history.state?.watchRoom524)ptPopViewer506()}
   d.close?.();if(origin?.isConnected)origin.focus({preventScroll:true});
  };
 },[]);
 React.useLayoutEffect(()=>{if(buy!=null)focus.current?.focus({preventScroll:true})},[buy!==null]);
 React.useEffect(()=>{
  let ended=false,timer,epoch=0;
  async function read(){
   if(ended||!current())return;
   const job=++epoch;
   try{
    const r=await window.fb.fx('pkWorld',{op:'watch',pool:room.pool,roomId:room.id});
    if(ended||job!==epoch||!current())return;
    const view=watchData524(r,room);
    show(view);fail(false);
    timer=setTimeout(read,view.phase==='idle'?3500:1800);
   }catch{
    if(ended||job!==epoch||!current())return;
    show(null);choose(null);fail(true);
   }
  }
  const reset=()=>{++epoch;clearTimeout(timer);show(null);choose(null);if(current())read()};
  document.addEventListener('visibilitychange',reset);
  read();
  return()=>{ended=true;clearTimeout(timer);document.removeEventListener('visibilitychange',reset)};
 },[uid,room.id,refresh]);
 const low=!Number.isSafeInteger(wallet.balance)||wallet.balance<room.min;
 const limit=Math.min(room.max,wallet.balance);
 const reason=interrupted?'Check your seat in the lobby':state.seat?'Already seated':state.registered?'Registered for tournament':t?.blocked?'Seat unavailable':
  !t?.joinable?'Full':low?'Insufficient WORLD chips':'';
 const valid=Number.isSafeInteger(buy)&&buy>=room.min&&buy<=limit;
 async function confirm(){
  if(reason||busy||flight.current||!current()||!valid)return;
  flight.current=true;
  try{
   const token=last.current?.amount===buy?last.current:{amount:buy,requestId:crypto.randomUUID()};
   last.current=token;
   const ok=await join({pool:room.pool,roomId:room.id,...token});
   if(!ok&&current()){interrupt(true);choose(null)}
  }finally{flight.current=false}
 }
 const status=h('div',{className:'watch-status524',role:'status'},
  h('b',null,L(error?'This table is unavailable.':'Opening table…')),
  error&&h('button',{type:'button',onClick:()=>{fail(false);retry()}},L('Refresh')),
  h('button',{type:'button',className:'watch-exit524',onClick:leave},L('Back to lobby')));
 const dock=t&&h('footer',{className:'watch-dock524'},h('div',{className:'watch-row524'},
   h('div',null,h('small',{dir:'auto'},L('Seats')+' · '+t.seats.length+'/'+room.capacity),
    h('b',{dir:'ltr'},fmt(room.min)+' – '+fmt(room.max))),
   h('button',{type:'button',className:'watch-sit524',dir:'auto',disabled:!!reason||busy,onClick:()=>choose(room.min)},L(reason||'Sit down'))));
 const sheet=buy!==null&&t&&h('div',{className:'watch-shade524',onClick:e=>{if(e.target===e.currentTarget)leave()}},
  h('section',{className:'watch-sheet524',role:'dialog','aria-modal':true,'aria-label':L('Buy-in'),dir:'auto'},
   h('div',{className:'watch-row524'},h('b',null,L('Buy-in')),h('b',{dir:'ltr'},fmt(buy))),
   h('input',{type:'range',min:room.min,max:Math.max(room.min,limit),step:1,ref:focus,'aria-label':L('Buy-in'),value:buy,disabled:busy||!!reason,onChange:e=>choose(Number(e.target.value))}),
   h('div',{className:'watch-row524',dir:'ltr'},h('small',null,fmt(room.min)),h('small',null,fmt(limit))),
   h('p',{dir:'auto'},worldDisclosure()),
   h('div',{className:'watch-row524'},
    h('button',{type:'button',disabled:busy,onClick:leave},L('Cancel')),
    h('button',{type:'button',className:'watch-confirm524',disabled:busy||!!reason||!valid,onClick:confirm},reason?L(reason):L('Join table ')+fmt(buy)))));
 const body=!t||!current()?status:['OFC','DURAK'].includes(room.game)?
  h(SideRail524,{room,t,back:leave,dock}):
  h(WorldClubFelt,{key:room.id,t,uid,profile,wallet,variant:room.game,sb:room.sb,cap:room.capacity,tour:false,
    busy,now,id:room.id,seatId:null,paused:false,canView524:true,spectator524:{back:leave,dock}});
 return ReactDOM.createPortal(h('dialog',{className:'watch-room524',dir:'ltr',ref,'aria-label':L('Spectating'),
  onCancel:e=>{e.preventDefault();leave()}},h('div',{style:{display:'flex',flexDirection:'column',height:'100%',minHeight:0},inert:sheet?'':undefined},body),sheet),document.getElementById('root'));
}
"""

def apply(html):
    html=view.apply(felt.apply(html))
    def change(a,b):
        nonlocal html
        if html.count(a)!=1:raise ValueError((a,html.count(a)))
        html=html.replace(a,b)
    marker='  const names = {en:'
    change(marker,LABELS+marker)
    marker='<style id="watch-felt524">'
    change(marker,STYLE+marker)
    marker='function WorldPlay({uid,initial,onBalance,profile,wallet,layout,header,onClubs,paused}){'
    change(marker,PUBLIC+'\n'+marker+"""
 const [watchRoom524,watch524]=React.useState(null);
 const watching524=!!watchRoom524;
 React.useLayoutEffect(()=>{if(paused)watch524(null)},[paused]);""")
    change("  if(atFloor)return; if(paused){","  if(atFloor)return; if(paused||watching524){")
    change(" },[mode,paused,!!atFloor,state.registered,"," },[mode,paused,watching524,!!atFloor,state.registered,")
    change("   if(op==='join'&&!r.replayed&&r.seat?.id","""   if(op==='join'&&watching524&&(!r.seat?.id||r.seat.pool!==extra.pool||r.seat.table!==extra.roomId))throw Error();
   if(op==='join'&&!r.replayed&&r.seat?.id""")
    change("?'lobby':op);\n  }catch(e){if(seq===sequence.current)report(","""?'lobby':op);
   if(op==='join'&&watching524)watch524(null);
   return true;
  }catch(e){if(seq===sequence.current)report(""")
    change("seatId:tour?null:state.seat.id,paused});","seatId:tour?null:state.seat.id,paused,canView524:state.worldFeatures?.watchSeat===1});")
    change(" const [filter,setFilter]=React.useState('All'),[expanded,expand]=React.useState(null);","""
 const [filter,setFilter]=React.useState('All'),[expanded,expand]=React.useState(null);
 const hasWatch524=state.worldFeatures?.watchSeat===1&&state.worldFeatures?.liveRooms===1;
 const viewable524=t=>hasWatch524&&typeof t.id==='string'&&t.id.startsWith(t.pool+'-')&&
   ['NLH','PLO4','PLO5','PLO6','PLO7','OFC','DURAK'].includes(t.game)&&!!t.capacity&&
   Number.isSafeInteger(t.min)&&Number.isSafeInteger(t.max)&&t.min>0&&t.max>=t.min&&state.seat?.table!==t.id;
 function entry524(t){
  if(paused||busy||!viewable524(t)||window.fb.auth.currentUser?.uid!==uid)return;
  report('');changeStack(null);expand(null);watch524(t);
 }""")
    change("'aria-expanded':expanded===roomKey(t),style:", "'aria-expanded':viewable524(t)?undefined:expanded===roomKey(t),'aria-haspopup':viewable524(t)?'dialog':undefined,style:")
    change("onClick:()=>{changeStack(null);expand(expanded===roomKey(t)?null:roomKey(t))}},","onClick:()=>{if(viewable524(t))return entry524(t);changeStack(null);expand(expanded===roomKey(t)?null:roomKey(t))}},")
    change('    expanded===roomKey(t)&&stakes(t,true))))',"""    viewable524(t)&&h('button',{type:'button',className:'watch-enter524','aria-haspopup':'dialog',disabled:busy||paused,onClick:()=>entry524(t)},
     h('svg',{width:19,height:16,viewBox:'0 0 22 16',fill:'none',stroke:'currentColor',strokeWidth:1.6,'aria-hidden':true},h('path',{d:'M1 8Q11 -5.5 21 8Q11 21.5 1 8Z'}),h('circle',{cx:11,cy:8,r:3})),ptL518.t('Watch')),
    viewable524(t)&&h('button',{type:'button',className:'watch-join524','aria-expanded':expanded===roomKey(t),
      disabled:busy||paused||t.joinable===false||t.count>=t.capacity||!!state.seat||!!state.registered,
      onClick:()=>{changeStack(null);expand(expanded===roomKey(t)?null:roomKey(t))}},ptL518.t(t.joinable===false||t.count>=t.capacity?'Full':'Sit down')),
    expanded===roomKey(t)&&stakes(t,true))))""")
    change("  !paused&&(mode==='mtt'&&!state.registered||mode==='lobby'&&filter!=='RUMMY'","  !paused&&(mode==='mtt'&&!state.registered||mode==='lobby'&&(!hasWatch524||isGodUser(profile)&&['OFC','DURAK'].includes(filter))&&filter!=='RUMMY'")
    change(" state.casino&&state.casino.phase!=='settled'&&mode==='casino'?null:header,".lstrip(),"""state.casino&&state.casino.phase!=='settled'&&mode==='casino'?null:header,
  !paused&&watchRoom524&&mode==='lobby'&&h(WorldWatch524,{key:uid+'-'+watchRoom524.id,uid,room:watchRoom524,profile,wallet,state,busy,now,
    back:()=>{watch524(null);report('')},join:params=>send('join',params)}),""")
    return html
