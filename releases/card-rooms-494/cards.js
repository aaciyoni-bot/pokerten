function WorldCardRoom491({t,send,seatId,now,busy,notice}){
 const h=React.createElement,[selected,choose]=React.useState(null),[placements,setPlaces]=React.useState({});
 const readyAttempt=React.useRef(null);
 const players=t.players||[],me=players.find(p=>p.me),durak=t.game==='DURAK',idle=t.phase==='idle';
 const mine=me?.id,turn=!!t.turn&&!idle&&!me?.waiting;
 const remaining=Math.max(0,Math.ceil((Number(t.deadline||now)-now)/1000));
 const fmt=n=>Number(n||0).toLocaleString('en-US');
 const action=(a,extra={})=>send('table',{seatId,action:a,version:t.version,...extra});
 // Readiness is the existing server command. Never create seats, cards or balances in the client.
 // Attempt once per server snapshot, not once per render; retain an explicit retry.
 React.useEffect(()=>{
  if(!idle||!me||me.ready||!t.ready||busy||!seatId||document.hidden)return;
  const key=seatId+'/'+t.version;
  if(readyAttempt.current===key)return;
  readyAttempt.current=key;
  const timer=setTimeout(()=>{if(!document.hidden)send('table',{seatId,action:'ready',version:t.version})},250);
  return()=>{clearTimeout(timer);};
 },[seatId,t.version,idle,me?.ready,!!me,!!t.ready,busy]);
 React.useEffect(()=>{choose(null);setPlaces({})},[seatId,t.version]);
 const rows=[['top','TOP',3],['mid','MIDDLE',5],['bot','BOTTOM',5]];
 const rank=c=>c?.val&&String(c.val)!==String(c.v)?String(c.val):String(({0:'🃏',11:'J',12:'Q',13:'K',14:'A'})[c?.v]||c?.val||c?.v||'');
 const suit=c=>({S:'♠',H:'♥',D:'♦',C:'♣',s:'♠',h:'♥',d:'♦',c:'♣'})[c?.suit]||c?.suit||'';
 const card=(c,fn,active=false,key)=>h('button',{type:'button',className:'w491-card'+(active?' selected':''),key:key||c?.id,disabled:!fn||busy,onClick:fn,'aria-pressed':active,'aria-label':c?.hidden||!c?'Hidden card':rank(c)+' '+suit(c)},
  h(PCard,{size:'lg',hidden:!c||!!c.hidden,card:c&&!c.hidden?{suit:suit(c),val:rank(c)}:null}));
 const button=(label,fn,disabled=false,primary=false)=>h('button',{className:'w491-action'+(primary?' primary':''),type:'button',onClick:fn,disabled:busy||disabled},label);
 const status=p=>p.out?'Finished':p.waiting?'Waiting':idle?(p.ready?'Ready':'Joining'):t.turnId===p.id?(durak&&p.id===t.defenderId?'Defending':'Playing'):durak?String(p.cardCount??0)+' cards':'Thinking';
 function profile(p,own=false){
  const active=!idle&&p.id===t.turnId;
  return h('div',{className:'w491-player'+(own?' w491-hero-player':'')+(active?' active':''),'data-turn':active,key:p.id},
   h('div',{className:'w491-portrait',style:{backgroundImage:'url("'+avatarUrl({avatarSeed:'world-seat-'+p.id})+'")','--turn-arc':Math.min(360,remaining*(durak?12:8))+'deg'}},active&&h('span',{className:'w491-timer'},remaining)),
   h('div',{className:'w491-nameplate'},h('strong',null,own?'You':p.name||'Player'),h('span',null,'◈ ',fmt(p.stack))),
   h('small',{className:'w491-role'},status(p)));
 }
 function put(key,cap){
  if(!selected||!turn||!me)return;
  if((me[key]||[]).length+Object.entries(placements).filter(([id,r])=>r===key&&id!==selected).length>=cap)return;
  setPlaces(old=>({...old,[selected]:key}));choose(null);
 }
 const pending=t.pending||[],count=Object.keys(placements).length;
 const board=(p,own)=>h('section',{className:'w491-board'+(own?' own-board':''),key:p.id,'aria-label':own?'Your board':p.name+' board'},
  profile(p,own),
  h('div',{className:'w491-board-rows'},...rows.map(([key,title,cap])=>{
   const staged=own?Object.entries(placements).filter(([id,r])=>r===key).map(([id])=>pending.find(c=>c.id===id)).filter(Boolean):[];
   const filled=[...(p[key]||[]),...staged];
   const canPlace=own&&turn&&!!selected&&filled.length<cap;
   return h('div',{className:'w491-line'+(canPlace?' target':''),key},
    h('div',{className:'w491-rowlabel'},h('small',null,title),h('span',null,filled.length+'/'+cap)),
    h('div',{className:'w491-slots'},...filled.map((c,i)=>card(c,own&&staged.includes(c)?()=>setPlaces(old=>Object.fromEntries(Object.entries(old).filter(([id])=>id!==c.id))):null,false,c.id||key+i)),...Array.from({length:Math.max(0,cap-filled.length)},(_,i)=>own?h('button',{type:'button',key:'slot'+i,className:'w491-slot',disabled:!canPlace||busy,onClick:()=>put(key,cap),'aria-label':'Place in '+title.toLowerCase()},canPlace?'+':''):h('i',{key:'slot'+i,className:'w491-slot','aria-hidden':true}))),
    own&&canPlace&&h('button',{type:'button',className:'w491-place-label',onClick:()=>put(key,cap)},'PLACE'));
  })));
 const result=t.results&&(durak?h('div',{className:'w491-result'},t.results.loser?'Round complete · Durak: '+t.results.loser:'Round complete'):h('div',{className:'w491-result'},...(t.results.rows||[]).map(r=>h('span',{key:r.id},(players.find(p=>p.id===r.id)?.name||'Player')+' · '+(r.foul?'Foul':r.pts+' pts')+' · '+fmt(r.stack)))));
 const header=h('header',{className:'w491-header'},
  button('‹ Lobby',()=>send('lobby')),
  h('div',{className:'w491-title'},h('strong',null,durak?'DURAK':'CHINESE POKER'),h('small',null,durak?(t.variant==='perevodnoy'?'Transfer':'Classic')+' · '+t.deckSize+' cards':'Open Face · '+fmt(t.point)+' / point')),
  button('Leave',()=>send('leave',{seatId,requestId:crypto.randomUUID()}),!me||!idle&&!me.waiting));
 if(!me)return h('div',{className:'w491-game'},header,h('p',{role:'status'},'Connecting to table…'));
 const opponents=players.filter(p=>!p.me);
 const ownCards=t.cards||[],pairs=t.pairs||[];
 const statusText=notice||(idle?(me.ready?'Waiting for another ready player…':'Preparing your seat…'):turn?durak?(t.defenderId===mine?'Defend or take the cards':'Choose a card to attack'):'Place '+t.need+' cards and confirm':'Waiting for '+(players.find(p=>p.id===t.turnId)?.name||'player'));
 const idleView=h('div',{className:'w491-waiting'},
  h('div',{className:'w491-idle-opponents'},...opponents.map(p=>profile(p)),opponents.length===0&&h('div',{className:'w491-open-seat'},h('span',null,'♧'),'Open seat')),
  h('div',{className:'w491-welcome'},h(WBrand),h('span',{className:'w491-waiting-progress','aria-hidden':true}),h('strong',null,result?'Hand complete':'Waiting for players'),result),
  profile(me,true));
 const activeDurak=h('div',{className:'w491-durak-layout'},
  h('div',{className:'w491-durak-opponents'},...opponents.map(p=>h('div',{key:p.id,className:'w491-durak-seat'},profile(p),!p.out&&p.cardCount>0&&h('div',{className:'w491-opponent-fan','aria-label':p.cardCount+' cards'},...Array.from({length:Math.min(4,p.cardCount)},(_,i)=>card(null,null,false,'back'+i)))))),
  h('div',{className:'w491-battle'},h('div',{className:'w491-stock'},h('div',{className:'w491-deck'},t.stock>0&&card(null,null,false,'deck'),h('b',null,t.stock??0)),h('div',{className:'w491-trump'},t.trump?card(t.trump,null,false,'trump'):t.trumpSuit?h('b',{className:'w491-trump-suit'},t.trumpSuit):null,h('small',null,'TRUMP'))),
   h('div',{className:'w491-battle-center'},h('div',{className:'w491-table-mark'},h(WBrand)),h('div',{className:'w491-pairs','aria-label':'Attack and defence cards'},...pairs.map((p,i)=>h('div',{className:'w491-pair',key:i},card(p.a,null,false,'attack'),p.d&&card(p.d,null,false,'defence')))),pairs.length===0&&!turn&&h('span',{className:'w491-empty-battle'},'Waiting for attack'))),
  h('div',{className:'w491-hero-area'},profile(me,true),h('div',{className:'w491-own','data-long':ownCards.length>7,'aria-label':'Your cards'},...ownCards.map(c=>card(c,turn?()=>choose(c.id===selected?null:c.id):null,selected===c.id)))));
 const activeOfc=h('div',{className:'w491-ofc-layout'},
  h('div',{className:'w491-opponents','data-count':opponents.length},...opponents.map(p=>board(p,false))),
  h('div',{className:'w491-own-section'},board(me,true),h('div',{className:'w491-own w491-pending','aria-label':'Cards to place'},...pending.filter(c=>!placements[c.id]).map(c=>card(c,turn?()=>choose(c.id===selected?null:c.id):null,selected===c.id)))));
 return h('div',{className:'ww-game w491-game '+(durak?'w494-durak':'w494-ofc'),'data-idle':idle,dir:'ltr'},header,
  h('main',{className:'w491-felt'},idle?idleView:durak?activeDurak:activeOfc),
  h('footer',{className:'w491-dock'},
   h('div',{className:'w491-status',role:'status'},h('span',null,statusText),turn&&h('b',null,remaining+'s')),
   idle?(!me.ready&&button('READY',()=>action('ready'),!t.ready,true)):turn&&(durak?h('div',{className:'w491-controls'},button('PLAY',()=>action('play',{cardId:selected}),!selected,true),t.defenderId===mine?button('TAKE',()=>action('take'),!pairs.length):button('PASS',()=>action('pass'),!pairs.length||pairs.some(p=>!p.d))):h('div',{className:'w491-controls'},button('RESET',()=>{setPlaces({});choose(null)},!count&&!selected),button('CONFIRM '+count+'/'+t.need,()=>action('place',{placements}),count!==t.need,true)))));
}
