function WorldRewards477({uid}){
 const h=React.createElement, [wallet,setWallet]=React.useState(null),[busy,lock]=React.useState(false),[message,report]=React.useState(''),[now,tick]=React.useState(0);
 const dialog=React.useRef(null),gate=React.useRef(false),offset=React.useRef(0);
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
 const brand=h('strong',{style:{color:'#edf8ff',letterSpacing:1}},'POKERTEN ',h('span',{style:{color:'#ffda77'}},'WORLD'));
 return h(React.Fragment,null,
 h('button',{type:'button','aria-label':'WORLD bonuses',onClick:()=>{dialog.current.showModal();fetchReward('open')},style:{...row,margin:'8px auto',padding:'6px 12px',background:'#153551',border:'1px solid #b79552',borderRadius:14,fontSize:13}},coin,brand,h('span',{style:{color:'#ffde92'}},!wallet?'Bonuses':ready?'Bonus ready':clock(Math.min(...waits))),wallet&&ready>0?h('b',{style:{background:'#cf3248',color:'white',padding:'1px 7px',borderRadius:14}},ready):null),
 ReactDOM.createPortal(h('dialog',{ref:dialog,dir:'ltr','aria-label':'WORLD wallet',style:{margin:'auto',width:'min(94vw,400px)',maxHeight:'92dvh',overflow:'auto',padding:20,background:'linear-gradient(160deg,#254b68,#081726)',color:'white',border:'1px solid #6988a2',borderRadius:20,boxShadow:'0 0 0 100vmax #0009'}},
 h('div',{style:row},brand,h('button',{type:'button','aria-label':'Close',style:{color:'white',fontSize:24,padding:5},onClick:()=>dialog.current.close()},'×')),
 h('div',{style:{...row,justifyContent:'center',fontSize:28,fontWeight:800,margin:'12px auto'}},coin,wallet?fmt(wallet.balance):'—'),
 h('p',{style:{textAlign:'center',color:'#bcdaec',fontSize:13}},'Free virtual chips · Separate from club balances'),
 h('p',{role:'status',style:{minHeight:32,textAlign:'center',color:'#ffe4a1'}},busy?'Updating…':message),
 wallet&&options.map(([key,label,icon],i)=>h('div',{key,style:{...row,padding:'12px 0',borderTop:'1px solid #49647a'}},h('span',null,h('i',{className:'fa-solid '+icon}),' '+label),h('button',{type:'button',disabled:busy||waits[i]>0,onClick:()=>fetchReward(key),style:{...gold,opacity:(waits[i]||busy) ? 0.65 : 1}},waits[i]?clock(waits[i]):'Claim'))),
 h('button',{type:'button',style:{padding:'10px 0',color:'#9edefb'},disabled:busy,onClick:()=>fetchReward('open')},'Refresh balance'),
 h('p',{style:{fontSize:12,color:'#b4ccdf'}},'Daily gift and scratch reset at 00:00 UTC. Spin every 24 hours. WORLD games are not yet open.'),
 h('details',{style:{fontSize:12,marginTop:10}},h('summary',null,'Prize odds'),h('p',null,'Spin: 500 (40%), 1,000 (30%), 2,500 (19%), 5,000 (9%), 25,000 (1.9%), 100,000 (0.1%).'),h('p',null,'Scratch: 500 (50%), 1,500 (30%), 5,000 (15%), 10,000 (4.5%), 50,000 (0.49%), 250,000 (0.01%).'))),document.body))
}
