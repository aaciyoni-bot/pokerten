function WorldCardRoom491({t,send,seatId,now,busy,notice}){
 const h=React.createElement,[selected,choose]=React.useState(null),[placements,setPlaces]=React.useState({});
 React.useEffect(()=>{choose(null);setPlaces({})},[t.version]);
 const me=t.players.find(p=>p.me),durak=t.game==='DURAK',idle=t.phase==='idle';
 const fmt=n=>Number(n||0).toLocaleString('en-US');
 const action=(a,extra={})=>send('table',{seatId,action:a,version:t.version,...extra});
 const label=durak?'Durak · '+(t.variant==='perevodnoy'?'Transfer':'Classic')+' · '+t.deckSize+' cards':'Open Face Chinese · '+fmt(t.point)+' / point';
 const card=(c,fn,active=false)=>h('button',{className:'w491-card'+(active?' selected':''),key:c?.id||undefined,disabled:!fn||busy,onClick:fn,'aria-pressed':active, 'aria-label':c?.hidden?'Hidden card':(c?.val||c?.v||'')+(c?.suit||'')},
  h(PCard,{size:'sm',hidden:!c||!!c.hidden,card:c&&!c.hidden?{suit:c.suit,val:c.val||String(({0:'🃏',11:'J',12:'Q',13:'K',14:'A'})[c.v]||c.v)}:null}));
 const button=(text,fn,disabled=false)=>h('button',{className:'w491-action',type:'button',onClick:fn,disabled:busy||disabled},text);
 const rows=[['top','TOP',3],['mid','MIDDLE',5],['bot','BOTTOM',5]];
 function put(key,cap){
  if(!selected||!t.turn)return;
  if(me[key].length+Object.entries(placements).filter(([id,r])=>r===key&&id!==selected).length>=cap)return;
  setPlaces(old=>({...old,[selected]:key}));choose(null);
 }
 const board=(p,own)=>h('div',{className:'w491-board',key:p.id},h('b',null,p.me?'You':p.name),...rows.map(([key,title,cap])=>{
  const staged=own?Object.entries(placements).filter(([id,r])=>r===key).map(([id])=>t.pending.find(c=>c.id===id)).filter(Boolean):[];
  const filled=[...p[key],...staged];return h('div',{className:'w491-line',key},h('small',null,title),h('div',{className:'w491-slots'},...filled.map(c=>card(c,own&&staged.includes(c)?()=>setPlaces(old=>Object.fromEntries(Object.entries(old).filter(([k])=>k!==c.id))):null)),...Array.from({length:Math.max(0,cap-filled.length)},(_,i)=>h('i',{key:i,className:'w491-slot'}))),
   own&&!idle&&button('PLACE',()=>put(key,cap),!t.turn||!selected||filled.length>=cap))
 }));
 const result=t.results&&(durak?h('p',null,t.results.loser?'Round complete · Durak: '+t.results.loser:'Round complete'):h('div',{className:'w491-results'},...(t.results.rows||[]).map(r=>h('span',{key:r.id},(t.players.find(p=>p.id===r.id)?.name||'Seat')+' · '+(r.foul?'Foul':r.pts+' pts')+' · '+fmt(r.stack)))));
 return h('div',{className:'ww-game w491-game',dir:'ltr'},
  h('header',{className:'w491-header'},button('Lobby',()=>send('lobby')),h('b',null,label),h(WBrand),button('Leave',()=>send('leave',{seatId,requestId:crypto.randomUUID()}),!idle&&!me.waiting)),
  h('div',{className:'w491-seats'},...t.players.map(p=>h('div',{key:p.id,className:'w491-player'+(t.turnId===p.id?' active':'')},h('span',null,p.me?'You':p.name),h('b',null,fmt(p.stack)),h('small',null,p.waiting?'Waiting':p.out?'Finished':durak?p.cardCount+' cards':t.turnId===p.id?'Playing':'Ready')))),
  h('main',{className:'w491-felt'},
   idle?h('div',{className:'w491-idle'},h('h2',null,'WORLD '+(durak?'DURAK':'CHINESE POKER')),result||h('p',null,'Waiting for players'),button(me.ready?'Waiting…':'READY',()=>action('ready'),me.ready||!t.ready)):
   durak?h(React.Fragment,null,h('div',{className:'w491-stock'},h('b',null,'Stock · '+t.stock),t.trump&&h('span',null,'Trump ',card(t.trump))),h('div',{className:'w491-pairs'},...t.pairs.map((p,i)=>h('div',{className:'w491-pair',key:i},card(p.a),p.d&&card(p.d)))),h('div',{className:'w491-own'},...t.cards.map(c=>card(c,()=>choose(c.id),selected===c.id)))):
   h(React.Fragment,null,h('div',{className:'w491-opponents'},...t.players.filter(p=>!p.me).map(p=>board(p,false))),board(me,true),h('div',{className:'w491-own'},...t.pending.filter(c=>!placements[c.id]).map(c=>card(c,()=>choose(c.id),selected===c.id)))),
   h('div',{className:'w491-dock'},!idle&&t.turn&&(durak?h(React.Fragment,null,button('PLAY',()=>action('play',{cardId:selected}),!selected),t.defenderId===me.id?button('TAKE',()=>action('take'),!t.pairs.length):button('PASS',()=>action('pass'),!t.pairs.length||t.pairs.some(p=>!p.d))):h(React.Fragment,null,button('CONFIRM '+Object.keys(placements).length+'/'+t.need,()=>action('place',{placements}),Object.keys(placements).length!==t.need),button('RESET',()=>{setPlaces({});choose(null)}))),
   h('p',{role:'status'},notice||(idle?'Waiting for next hand':t.turn?'Your turn · '+Math.max(0,Math.ceil((t.deadline-now)/1000))+'s':'Waiting for '+(t.players.find(p=>p.id===t.turnId)?.name||'player'))))))
}
