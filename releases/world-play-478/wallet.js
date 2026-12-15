function WorldRewards477({uid,onClubs,username}){
 const h=React.createElement, [wallet,setWallet]=React.useState(null),[busy,lock]=React.useState(false),[message,report]=React.useState(''),[now,tick]=React.useState(0);
 const gate=React.useRef(false),offset=React.useRef(0);
 const account=()=>window.fb?.auth?.currentUser?.uid===uid;
 const fmt=v=>v.toLocaleString('en-US');
 async function fetchReward(op){
  if(gate.current)return;
  gate.current=true;lock(true);report('');
  try{
   if(!uid||!account())throw Error();
   const result=await window.fb.fx('pkWorld',{op});
   if(!account()||!Number.isSafeInteger(result.balance)||!Number.isFinite(result.serverNow)||!result.claims)throw Error();
   offset.current=result.serverNow-Date.now();tick(result.serverNow);
   setWallet(result);
   if(op!=='open')report('Reward collected · Balance '+fmt(result.balance));
  }catch(e){
   report(e.code==='functions/failed-precondition'?'Already claimed. Refresh your balance.':'Unable to confirm balance. Please refresh.');
  }finally{gate.current=false;lock(false)}
 }
 React.useEffect(()=>{
  if(!wallet)return;
  const update=()=>tick(Date.now()+offset.current);
  const id=setInterval(update,1000);
  document.addEventListener('visibilitychange',update);
  return()=>{clearInterval(id);document.removeEventListener('visibilitychange',update)}
 },[wallet]);
 const options=[['daily','Daily gift','fa-gift'],['spin','Daily spin','fa-dharmachakra'],['scratch','Scratch & Win','fa-ticket']];
 const day=86400000;
 const waits=options.map(([key])=>{
  const t=wallet?.claims[key];
  if(t==null)return 0;
  return Math.max(0,Math.ceil(((key==='spin'?t+day:(Math.floor(t/day)+1)*day)-now)/1000))
 });
 const ready=waits.filter(t=>!t).length;
 const clock=s=>[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(v=>String(v).padStart(2,'0')).join(':');
 const coin=h('img',{alt:'',width:30,height:30,src:'__COIN__',style:{width:30,height:30}});
 const gold={background:'linear-gradient(#ffe699,#edb348)',color:'#241700',fontWeight:800,borderRadius:10,padding:'8px 12px'};
 const row={display:'flex',gap:8,alignItems:'center',justifyContent:'space-between'};
 React.useEffect(()=>{fetchReward('open')},[uid]);
 return h('section',{dir:'ltr','aria-label':'POKERTEN WORLD',style:{height:'100%',overflowY:'auto',background:'radial-gradient(ellipse at top,#225888,#0a2440 55%,#051324)',color:'white',padding:'max(14px,env(safe-area-inset-top)) 14px max(24px,env(safe-area-inset-bottom))',boxSizing:'border-box'}},
 h('div',{style:{maxWidth:540,margin:'0 auto'}},
 h('header',{style:row},h('strong',{dir:'auto',style:{overflow:'hidden',whiteSpace:'nowrap',textOverflow:'ellipsis'}},username||'Player'),h('button',{type:'button',onClick:onClubs,style:{...gold,flexShrink:0,padding:'12px 18px'}},'MY CLUBS ›')),
 h('div',{style:{textAlign:'center',margin:'12px auto 22px'}},h('img',{alt:'POKERTEN',src:'assets/brand/login-wordmark-v336.webp',style:{display:'block',width:'min(58vw,218px)',margin:'auto'}}),h('strong',{style:{display:'block',letterSpacing:8,color:'#ffd77a',fontSize:22}},'WORLD')),
 h('article',{style:{padding:18,background:'linear-gradient(155deg,#244e73ee,#0a2039ee)',border:'1px solid #5782a5',borderRadius:20,boxShadow:'0 14px 30px #0003'}},
 h('div',{style:row},h('strong',null,'WORLD chips'),wallet?h('b',{style:{color:'#ffdf85',fontSize:14},role:'status'},ready?'Bonus ready · '+ready:clock(Math.min(...waits))):null),
 h('div',{style:{...row,justifyContent:'center',fontSize:28,fontWeight:800,margin:'12px auto'}},coin,wallet?fmt(wallet.balance):'—'),
 h('p',{style:{textAlign:'center',color:'#bcdaec',fontSize:13}},'Free virtual chips · Separate from club balances'),
 wallet?.playVersion===1&&h(WorldPlay,{uid,initial:wallet,onBalance:setWallet}),
 h('p',{role:'status',style:{minHeight:32,textAlign:'center',color:'#ffe4a1'}},busy?'Updating…':message),
 wallet&&options.map(([key,label,icon],i)=>h('div',{key,style:{...row,padding:'12px 0',borderTop:'1px solid #49647a'}},h('span',null,h('i',{className:'fa-solid '+icon}),' '+label),h('button',{type:'button',disabled:busy||waits[i]>0,onClick:()=>fetchReward(key),style:{...gold,opacity:(waits[i]||busy) ? 0.65 : 1}},waits[i]?clock(waits[i]):'Claim'))),
 h('button',{type:'button',style:{padding:'10px 0',color:'#9edefb'},disabled:busy,onClick:()=>fetchReward('open')},'Refresh balance'),
 h('p',{style:{fontSize:12,color:'#b4ccdf'}},'Daily gift and scratch reset at 00:00 UTC. Spin every 24 hours.'),
 h('details',{style:{fontSize:12,marginTop:10}},h('summary',null,'Prize odds'),h('p',null,'Spin: 500 (40%), 1,000 (30%), 2,500 (19%), 5,000 (9%), 25,000 (1.9%), 100,000 (0.1%).'),h('p',null,'Scratch: 500 (50%), 1,500 (30%), 5,000 (15%), 10,000 (4.5%), 50,000 (0.49%), 250,000 (0.01%).'))),
 wallet?.playVersion!==1&&h('div',{style:{marginTop:18,padding:16,borderRadius:16,background:'#123154',textAlign:'center'}},h('strong',null,'Poker · Tournaments · Casino'),h('p',{style:{color:'#b4ccdf',fontSize:14,marginTop:6}},'Coming to WORLD. Play now in My Clubs.')),
 h('button',{type:'button',style:{display:'block',margin:'16px auto',padding:10,color:'#b9dcff'},onClick:()=>{window.PokerAuthUI.pauseResume();window.fb.signOut(window.fb.auth)}},'Sign out')))
}
