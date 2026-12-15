function WorldPlay({uid,initial,onBalance,profile,wallet,header,onClubs,paused}){
 const h=React.createElement,[mode,select]=React.useState(initial.seat?'table':initial.registered?'mtt':'lobby'),[state,set]=React.useState(initial),[notice,report]=React.useState(''),[game,pick]=React.useState('NLH'),[amount,bet]=React.useState(''),[indices,choose]=React.useState([]),[busy,lock]=React.useState(false);
 const sequence=React.useRef(0),gate=React.useRef(false),[time,tick]=React.useState(Date.now),offset=React.useRef(0);
 const now=time+offset.current;
 async function send(op,extra={},quiet=false){
  if(gate.current&&(quiet||gate.current!=='quiet'))return;
  const seq=++sequence.current;
  gate.current=quiet?'quiet':'user';if(!quiet){lock(true);report('')}
  try{
   if(window.fb.auth.currentUser?.uid!==uid)throw Error();
   const r=await window.fb.fx('pkWorld',{op,...extra});
   if(seq!==sequence.current)return;
   if(window.fb.auth.currentUser?.uid!==uid||r.playVersion!==1)throw Error();
   offset.current=r.serverNow-Date.now();tick(Date.now());set(r);onBalance(w=>({...w,balance:r.balance,claims:r.claims,registered:r.registered,seat:r.seat}));
   if(!quiet){choose([]);bet('')}
   select(op==='join'?'table':op==='leave'||op==='table'&&!r.seat||op==='mtt'&&extra.action==='exit'?'lobby':op);
  }catch(e){if(seq===sequence.current)report(e.code==='functions/failed-precondition'?e.message:'Connection lost. Refresh before retrying.')}
  finally{if(seq===sequence.current){gate.current=false;lock(false)}}
 }
 const refresh=(silent=false)=>send(mode,mode==='table'?{seatId:state.seat?.id}:{},silent);
 React.useEffect(()=>{const t=setInterval(()=>tick(Date.now()),1000);return()=>clearInterval(t)},[]);
 React.useEffect(()=>{
  if(paused){if(gate.current==='quiet'){sequence.current++;gate.current=false}return}refresh(true);
  const t=setInterval(()=>{if(!document.hidden&&!paused)refresh(true)},mode==='lobby'?20000:mode==='mtt'?3000:2000);
  return()=>clearInterval(t)
 },[mode,paused]);
 const button=(label,fn,main=false,disabled=false)=>h('button',{type:'button',disabled:busy||disabled,onClick:fn,style:{padding:'9px 12px',borderRadius:10,fontSize:13,fontWeight:800,color:main?'#201805':'white',background:main?'linear-gradient(#ffe99c,#efb745)':'#224968',border:'1px solid '+(main?'#ffdb80':'#4e7898'),opacity:disabled?.5:1}},label);
 const row=(...children)=>h('div',{style:{display:'flex',flexWrap:'wrap',gap:6,alignItems:'center',justifyContent:'center',margin:'9px 0'}},...children);
 const label=s=>h('p',{style:{color:'#cae4f7',fontSize:13,textAlign:'center',margin:'6px 0'}},s);
 const panel=(...children)=>h('div',{style:{padding:12,background:'#0c2948',borderRadius:16,border:'1px solid #477499',margin:'10px 0'}},...children);
 const cards=(cs,click=false)=>row(...(cs||[]).map((c,i)=>h('span',{key:i,style:{display:'inline-block',cursor:click?'pointer':'default',transform:click&&indices.includes(i)?'translateY(-7px)':'none'},onClick:()=>click&&choose(v=>v.includes(i)?v.filter(x=>x!==i):v.concat(i))},h(PCard,{size:'sm',hidden:!c,card:c?{suit:c.s,val:String(({11:'J',12:'Q',13:'K',14:'A'})[c.r]||c.r)}:null}))));
 const fmt=n=>n.toLocaleString('en-US');
 const timeLeft=n=>Math.max(0,Math.ceil((n-now)/1000))+'s';
 const [raising,raise]=React.useState(false),[menu,more]=React.useState(false);
 const desktop=useDesktopPokerTable();
 React.useEffect(()=>{raise(false);more(false);bet('')},[mode,state.table?.version,state.eventInfo?.table?.version]);
 function room(t){
  const me=t.seats.find(p=>p.me),o=t.options,tour=mode==='mtt',idle=t.phase==='idle',id=tour?'WORLD MTT':state.seat.table;
  const move=(action,value)=>send(mode,{action,version:t.version,...(!tour?{seatId:state.seat.id}:{}),...(value?{amount:value}:{})});
  const cap=tour?8:6,addr=desktop?(tour?[[50,85],[23,80],[8,46],[24,16],[50,12],[76,16],[92,46],[77,80]]:[[50,85],[13,66],[14,25],[50,13],[86,25],[87,66]]):tour?[[50,85],[15,69],[15,53],[15,31],[50,16],[85,31],[85,53],[85,69]]:[[50,85],[15,62],[15,31],[50,16],[85,31],[85,62]];
  const [variant,sb]=tour?['NLH',t.bb/2]:state.seat.pool.split('-');
  const pos=t.seats.length===2;
  const seats=addr.map(([x,y],n)=>{
   const p=pos?(n===0?me:n===cap/2?t.seats.find(s=>!s.me):null):t.seats.find(s=>(s.index-me.index+cap)%cap===n);
   const style={left:x+'%',top:y+'%'};
   if(!p)return !tour&&h('div',{className:'ww-open',key:n,style},'OPEN');
   const hero=p.me,active=t.turn===p.index&&!idle,count=variant==='NLH'?2:Number(variant.at(-1));
   const seconds=Math.max(0,Math.ceil((t.deadline-now)/1000));
   const face=p.cards?.length?p.cards:!idle&&!p.waiting&&!p.fold?Array(count).fill(null):[];
   const title=hero?'You':'Seat '+(p.index+1);
   return h('div',{className:'ww-seat'+(hero?' ww-hero':'')+(active?' ww-turn':'')+(p.fold?' ww-folded':''),key:n,style},
    face.length>0&&h('div',{className:'ww-cards'+(hero?' ww-own':''),style:{'--n':face.length}},face.map((c,i)=>h('span',{key:i,style:{transform:pokerFanTransform(i,face.length,!c)}},h(PCard,{size:hero?'lg':'sm',hidden:!c,card:c?{suit:c.s,val:CARD_VALUES[c.r-2]}:null})))),
    h('div',{className:'ww-plaque'},h('div',{className:'player-pod'+(active?' active-glow':''),style:{backgroundImage:'url("'+avatarUrl(hero?profile||{uid}:{avatarSeed:'world-seat-'+p.index})+'")','--turn-arc':Math.min(360,seconds*14.4)+'deg'}}),
    h('div',null,h('strong',null,title),h('b',null,fmt(p.stack))),p.index===t.button&&h('i',null,'D')),
    h('div',{className:'ww-action'},active?timeLeft(t.deadline):p.ready?'READY':p.waiting?'Waiting':p.won?'Won '+fmt(p.won):p.label),
    !idle&&p.bet>0&&h('div',{className:'ww-potbet',style:{top:y<20?'135%':y>77?'-178%':'108%'}},h(CasinoChipStack,{amount:p.bet,scale:.32,unit:Number(sb)})))
  });
  const action=(cl,text,fn,disabled=false)=>h('button',{className:'btn-'+cl,disabled:busy||disabled,onClick:fn},text);
  const exit=()=>send('leave',{seatId:state.seat.id,requestId:crypto.randomUUID()});
  return h('div',{className:'ww-game poker-room h-full w-full flex flex-col is-seated relative overflow-hidden','data-table-finish':'true',dir:'ltr'},
   h('div',{className:'ww-top'},h('button',{'aria-label':'Table menu',onClick:()=>more(!menu)},null),h('b',null,variant+'  '+sb+' / '+sb*2),h('span',null,id)),
   menu&&h('div',{className:'ww-menu'},button('Back to lobby',()=>send('lobby')),button('My Clubs',onClubs),!tour&&button('Leave table',exit,false,!idle&&!me.waiting)),
   h('div',{className:'pt-stage flex-1 relative flex items-center justify-center min-h-0'},
    h('div',{className:'poker-table w-full h-full relative','data-seat-count':cap,'data-seat-capacity':cap,'data-felt':'auto'},
     h('div',{className:'pt-wrap approved-poker-table'},h('img',{className:'approved-poker-material',alt:'',src:'assets/design/table-blue-v333.webp'}),h('img',{className:'approved-poker-material poker-rail-light',alt:'',src:'assets/design/rail-led-'+(desktop?'landscape':'portrait')+'.svg'})),
     h('div',{className:'ww-center'},h('div',{className:'ww-pot'},t.pot>0?h(React.Fragment,null,h('b',null,(idle?'Pot ':'Total pot ')+fmt(t.pot)),h(CasinoChipStack,{amount:t.pot,scale:.52,showLabel:false,unit:Number(sb)})):idle?'Waiting for players':''),
      cards(t.board),h(WBrand),h('small',null,variant+' · '+sb+' / '+sb*2)),seats)),
   h('div',{className:'poker-action-dock'},
    raising&&o?.canRaise&&h('div',{className:'ww-raise'},h('input',{type:'range',min:o.min,max:o.max,value:amount||o.min,onChange:e=>bet(e.target.value)}),button('Max '+fmt(o.max),()=>bet(o.max)),button('×',()=>raise(false))),
    h('div',{className:'poker-action-buttons'},h('div',{className:'ww-controls'},
     o?h(React.Fragment,null,action('fold','FOLD',()=>move('fold')),action('call',o.call?'CALL '+fmt(o.call):'CHECK',()=>move('call')),action('raise',raising?'RAISE '+fmt(Number(amount||o.min)):'RAISE ▲',()=>raising?move('raise',Number(amount||o.min)):raise(true),!o.canRaise)):
     h(React.Fragment,null,action('call','Lobby',()=>send('lobby')),!tour&&action('call','Leave table',exit,!idle&&!me.waiting),!tour&&idle&&action('raise',me.ready?'Waiting…':'Ready',()=>move('ready'),me.ready||!me.stack)))),
    h('div',{className:'poker-action-meta ww-hint'},notice||(o?'Your turn · '+timeLeft(t.deadline):idle?(tour?'Waiting for the next hand':!me.stack?'Leave and buy in again':me.ready?'Waiting for another ready player':'Two ready players start a hand'):t.phase+' · '+timeLeft(t.deadline)))))
 }
 function dealer(){
  const c=state.casino,p=c?.players[0],five=['novo','russian'].includes(c?.game);
  const sendAction=(action,extra={})=>send('casino',{action,version:state.token||'',...extra});
  const act=(text,action,extra)=>button(text,()=>sendAction(action,extra));
  return panel(label('Single player · 10 per bet · 100 WORLD chips reserved until settlement'),
   c&&h('div',{style:{background:'#104e5a',padding:12,borderRadius:20,textAlign:'center'}},h('b',null,c.game.toUpperCase()+' · '+c.phase),label('Dealer'),cards(c.dealer),cards(c.board),label('You · '+p.stack),cards(p.hand?.player,five&&!p.hand?.modified&&c.phase==='decision'),
   p.hand?.hands?.length>1&&label('Active hand '+(p.hand.handIndex+1)),
   c.phase==='settled'&&label('Net '+(p.stack-100)+' WORLD chips'),
   c.turn&&!c.readyAt&&row(...(c.phase==='dealer-choice'?[act('Accept','accept'),act('Buy dealer','buy-dealer')]:c.game==='blackjack'?[act('Hit','hit'),act('Stand','stand'),act('Double','double'),act('Split','split')]:five?[act('Play','play'),act('Fold','fold'),!p.hand.modified&&act('Buy sixth','buy-sixth'),!p.hand.modified&&act('Exchange '+indices.length,'exchange',{indices})]:[c.phase==='river'?act('Fold','fold'):act('Check','check'),...(c.phase==='pre'?[3,4]:[c.phase==='flop'?2:1]).map(amount=>act('Play ×'+amount,'play',{amount}))]))),
   (!c||c.phase==='settled')&&row(...['blackjack','ultimate','novo','russian'].map(g=>act('Deal '+g,'deal',{game:g}))))
 }
 const e=state.eventInfo;
 if(mode==='table'&&state.table)return room(state.table);
 if(mode==='mtt'&&e?.table&&!e.out&&!e.won)return room(e.table);
 const entries=(state.tables||[]).filter(t=>t.game===game);
 const color={NLH:'#45e5a4',PLO4:'#48a9ff',PLO5:'#c4a0ff',PLO6:'#f5b15f'}[game];
 return h('div',{className:'club-lobby scrollable-content aurora-bg ww-home'},h('div',{className:'max-w-6xl mx-auto relative z-10'},header,
  h('div',{className:'blue-game-picker ww-tabs'},...[['lobby','Poker','♠'],['mtt','Tournaments','♛'],['casino','Casino','♦']].map(([k,n,icon])=>h('button',{key:k,className:'game-seg'+(mode===k?' active':''),'aria-pressed':mode===k,onClick:()=>send(k)},h('span',{className:'gs-ico'},icon),n))),
  notice&&label(notice),
  state.seat&&row(button('Return to '+state.seat.table,()=>send('table',{seatId:state.seat.id}),true)),
  mode==='lobby'&&h(React.Fragment,null,
   h('div',{className:'ww-filters'},...['NLH','PLO4','PLO5','PLO6'].map(g=>h('button',{key:g,'aria-pressed':game===g,onClick:()=>pick(g)},g))),
   !entries.length&&label('Loading tables…'),entries.map(t=>{
    const active=!busy&&!state.seat&&!state.registered&&wallet.balance>=t.min&&t.count<t.capacity&&t.id===entries.filter(x=>x.pool===t.pool&&x.count<x.capacity).sort((a,b)=>b.count-a.count)[0]?.id;
    const name=game==='NLH'?game:'Omaha '+game.at(-1);
    return h('div',{key:t.id,className:'tbl-row reference-table-row ww-line','data-lobby-game':name,style:{'--reference-game-color':color},onClick:()=>active&&send('join',{pool:t.pool,amount:t.min,requestId:crypto.randomUUID()})},
     h('div',{className:'tbl-spine',style:{'--spineC':color}},game),
     h('div',{className:'tbl-seats'},h('small',null,'Players'),h('span',null,t.count,h('span',{className:'seat-cap'},'/'+t.capacity))),
     h('div',{className:'tbl-main'},h('span',{className:'lobby-game-badge','data-lobby-game':name},game),h('div',{className:'tbl-name'},game),h('div',{className:'tbl-stakes'},game+' '+t.sb+'/'+t.bb),h('div',{className:'tbl-sub'},h('span',{className:'tbl-live'},h('span',{className:'tbl-live-dot'}),t.count+' / '+t.capacity))),
     h('div',{className:'tbl-buyin'},h('span',{className:'tbl-buyin-label'},'Buy-in'),h('span',{className:'tbl-buyin-val'},fmt(t.min))),
     h('button',{className:'blue-table-enter',disabled:!active,'aria-label':'Sit · '+fmt(t.min)},'›'))
   })),
 mode==='mtt'&&e&&panel(row(h('strong',null,'WORLD Freeroll · NLH')),label('30,000 starting chips · 8 per table · No prizes'),label(e.count+' / 180 · '+e.left+' remaining · '+(e.phase==='registering'?(e.start?'Starts in '+timeLeft(e.start):'Minimum 5 players'):'Hand '+e.round)),e.won?label('Tournament winner'):e.out?label('Eliminated'):e.table&&room(e.table),row(e.registered?button(e.phase==='registering'?'Unregister':'Exit',()=>send('mtt',{action:'exit'}),false,e.phase==='playing'&&!e.out):button('Register free',()=>send('mtt',{action:'register'}),true,!!state.seat||e.phase!=='registering'))),
 mode==='casino'&&dealer(),
 label('Free WORLD chips · Separate from clubs'),
 h('details',{className:'ww-odds'},h('summary',null,'Prize odds & reset times'),h('p',null,'Daily gift and scratch reset at 00:00 UTC. Spin every 24 hours.'),
 h('p',null,'Spin: 500 (40%), 1,000 (30%), 2,500 (19%), 5,000 (9%), 25,000 (1.9%), 100,000 (0.1%).'),h('p',null,'Scratch: 500 (50%), 1,500 (30%), 5,000 (15%), 10,000 (4.5%), 50,000 (0.49%), 250,000 (0.01%).')),
 row(button('Sign out',()=>{window.PokerAuthUI.pauseResume();window.fb.signOut(window.fb.auth)}))))
}
