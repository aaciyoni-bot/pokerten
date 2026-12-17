// Integrated into the same React tree and account session as WORLD and the club lobby.
// Only the authenticated callable returns seat projections. Never predict cards or payments.
function FiveLobby({scope,uid,blocked=false,paused=false,onWallet}){
 const h=React.createElement, world=scope==='world';
 const entries=world?[100,250,500,1000,2500,5000,10000]:[10,25,50,100,250,500,1000,2500,5000,10000];
 const fmt=n=>Number(n).toLocaleString('en-US');
 const [opts,setOpts]=React.useState({jokers:false,doubleHidden:false,bestOf:1});
 const [data,update]=React.useState(null), [busy,lock]=React.useState(false), [notice,report]=React.useState('');
 const [entered,show]=React.useState(false),[expanded,expand]=React.useState(null),[clock,tick]=React.useState(Date.now);
 const [starred,star]=React.useState(()=>{
  try{const a=JSON.parse(localStorage.getItem('pt-five-stars:'+uid+':'+scope));return Array.isArray(a)?a:[]}catch{return []}
 });
 const table=data?.table, now=clock+(data?.offset||0), visible=!!table&&entered;
 const live=React.useRef(false), op=React.useRef(null), latest=React.useRef(null), open=React.useRef(null);
 const menu=React.useRef(null), focus=React.useRef(null), showRef=React.useRef(false);
 const wallet=React.useRef(onWallet);wallet.current=onWallet;
 const stars=n=>{const a=starred.includes(n)?starred.filter(v=>v!==n):starred.concat(n);star(a);
  try{localStorage.setItem('pt-five-stars:'+uid+':'+scope,JSON.stringify(a))}catch{}};
 const reset=()=>{show(false);showRef.current=false;requestAnimationFrame(()=>focus.current?.isConnected&&focus.current.focus({preventScroll:true}))};
 function close(){
  if(history.state?.ptFive===scope)history.back();else reset();
 }
 function enter(){
  if(!showRef.current){
   focus.current=document.activeElement;
   try{history.pushState({...history.state,ptFive:scope},'')}catch{}
   showRef.current=true;
  }
  show(true);
 }
 React.useLayoutEffect(()=>{
  if(!visible)return;
  window.ptFiveBack=reset;
  const esc=e=>{if(e.key==='Escape'&&!document.querySelector('.ft-overlay [role=dialog]'))close()};
  document.addEventListener('keydown',esc);
  const shell=menu.current?.closest('.club-lobby'), was=shell?.inert;
  if(shell)shell.inert=true;
  return()=>{if(shell)shell.inert=!!was;delete window.ptFiveBack;document.removeEventListener('keydown',esc)}
 },[visible,scope]);
 async function send(action,extra={},quiet=false){
  if(!live.current||op.current?.write||(op.current&&quiet))return;
  if(action==='join'&&(!latest.current||blocked||latest.current.table||latest.current.balance<extra.stake))return;
  const token={write:!quiet};op.current=token;
  const t=latest.current?.table;
  const req={action,scope,...(t&&!['list','join'].includes(action)?{id:t.id,version:t.version}:{}),...extra};
  if(!quiet){lock(true);report('')}
  try{
   if(!uid||window.fb.auth.currentUser?.uid!==uid)throw Error('Session changed');
   if(action==='join'||action==='leave')req.requestId=crypto.randomUUID();
   const r=await window.fb.fx('fiveO',req);
   if(!live.current||op.current!==token||window.fb.auth.currentUser?.uid!==uid)return;
   if(!Number.isFinite(r?.serverNow)||!Number.isFinite(r.balance)||r.table&&r.table.scope!==scope)throw Error('Invalid FIVE-O data');
   if(action==='list'&&!Array.isArray(r.tables))throw Error('FIVE-O tables unavailable');
   const next={...r,tables:r.tables||latest.current?.tables||[],offset:r.serverNow-Date.now()};
   latest.current=next;update(next);tick(Date.now());
   if(!t||t.phase!==r.table?.phase||t.version!==r.table?.version||action==='list')wallet.current?.(r.balance);
   if(r.unavailable)report('That seat was taken. Choose another table.');
   else if(r.stale)report('Table updated. Check your turn.');
   else if(!r.table&&t&&action!=='leave')report('This table has closed.');
   else if(!quiet||t?.version!==r.table?.version)report('');
   else report(msg=>msg.startsWith('Reconnecting')?'':msg);
   if(!r.table&&showRef.current){reset();if(history.state?.ptFive===scope)history.back()}
   if(action==='join'&&r.table){playSnd('join');enter()}
   if(action==='leave'||r.unavailable)expand(null);
  }catch(e){
   if(!live.current||op.current!==token)return;
   if(!latest.current?.table&&action==='list'){latest.current=null;update(null);expand(null)}
   const known=/failed-precondition|permission-denied|unauthenticated|invalid-argument/.test(e.code||'');
   report(known?e.message:quiet?'Reconnecting to FIVE-O…':'Unable to connect. Check your connection and retry.');
  }finally{if(op.current===token){op.current=null;if(live.current)lock(false)}}
 }
 open.current=send;
 React.useEffect(()=>{
  live.current=true;
  open.current('list',{},true);
  const resume=()=>{if(!document.hidden)open.current(latest.current?.table?'get':'list',{},true)};
  document.addEventListener('visibilitychange',resume);
  return()=>{live.current=false;op.current=null;document.removeEventListener('visibilitychange',resume)}
 },[scope,uid]);
 React.useEffect(()=>{
  if(paused)return;
  const wait=table?.phase==='play'?(table.turn===table.seat?10000:1200):table?1800:12000;
  const poll=()=>{
   if(document.hidden)return;
   const d=latest.current,t=d?.table;
   open.current(t?Date.now()+d.offset>=t.deadline?'tick':'get':'list',{},true);
  };
  const interval=setInterval(poll,wait);
  const alarm=table&&setTimeout(poll,Math.max(80,table.deadline-Date.now()-(latest.current?.offset||0)+80));
  const timer=visible&&setInterval(()=>tick(Date.now()),500);
  return()=>{clearInterval(interval);clearTimeout(alarm);clearInterval(timer)}
 },[table?.id,table?.version,visible,paused]);
 React.useLayoutEffect(()=>{
  const rail=menu.current?.closest('.club-lobby')?.querySelector('.pt-genres');
  const active=rail?.querySelector('[data-category=FIVEO]');
  if(active&&rail.scrollWidth>rail.clientWidth)rail.scrollLeft+=(active.getBoundingClientRect().left+active.offsetWidth/2)-(rail.getBoundingClientRect().left+rail.clientWidth/2);
 },[]);
 function choose(k,v){
  playSnd('click');setOpts(o=>({...o,[k]:v}));expand(null);
 }
 function group(name,k,choices){
  return h('div',{className:'fo-group',role:'group','aria-label':name},
   h('small',null,name),h('div',null,...choices.map(([v,n])=>h('button',{type:'button',disabled:busy,key:String(v),'aria-pressed':opts[k]===v,onClick:()=>choose(k,v)},n))));
 }
 const matching=(data?.tables||[]).filter(t=>t.options&&t.deadline>now&&Object.keys(opts).every(k=>opts[k]===t.options[k]));
 const unit=world?'WORLD':'club';
 function pool(n){
  const w=matching.find(t=>t.stake===n),chosen=expanded===n, liked=starred.includes(n);
  const enabled=data&&data.balance>=n&&!blocked&&!busy&&!table;
  const name=opts.bestOf===1?'Single':'Best of 3';
  const submit=()=>send('join',{options:opts,stake:n,...(w?{id:w.id}:{})});
  return h('article',{key:n,className:'pt-pool fo-pool'},
   h('button',{type:'button',className:'x-row fo-row','data-kind':'FIVEO','aria-expanded':chosen,'aria-label':'FIVE-O · '+fmt(n)+' chips',onClick:()=>{playSnd('click');expand(chosen?null:n)}},
    h('span',{className:'x-cards','aria-hidden':true},h(SuitGlyph,{s:'♠',size:'1em',color:'#101419'})),
    h('b',null,'FIVE-O · '+fmt(n)),
    h('span',{className:'w18-max'},h('small',null,'Seats'),h('span',{className:'pt-occupancy'},
     h('span',{className:'pt-lights','aria-hidden':true},h('i',{'data-used':!!w}),h('i',{'data-used':false})),w?'1/2':'0/2')),
    h('span',{className:'pt-state','data-state':w?'Waiting':'Open'},h('i'),w?'Waiting':'Open'),
    h('span',{className:'x-range'},h('small',null,'Buy-in (Chips)'),fmt(n))),
   h('button',{type:'button',className:'pt-star','aria-label':'Favorite FIVE-O '+n,'aria-pressed':liked,onClick:()=>stars(n)},liked?'★':'☆'),
   chosen&&h('div',{className:'fo-buy'},
    h('p',null,name+' · '+(opts.jokers?'2 jokers':'52 cards')+' · '+(opts.doubleHidden?'3rd + 5th':'5th')+' hidden'),
    h('span',null,w?(w.players[0].name+' is waiting'):'You pay only when both players join.'),
    h('div',null,h('strong',null,'Pot · '+fmt(n*2)),h('button',{type:'button',className:'wc-cta',disabled:!enabled,onClick:submit},busy?'Joining…':blocked?'Already seated':!data?'Connecting…':data.balance<n?'Not enough chips':(w?'Join table':'Play')+' · '+fmt(n)))));
 }
 const list=entries.slice().sort((a,b)=>Number(starred.includes(b))-Number(starred.includes(a))||Number(matching.some(t=>t.stake===b))-Number(matching.some(t=>t.stake===a)));
 const lobby=h('section',{ref:menu,className:'x-list fo-lobby'+(world?'':' fo-club'),'aria-label':'FIVE-O tables'},
  !!data&&!table&&!paused&&!busy&&h(FiveOversight,{uid,scope}),
  table?h('div',{className:'fo-resume'},h('strong',null,'FIVE-O · '+fmt(table.stake)),h('button',{type:'button',onClick:enter},'Return to table')):
   h('div',{className:'fo-settings'},group('Deck','jokers',[[false,'Classic'],[true,'2 Jokers']]),
    group('Hidden cards','doubleHidden',[[false,'5th'],[true,'3rd + 5th']]),group('Match','bestOf',[[1,'Single'],[3,'Best of 3']])),
  notice&&!visible&&data&&h('p',{className:'fo-warn',role:'alert'},notice,h('button',{type:'button',disabled:busy,onClick:()=>send('list')},'Refresh')),
  !table&&h('div',{className:'fo-title'},h('strong',null,'FIVE-O'),h('span',null,'Heads up · '+unit+' chips')),
  !data&&h('div',{className:'fo-offline'},
   h('strong',null,'Win more hands than your opponent'),
   h('p',null,'Build five poker hands side by side. Place one card per column each round. The '+(opts.doubleHidden?'third and fifth cards stay':'fifth card stays')+' hidden until the reveal.'),
   h('p',null,opts.bestOf===3?'First to win two deals takes the pot.':'The winner takes the full pot.'),
   h('div',{role:'status'},h('span',null,notice?notice.startsWith('Reconnecting')||notice.startsWith('Unable to connect')?'Tables are currently unavailable.':notice:'Connecting to FIVE-O…'),
    notice&&h('button',{type:'button',disabled:busy,onClick:()=>send('list')},'Refresh'))),
  !!data&&!table&&list.map(pool));
 return h(React.Fragment,null,lobby,visible&&ReactDOM.createPortal(
  h('div',{className:'ww-root w13 ft-overlay'},h(FiveTable,{t:table,act:send,busy,notice,back:close,now})),document.getElementById('root')));
}
