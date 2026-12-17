// Only pass the current seat's private hand data. This view has no open/close action.
function PrivateDiscards495({cards}) {
 const h=React.createElement;
 if(!Array.isArray(cards))return null;
 return h('aside',{className:'pt495-disc','aria-label':'My discards','aria-live':'polite'},
   h('span',null,'DISCARDS'),
   h('div',{className:'pt495-history'},...Array.from({length:Math.max(cards.length,4)},(_,i)=>{
    const c=cards[i];
    if(!c||c.hidden)return h('i',{key:i,'aria-hidden':true});
    const rank=pt495Rank(c),suit=pt495Suit(c);
    return h('b',{key:c.id||i,'aria-label':c.v===0?'Joker':rank+' '+suit,'data-suit':suit,'data-ten':rank==='10'},
     c.v===0?'Jkr':rank,c.v!==0&&h('em',null,suit));
   })));
}
function pt495Rank(c){
 return ({0:'Joker',11:'J',12:'Q',13:'K',14:'A'})[c?.v]||String(c?.val??c?.v??'');
}
function pt495Suit(c){
 return ({S:'♠',H:'♥',D:'♦',C:'♣'})[String(c?.suit).toUpperCase()]||c?.suit||'';
}
function qualifies495(row,p){
 if(!row||row.foul!==false)return false;
 if(typeof row.rainbow==='boolean')return row.rainbow;
 const top=row.top||p?.top||[];
 if(top.length!==3||top.some(c=>c.hidden))return false;
 const v=top.map(c=>Number(c.v===0?row.resolved?.[c.id]?.v:c.v));
 if(v.some(x=>!x))return /^(?:Three .+|Trips|Pair of (?:Q|K|A|Queens|Kings|Aces))$/i.test(row.hands?.t||'');
 return v.some(x=>v.filter(y=>x===y).length>=(x>=12?2:3));
}
function Card495({c}){
 const h=React.createElement;
 if(!c||c.hidden)return h(PCard,{hidden:true,size:'lg'});
 if(c.v===0)return h('span',{className:'pt495-wild','aria-label':'Joker'},h('b',null,'★'),h('small',null,'JOKER'));
 return h(PCard,{size:'lg',card:{suit:pt495Suit(c),val:pt495Rank(c)}});
}
function back495(){
 try{return JSON.parse(localStorage.getItem('pkSkin')||'{}')?.back||'silver'}catch{return 'silver'}
}
const rainbowSounds495=new Set();
function taDa495(hand){
 if(!hand||rainbowSounds495.has(hand))return;
 rainbowSounds495.add(hand);
 if(rainbowSounds495.size>80)rainbowSounds495.delete(rainbowSounds495.values().next().value);
 if(document.hidden||window.__pkMuted||window.__pkVolume===0)return;
 try{
  const ctx=sfxCtx();
  if(!ctx||ctx.state!=='running')return;
  const mix=ctx.createGain();
  mix.gain.value=SFX.bus&&SFX.master?0.11:0.11*(window.__pkVolume??0.7);
  mix.connect(SFX.bus||ctx.destination);
  const start=ctx.currentTime+.015;
  // Short brass pickup followed by a sustained, brighter chord.
  for(const [offset,duration,notes] of [[0,.145,[392,494,587]],[.17,.92,[523.25,659.25,784,1046.5]]]){
   for(const hz of notes){
    const t=start+offset,amp=ctx.createGain(),tone=ctx.createOscillator(),filter=ctx.createBiquadFilter();
    tone.type='sawtooth';tone.frequency.value=hz;
    tone.detune.setValueAtTime(-26,t);tone.detune.linearRampToValueAtTime(0,t+.04);
    filter.type='lowpass';filter.frequency.setValueAtTime(2650,t);filter.frequency.exponentialRampToValueAtTime(1100,t+duration);
    amp.gain.setValueAtTime(.001,t);amp.gain.exponentialRampToValueAtTime(.72,t+.018);amp.gain.linearRampToValueAtTime(.51,t+duration*.55);amp.gain.exponentialRampToValueAtTime(.001,t+duration);
    tone.connect(filter);filter.connect(amp);amp.connect(mix);tone.start(t);tone.stop(t+duration+.02);
   }
  }
 }catch{playSnd('win')}
}
function Rainbow495({hand,at,now}){
 const h=React.createElement;
 React.useEffect(()=>{if(!at||Number(now)-Number(at)<5000)taDa495(hand)},[hand]);
 return h('span',{className:'pt495-rainbow',role:'status'},
  h('span',{className:'pt495-arc','aria-hidden':true}),
  h('b',null,'RAINBOW!'));
}
function useDeal495(hand,ids){
 const prev=React.useRef({hand:null,ids:[]});
 React.useEffect(()=>{
  const cards=ids.filter(Boolean);
  const n=cards.filter(id=>hand!==prev.current.hand||!prev.current.ids.includes(id)).length;
  prev.current={hand,ids:cards};
  if(n&&hand&&typeof playSnd==='function')playSnd('deal',Math.min(6,n),.07);
 },[hand,ids.join('|')]);
}
// A privileged view is requested independently of table polling. No private
// snapshot is merged into the public table, used for moves or persisted.
function CardOversight497({uid,seatId,t}){
 const h=React.createElement,[scope,opt]=React.useState(null),[snapshot,show]=React.useState(null);
 const [,refresh]=React.useState(0);
 const eligibility=()=>{
  if(document.hidden||!isGodUser({uid}))return null;
  const g=window.fb.viewerGrant;
  return JSON.stringify([uid,g.email,g.generation,seatId,t.game]);
 };
 const grant=eligibility(),enabled=!!grant&&scope===grant;
 const key=JSON.stringify([scope,t.handId,t.version]);
 React.useEffect(()=>{
  const revoke=()=>{if(!scope||eligibility()!==scope){show(null);opt(null)}refresh(v=>v+1)};
  window.addEventListener('pokerten-access-changed',revoke);
  document.addEventListener('visibilitychange',revoke);
  const stop=window.fb.onIdTokenChanged?.(window.fb.auth,revoke);
  return ()=>{window.removeEventListener('pokerten-access-changed',revoke);document.removeEventListener('visibilitychange',revoke);if(typeof stop==='function')stop()};
 },[scope,uid,seatId,t.game]);
 React.useEffect(()=>{
  let current=true;
  show(null);
  if(!enabled||!t.handId||!t.version)return;
  const get=async()=>{
   try{
    const data=await window.fb.fx('pkWorld',{op:'cardPeek',seatId,handId:t.handId,version:t.version});
    if(!current||eligibility()!==scope)return;
    if(data?.seatId!==seatId||data.handId!==t.handId||data.version!==t.version||data.game!==t.game||
      !Array.isArray(data.players)||!Array.isArray(data.deck))throw Error();
    show({key,data});
   }catch{if(current){show(null);opt(null)}}
  };
  get();
  return ()=>{current=false};
 },[enabled,key]);
 if(!grant)return null;
 const view=enabled&&snapshot?.key===key?snapshot.data:null;
 const strip=(name,xs,id)=>xs?.length?h('div',{key:id,className:'pt497-strip'},h('strong',null,name),
  h('div',null,...xs.map((c,i)=>h('span',{className:'w491-card',key:i},h(Card495,{c}))))):null;
 return h('div',{className:'pt497-monitor'},
  h('button',{type:'button',className:'w491-action pt497-eye','aria-label':'GOD MODE','aria-pressed':enabled,
   onClick:()=>{show(null);opt(enabled?null:eligibility())}},
   h('svg',{viewBox:'0 0 24 24',width:21,height:21,fill:'none',stroke:'currentColor',strokeWidth:1.8,'aria-hidden':true},
   h('path',{d:'M2 12Q12 -4 22 12Q12 28 2 12Z'}),h('circle',{cx:12,cy:12,r:3.5}))),
  view&&h('aside',{className:'pt497-watch','aria-label':'GOD MODE · current hand'},
   ...view.players.flatMap(p=>{
    const seated=t.players.find(o=>o.id===p.id);
    if(!seated||seated.me)return [];
    const name=(seated.name||'Seat')+(p.isBot?' · CPU':'');
    const lines=[strip(name,t.game==='DURAK'?p.cards:p.pending,p.id)];
    for(const [k,label] of [['top','Top'],['mid','Middle'],['bot','Bottom']]){
     if(seated[k]?.some(c=>c.hidden))lines.push(strip(name+' · '+label,p[k],p.id+k));
    }
    return lines;
   }),strip('Stock · '+view.deck.length,view.deck,'stock')));
}
// Older WORLD servers omit the pile. Remember only the current seat's private
// draw, and wait for the server to return the exact new set of placed cards.
// This data is never persisted or inferred from opponents or the client draft.
function confirmedPile497(previous,t,me,uid,seatId){
 if(!me?.me||me.waiting||!seatId||t.game!=='OFC'||!t.version||
    (t.phase!=='card'&&!t.results?.rows?.length))return null;
 const owner=JSON.stringify([uid,seatId,me.id,t.handId,t.pool]);
 const board=['top','mid','bot'].flatMap(row=>me[row]||[]);
 const hasIds=cards=>cards.every(c=>c&&!c.hidden&&c.id!=null)&&new Set(cards.map(c=>c.id)).size===cards.length;
 if(!hasIds(board))return null;
 const ids=new Set(board.map(c=>c.id));
 const street=t.street||0,review=t.phase==='idle';
 const compatible=previous&&previous.owner===owner&&!(previous.review&&!review)&&
    previous.street<=street&&previous.board.every(id=>ids.has(id));
 let pile=compatible?previous.pile:[];
 if(Array.isArray(t.myDiscards))pile=t.myDiscards.filter(c=>c&&!c.hidden);
 else if(compatible&&previous.version!==t.version&&previous.draw.length){
  const {draw,need}=previous;
  if(ids.size===previous.board.length+need&&draw.filter(c=>ids.has(c.id)).length===need){
   const removed=draw.filter(c=>!ids.has(c.id));
   if(pile.length+removed.length<=4&&!removed.some(c=>pile.some(x=>x.id===c.id)))pile=pile.concat(removed);
  }
 }
 const hand=t.pending||[],need=t.need;
 const remember=t.turn&&!review&&((need===2&&hand.length===3)||(need===13&&hand.length>=14&&hand.length<=16))&&
    hasIds(hand)&&hand.every(c=>!ids.has(c.id));
 return {owner,pile,need,draw:remember?hand:[],version:t.version,street,board:[...ids],review};
}
// A tap immediately after a drag can end without the browser's compatibility
// click. Activate the same card on touch release, then ignore that follow-up.
// A new primary pointerdown rearms normal clicks. Keyboard clicks have detail 0.
function ptCardRelease498(e,guard){
 if(e.pointerType!=='touch')return;
 const el=e.currentTarget;
 e.preventDefault();
 guard.current=true;
 if(!document.hidden&&!el.disabled&&el.contains(document.elementFromPoint(e.clientX,e.clientY)))el.click();
}
function WorldCardRoom491({t,send,seatId,now,busy,notice,uid,canInspect}){
 const h=React.createElement,[selected,choose]=React.useState(null),[placements,setPlaces]=React.useState({});
 const readyAttempt=React.useRef(null);
 const players=t.players||[],me=players.find(p=>p.me),durak=t.game==='DURAK',idle=t.phase==='idle';
 const reviewing=!durak&&idle&&!!t.results?.rows?.length;
 const mine=me?.id,turn=!!t.turn&&!idle&&!me?.waiting;
 const remaining=Math.max(0,Math.ceil((Number(t.deadline||now)-now)/1000));
 const fmt=n=>Number(n||0).toLocaleString('en-US');
 const action=(a,extra={})=>send('table',{seatId,action:a,version:t.version,...extra});
 // Older tables require the same READY command again after each showdown.
 // Give the player time to read the results or leave. Newer tables with a
 // hand identifier already manage subsequent starts on the server.
 const legacyReview=!!t.results&&!t.handId&&!t.results.handId;
 const reviewKey=reviewing?JSON.stringify([seatId,...players.map(p=>[p.id,...['top','mid','bot'].flatMap(k=>(p[k]||[]).map(c=>c.id))])] ):null;
 React.useEffect(()=>{
  if(!idle||(t.results&&!legacyReview)||!me||me.ready||!t.ready||busy||!seatId)return;
  const key=JSON.stringify([uid,seatId,t.version]);
  if(readyAttempt.current===key)return;
  let timer;
  const arm=()=>{
   clearTimeout(timer);
   if(document.hidden||readyAttempt.current===key)return;
   timer=setTimeout(()=>{
    if(document.hidden||readyAttempt.current===key)return;
    readyAttempt.current=key;
    send('table',{seatId,action:'ready',version:t.version});
   },legacyReview?5200:250);
  };
  arm();
  document.addEventListener?.('visibilitychange',arm);
  return()=>{clearTimeout(timer);document.removeEventListener?.('visibilitychange',arm)};
 },[uid,seatId,t.version,idle,legacyReview,!!t.results,me?.ready,!!me,!!t.ready,busy]);
 React.useEffect(()=>{choose(null);setPlaces({})},[seatId,t.handId,t.version]);
 const priorPile=React.useRef(null);
 const snapshot=confirmedPile497(priorPile.current,t,me,uid,seatId);
 React.useEffect(()=>{priorPile.current=snapshot},[snapshot]);
 const drawn=snapshot?.pile||[];
 useDeal495(idle?null:t.handId||seatId,(durak?t.cards||[]:t.pending||[]).map(c=>c.id));
 // Legacy results omit joker assignments. Show an assignment only for a
 // complete public board whose royalties and validity agree with the server.
 const displays=React.useMemo(()=>{
  const out=new Map();
  if(reviewing)for(const p of players){
   let row=t.results.rows.find(r=>r.id===p.id);
   if(row&&row.foul===false&&!row.resolved&&typeof ofcBoard==='function'){
    const board=[...(p.top||[]),...(p.mid||[]),...(p.bot||[])];
    const jokers=board.filter(c=>c?.v===0).length;
    if(board.length===13&&jokers>0&&jokers<=2&&board.every(c=>c&&!c.hidden)){
     const calculated=ofcBoard(p);
     if(!calculated.foul&&calculated.roy===row.roy)row={...row,resolved:calculated.resolved};
    }
   }
   if(row)out.set(p.id,row);
  }
  return out;
 },[reviewKey,JSON.stringify(t.results?.rows)]);
 const byId=p=>displays.get(p.id);
 const rows=[['top','TOP',3],['mid','MIDDLE',5],['bot','BOTTOM',5]];
 const card=(c,fn,active=false,key,movable=false)=>h('button',{type:'button',className:'w491-card'+(active?' selected':''),key:key||c?.id,disabled:(!fn&&!movable)||busy,onClick:fn,...(movable?gesture(c,!!placements[c.id]):{}),'aria-pressed':active,'aria-label':c?.hidden||!c?'Hidden card':c.v===0?'Joker':pt495Rank(c)+' '+pt495Suit(c)},
  h(Card495,{c}),c?.wildResolved&&h('span',{className:'pt495-resolved'},'★'));
 const button=(label,fn,disabled=false,primary=false)=>h('button',{className:'w491-action'+(primary?' primary':''),type:'button',onClick:fn,disabled:busy||disabled},label);
 const status=p=>reviewing?(byId(p)?.foul?'Foul':(byId(p)?.pts>0?'+':'')+(byId(p)?.pts??0)+' pts'):p.out?'Finished':p.waiting?'Waiting':idle?(p.ready?'Ready':'Joining'):t.turnId===p.id?(durak&&p.id===t.defenderId?'Defending':'Playing'):durak?String(p.cardCount??0)+' cards':'Thinking';
 function profile(p,own=false){
  const active=!idle&&p.id===t.turnId;
  return h('div',{className:'w491-player'+(own?' w491-hero-player':'')+(active?' active':''),'data-turn':active,key:p.id},
   h('div',{className:'w491-portrait',style:{backgroundImage:'url("'+avatarUrl({avatarSeed:p.avatarSeed||'world-seat-'+p.id})+'")','--turn-arc':Math.min(360,remaining*14.4)+'deg'}},active&&h('span',{className:'w491-timer'},remaining)),
   h('div',{className:'w491-nameplate'},h('strong',null,own?'You':p.name||'Player'),h('span',null,'◈ ',fmt(p.stack))),
   h('small',{className:'w491-role'+(reviewing&&byId(p)?.pts>0?' pt497-positive':'')},status(p)),reviewing&&qualifies495(byId(p),p)&&h(Rainbow495,{hand:t.results.handId||t.handId||reviewKey,at:t.results.endedAt,now}));
 }
 // Only unconfirmed cards from this deal are editable. Preserve slot order on swaps.
 const pending=t.pending||[],count=Object.keys(placements).length;
 const editorKey=JSON.stringify([seatId,t.handId,t.version,turn]);
 const pointer=React.useRef(null),ignoreClick=React.useRef(false);
 const [drag,setDrag]=React.useState(null);
 const editable=id=>!durak&&turn&&!busy&&!!me&&pending.some(c=>c.id===id&&!c.hidden);
 function cancelDrag(){
  if(!pointer.current)return;
  pointer.current=null;ignoreClick.current=true;setDrag(null);
 }
 React.useEffect(()=>{
  cancelDrag();
  if(durak||typeof window==='undefined'||!window.addEventListener)return;
  window.addEventListener('blur',cancelDrag);
  document.addEventListener('visibilitychange',cancelDrag);
  return ()=>{window.removeEventListener('blur',cancelDrag);document.removeEventListener('visibilitychange',cancelDrag)};
 },[editorKey,busy,durak]);
 function possible(id,{swap,row,hand}){
  if(!editable(id))return false;
  if(swap)return swap!==id&&editable(swap)&&!!placements[swap];
  if(hand)return !!placements[id];
  const cap=rows.find(([key])=>key===row)?.[2];
  return !!cap&&placements[id]!==row&&(!!placements[id]||count<t.need)&&
   (me[row]||[]).length+Object.values(placements).filter(x=>x===row).length<cap;
 }
 function edit(id,dest){
  if(!dest||!possible(id,dest))return;
  const {swap,row,hand}=dest,entries=Object.entries(placements);
  const next=swap?entries.map(([key,r])=>[key===swap?id:key===id?swap:key,r]):entries.filter(([key])=>key!==id);
  if(row)next.push([id,row]);
  setPlaces(Object.fromEntries(next));choose(null);
  if(typeof playSnd==='function')playSnd(hand?'fold':'tile');
 }
 function hit(e,src){
  const el=document.elementFromPoint(e.clientX,e.clientY);
  if(!el||!src.editor?.contains(el)||el.closest('.pt495-disc'))return;
  const swap=el.closest('[data-stage]')?.dataset.stage;
  const row=el.closest('.own-board [data-row]')?.dataset.row;
  const dest=swap?{swap}:el.closest('.w491-pending')?{hand:true}:
   row&&el.closest('.w491-slot')?{row}:null;
  return dest&&possible(src.c.id,dest)?dest:null;
 }
 function start(e,c){
  if(!e.isPrimary||e.button!==0||pointer.current||!editable(c.id))return;
  const btn=e.currentTarget,box=btn.getBoundingClientRect();
  ignoreClick.current=false;
  try{btn.setPointerCapture(e.pointerId)}catch{return}
  pointer.current={c,key:editorKey,id:e.pointerId,editor:btn.closest('.w491-own-section'),x:e.clientX,y:e.clientY,width:box.width};
 }
 function track(e){
  const src=pointer.current;
  if(!src||src.id!==e.pointerId)return;
  if(src.key!==editorKey||!editable(src.c.id)||!['pointermove','pointerup'].includes(e.type))return cancelDrag();
  if(!src.moved&&Math.hypot(e.clientX-src.x,e.clientY-src.y)<6){
   if(e.type==='pointerup'){pointer.current=null;ptCardRelease498(e,ignoreClick)}
   return;
  }
  src.moved=true;
  const to=hit(e,src);
  if(e.type==='pointerup'){cancelDrag();edit(src.c.id,to);return}
  setDrag({c:src.c,x:e.clientX,y:e.clientY,width:src.width,to});
 }
 function gesture(c,staged){
  return {style:{touchAction:'none'},'data-movable':true,'data-stage':staged?c.id:undefined,'data-dragging':drag?.c.id===c.id,
   'data-swap-target':drag?.to?.swap===c.id,onPointerDown:e=>start(e,c),onPointerMove:track,onPointerUp:track,
   onPointerCancel:track,onLostPointerCapture:track,onContextMenu:e=>e.preventDefault(),
   onClick:e=>{
    if(ignoreClick.current&&e?.detail){ignoreClick.current=false;return}
    if(pointer.current||!editable(c.id))return;
    if(staged){if(selected)edit(selected,{swap:c.id});else edit(c.id,{hand:true})}
    else choose(selected===c.id?null:c.id);
   }};
 }
 const board=(p,own)=>h('section',{className:'w491-board'+(own?' own-board':''),key:p.id,'aria-label':own?'Your board':p.name+' board'},
  profile(p,own),
  h('div',{className:'w491-board-rows'},...rows.map(([key,title,cap])=>{
   const staged=own?Object.entries(placements).filter(([id,r])=>r===key).map(([id])=>pending.find(c=>c.id===id)).filter(Boolean):[];
   const filled=[...(p[key]||[]),...staged].map(c=>{const r=reviewing&&byId(p)?.resolved?.[c.id];return r?{...r,id:c.id,wildResolved:true}:c});
   const canPlace=own&&turn&&filled.length<cap&&(drag?drag.to?.row===key:!!selected&&count<t.need);
   return h('div',{className:'w491-line'+(canPlace?' target':''),key},
    h('div',{className:'w491-rowlabel'},h('small',null,title),h('span',null,filled.length+'/'+cap)),
    h('div',{className:'w491-slots','data-row':key},...filled.map((c,i)=>card(c,null,false,c.id||key+i,own&&turn&&staged.includes(c))),...Array.from({length:Math.max(0,cap-filled.length)},(_,i)=>own?h('button',{type:'button',key:'slot'+i,className:'w491-slot',disabled:!canPlace||busy,onClick:()=>edit(selected,{row:key}),'aria-label':'Place in '+title.toLowerCase()},canPlace?'+':''):h('i',{key:'slot'+i,className:'w491-slot','aria-hidden':true})),own&&key==='top'&&h(PrivateDiscards495,{cards:drawn})),
    own&&canPlace&&h('button',{type:'button',className:'w491-place-label',onClick:()=>edit(selected,{row:key})},'PLACE'));
  })));
 const result=t.results&&(durak?h('div',{className:'w491-result'},h('strong',null,t.results.winners?.length?(t.results.winners.length>1?'Winners · ':'Winner · ')+t.results.winners.join(', '):'Round complete'),t.results.loser&&h('span',null,'Durak · '+t.results.loser)):h('div',{className:'w491-result'},...(t.results.rows||[]).map(r=>h('span',{key:r.id},(players.find(p=>p.id===r.id)?.name||'Player')+' · '+(r.foul?'Foul':r.pts+' pts')+' · '+fmt(r.stack)))));
 const header=h('header',{className:'w491-header'},
  button('‹ Lobby',()=>send('lobby')),
  h('div',{className:'w491-title'},h('strong',null,durak?'DURAK':'CHINESE POKER'),h('small',null,durak?(t.variant==='perevodnoy'?'Transfer':'Classic')+' · '+t.deckSize+' cards':(t.variant==='classic'?'Classic':'Joker')+' · '+fmt(t.point)+' / point')),
  canInspect&&!idle&&t.handId&&me&&h(CardOversight497,{key:seatId,uid,seatId,t}),
  button('Leave',()=>send('leave',{seatId,requestId:crypto.randomUUID()}),!me||!idle&&!me.waiting));
 if(!me)return h('div',{className:'w491-game'},header,h('p',{role:'status'},'Connecting to table…'));
 const opponents=players.filter(p=>!p.me);
 const ownCards=t.cards||[],pairs=t.pairs||[];
 const statusText=notice||(idle&&t.results&&!t.ready?'Not enough chips · Leave to buy in':reviewing?(me.ready?'Waiting for another ready player…':'Hand complete'):idle?(me.ready?'Waiting for another ready player…':'Preparing your seat…'):turn?durak?(t.defenderId===mine?'Defend or take the cards':'Choose a card to attack'):(count===t.need?(pending.length>t.need?'Swap or confirm to discard':'Ready to confirm'):'Place '+(t.need-count)+' more'+(pending.length>t.need?' · Discard '+(pending.length-t.need):'')):'Waiting for '+(players.find(p=>p.id===t.turnId)?.name||'player'));
 const idleView=h('div',{className:'w491-waiting'},
  h('div',{className:'w491-idle-opponents'},...opponents.map(p=>profile(p)),opponents.length===0&&h('div',{className:'w491-open-seat'},h('span',null,'♧'),'Open seat')),
  h('div',{className:'w491-welcome'},h(WBrand),h('span',{className:'w491-waiting-progress','aria-hidden':true}),h('strong',null,result?'Hand complete':'Waiting for players'),result),
  profile(me,true));
 const activeDurak=h('div',{className:'w491-durak-layout'},
  h('div',{className:'w491-durak-opponents'},...opponents.map(p=>h('div',{key:p.id,className:'w491-durak-seat'},profile(p),!p.out&&p.cardCount>0&&h('div',{className:'w491-opponent-fan','aria-label':p.cardCount+' cards'},...Array.from({length:Math.min(6,p.cardCount)},(_,i)=>card(null,null,false,'back'+i)))))),
  h('div',{className:'w491-battle'},h('div',{className:'w491-stock'},h('div',{className:'w491-deck'},t.stock>0&&card(null,null,false,'deck'),h('b',null,t.stock??0)),h('div',{className:'w491-trump'},t.trump?card(t.trump,null,false,'trump'):t.trumpSuit?h('b',{className:'w491-trump-suit'},t.trumpSuit):null,h('small',null,'TRUMP'))),
   h('div',{className:'w491-battle-center'},h('div',{className:'w491-table-mark'},h(WBrand)),h('div',{className:'w491-pairs','data-n':pairs.length,'aria-label':'Attack and defence cards'},...pairs.map((p,i)=>h('div',{className:'w491-pair',key:i},card(p.a,null,false,'attack'),p.d&&card(p.d,null,false,'defence')))),pairs.length===0&&!turn&&h('span',{className:'w491-empty-battle'},'Waiting for attack'))),
  h('div',{className:'w491-hero-area'},profile(me,true),h('div',{className:'w491-own','data-long':ownCards.length>8,style:{'--n':ownCards.length},'aria-label':'Your cards'},...ownCards.map((c,i)=>{
    const angle=ownCards.length>8?0:(i-(ownCards.length-1)/2)*Math.min(6,32/ownCards.length);
    return h('div',{key:c.id,className:'pt495-inhand',style:{'--angle':angle+'deg','--rise':(angle*angle*.05)+'px','--order':i}},card(c,turn?()=>choose(c.id===selected?null:c.id):null,selected===c.id));
   }))));
 const activeOfc=h('div',{className:'w491-ofc-layout'},
  h('div',{className:'w491-opponents','data-count':opponents.length},...opponents.map(p=>board(p,false))),
  h('div',{className:'pt495-signature'},h(WBrand)),h('div',{className:'w491-own-section'},board(me,true),!reviewing&&h('div',{className:'w491-own w491-pending','data-big':pending.length>5,'data-return-target':!!drag?.to?.hand,'aria-label':'Cards to place'},...pending.filter(c=>!placements[c.id]).map(c=>card(c,null,selected===c.id,c.id,turn)),pending.length>0&&count===pending.length&&h('span',{className:'pt495-return'},'Drag here to return a card'))));
 return h('div',{className:'ww-game w491-game '+(durak?'w494-durak':'w494-ofc'),'data-idle':idle,'data-review':reviewing,'data-ptback':back495(),dir:'ltr'},header,
  drag&&ReactDOM.createPortal(h('div',{className:'pt495-drag w491-card','data-ptback':back495(),'aria-hidden':true,style:{left:drag.x,top:drag.y,'--card':drag.width+'px'}},h(Card495,{c:drag.c})),document.body),
  h('main',{className:'w491-felt'},idle&&!reviewing?idleView:durak?activeDurak:activeOfc),
  h('footer',{className:'w491-dock'},
   h('div',{className:'w491-status',role:'status'},h('span',null,statusText),turn&&h('b',null,remaining+'s')),
   idle?((!t.results||legacyReview&&!!notice)&&!me.ready&&button('READY',()=>action('ready'),!t.ready,true)):turn&&(durak?h('div',{className:'w491-controls'},button('PLAY',()=>action('play',{cardId:selected}),!selected,true),t.defenderId===mine?button('TAKE',()=>action('take'),!pairs.length):button('PASS',()=>action('pass'),!pairs.length||pairs.some(p=>!p.d))):h('div',{className:'w491-controls'},button('RESET',()=>{setPlaces({});choose(null)},!!drag||!count&&!selected),button('CONFIRM '+count+'/'+t.need,()=>action('place',{placements}),!!drag||count!==t.need,true)))));
}
