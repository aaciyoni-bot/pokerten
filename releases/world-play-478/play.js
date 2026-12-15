function WorldPlay({uid,initial,onBalance}){
 const h=React.createElement,[mode,select]=React.useState(initial.seat?'table':initial.registered?'mtt':'lobby'),[state,set]=React.useState(initial),[notice,report]=React.useState(''),[game,pick]=React.useState('NLH'),[amount,bet]=React.useState(''),[indices,choose]=React.useState([]),[busy,lock]=React.useState(false);
 const gate=React.useRef(false),[time,tick]=React.useState(Date.now),offset=React.useRef(0);
 const now=time+offset.current;
 async function send(op,extra={},quiet=false){
  if(gate.current)return;
  gate.current=true;if(!quiet){lock(true);report('')}
  try{
   if(window.fb.auth.currentUser?.uid!==uid)throw Error();
   const r=await window.fb.fx('pkWorld',{op,...extra});
   if(window.fb.auth.currentUser?.uid!==uid||r.playVersion!==1)throw Error();
   offset.current=r.serverNow-Date.now();tick(Date.now());set(r);onBalance(w=>({...w,balance:r.balance,claims:r.claims,registered:r.registered,seat:r.seat}));
   if(!quiet){choose([]);bet('')}
   select(op==='join'?'table':op==='leave'||op==='table'&&!r.seat||op==='mtt'&&extra.action==='exit'?'lobby':op);
  }catch(e){report(e.code==='functions/failed-precondition'?e.message:'Connection lost. Refresh before retrying.')}
  finally{gate.current=false;lock(false)}
 }
 const refresh=(silent=false)=>send(mode,mode==='table'?{seatId:state.seat?.id}:{},silent);
 React.useEffect(()=>{const t=setInterval(()=>tick(Date.now()),1000);return()=>clearInterval(t)},[]);
 React.useEffect(()=>{
  refresh(true);
  const t=setInterval(()=>{if(!document.hidden)refresh(true)},mode==='lobby'?20000:mode==='mtt'?3000:2000);
  return()=>clearInterval(t)
 },[mode]);
 const button=(label,fn,main=false,disabled=false)=>h('button',{type:'button',disabled:busy||disabled,onClick:fn,style:{padding:'9px 12px',borderRadius:10,fontSize:13,fontWeight:800,color:main?'#201805':'white',background:main?'linear-gradient(#ffe99c,#efb745)':'#224968',border:'1px solid '+(main?'#ffdb80':'#4e7898'),opacity:disabled?.5:1}},label);
 const row=(...children)=>h('div',{style:{display:'flex',flexWrap:'wrap',gap:6,alignItems:'center',justifyContent:'center',margin:'9px 0'}},...children);
 const label=s=>h('p',{style:{color:'#cae4f7',fontSize:13,textAlign:'center',margin:'6px 0'}},s);
 const panel=(...children)=>h('div',{style:{padding:12,background:'#0c2948',borderRadius:16,border:'1px solid #477499',margin:'10px 0'}},...children);
 const cards=(cs,click=false)=>row(...(cs||[]).map((c,i)=>h('span',{key:i,style:{display:'inline-block',cursor:click?'pointer':'default',transform:click&&indices.includes(i)?'translateY(-7px)':'none'},onClick:()=>click&&choose(v=>v.includes(i)?v.filter(x=>x!==i):v.concat(i))},h(PCard,{size:'sm',hidden:!c,card:c?{suit:c.s,val:String(({11:'J',12:'Q',13:'K',14:'A'})[c.r]||c.r)}:null}))));
 const fmt=n=>n.toLocaleString('en-US');
 const timeLeft=n=>Math.max(0,Math.ceil((n-now)/1000))+'s';
 function room(t){
  const me=t.seats.find(p=>p.me),o=t.options;
  const move=(action,value)=>send(mode,{action,version:t.version,...(mode==='table'?{seatId:state.seat.id}:{}),...(value?{amount:value}:{})});
  return panel(row(h('b',null,mode==='mtt'?'WORLD · NLH '+t.bb/2+' / '+t.bb:state.seat.table),t.phase==='idle'?'Between hands':t.phase),
   h('div',{style:{background:'radial-gradient(ellipse,#1c697dcb,#08283ce6),url(assets/design/table-blue-v333.webp) center/cover',border:'3px solid #62899a',borderRadius:36,padding:10,textAlign:'center'}},
    h('strong',{style:{color:'#ffdc81',letterSpacing:2}},'POKERTEN WORLD'),
    row(...t.seats.filter(s=>!s.me).map(s=>h('div',{key:s.index,style:{padding:7,borderRadius:10,border:'2px solid '+(s.index===t.turn?'#ffda64':'#466986'),background:'#0c2538',fontSize:12}},'Seat '+(s.index+1)+(s.index===t.button?' Ⓓ':''),h('div',null,fmt(s.stack)),s.ready?'Ready':s.fold?'Fold':s.won?'+'+s.won:s.label+' '+(s.bet||''),s.cards.length?cards(s.cards):null))),
    label('Pot '+fmt(t.pot)),cards(t.board),cards(me.cards),h('b',null,'You '+(t.button===me.index?'Ⓓ ':'')+'· '+fmt(me.stack)+(me.won?' · Won '+me.won:me.bet?' · Bet '+me.bet:''))),
   t.deadline?label((o?'Your turn':'Seat '+(t.turn+1))+' · '+timeLeft(t.deadline)):null,
   o&&row(button('Fold',()=>move('fold')),button(o.call?'Call '+o.call:'Check',()=>move('call'),true),o.canRaise&&h('input',{type:'number',min:o.min,max:o.max,placeholder:String(o.min),value:amount,onChange:e=>bet(e.target.value),style:{color:'#14324a',background:'white',width:76,padding:8,borderRadius:8}}),o.canRaise&&button('Raise to '+(amount||o.min),()=>move('raise',Number(amount||o.min)),false,!!amount&&(+amount<o.min||+amount>o.max)),o.canRaise&&button('Max '+o.max,()=>move('raise',o.max))),
   mode==='table'&&row(t.phase==='idle'&&button(me.ready?'Waiting…':'Ready',()=>move('ready'),true,me.ready||!me.stack),button('Leave table',()=>send('leave',{seatId:state.seat.id,requestId:crypto.randomUUID()}),false,t.phase!=='idle'&&!me.waiting)),
   mode==='table'&&t.phase==='idle'&&label('Two ready players start a hand. Ready expires after 60 seconds.'))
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
 return h('div',{dir:'ltr',style:{marginBottom:16}},
 row(...[['lobby','Poker'],['mtt','Tournaments'],['casino','Casino']].map(([key,name])=>button(name,()=>send(key),mode===key)),button('↻',()=>refresh())),
 notice&&label(notice),
 state.seat&&mode!=='table'&&row(button('Return to '+state.seat.table,()=>send('table',{seatId:state.seat.id}),true)),
 mode==='lobby'&&panel(row(...['NLH','PLO4','PLO5','PLO6'].map(g=>button(g,()=>pick(g),game===g))),
 ...(state.tables||[]).filter(t=>t.game===game).map(t=>row(h('b',null,t.game+' '+t.sb+' / '+t.bb),label(t.count+' / '+t.capacity),button('Sit · '+fmt(t.min),()=>send('join',{pool:t.pool,amount:t.min,requestId:crypto.randomUUID()}),true,!!state.seat||state.registered||state.balance<t.min||t.count>=t.capacity||t.id!==state.tables.filter(x=>x.pool===t.pool&&x.count<x.capacity).sort((a,b)=>b.count-a.count)[0]?.id))),label('Free WORLD chips · No rake')),
 mode==='table'&&state.table&&room(state.table),
 mode==='mtt'&&e&&panel(row(h('strong',null,'WORLD Freeroll · NLH')),label('30,000 starting chips · 8 per table · No prizes'),label(e.count+' / 180 · '+e.left+' remaining · '+(e.phase==='registering'?(e.start?'Starts in '+timeLeft(e.start):'Minimum 5 players'):'Hand '+e.round)),e.won?label('Tournament winner'):e.out?label('Eliminated'):e.table&&room(e.table),row(e.registered?button(e.phase==='registering'?'Unregister':'Exit',()=>send('mtt',{action:'exit'}),false,e.phase==='playing'&&!e.out):button('Register free',()=>send('mtt',{action:'register'}),true,!!state.seat||e.phase!=='registering'))),
 mode==='casino'&&dealer())
}
