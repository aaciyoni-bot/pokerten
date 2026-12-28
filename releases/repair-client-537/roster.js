// WORLD cash table management, independent of live betting and the public rail.
function useWorldRoster537({uid,profile,pool,roomId,enabled,busy}){
 const h=React.createElement;
 const [epoch,change]=React.useReducer(n=>n+1,0), [data,setData]=React.useState(null);
 const [open,setOpen]=React.useState(false),[name,setName]=React.useState(''),[error,setError]=React.useState(false),[pending,setPending]=React.useState(false);
 const lifecycle=React.useRef(null),flight=React.useRef(null);
 const allowed=()=>enabled===true&&!document.hidden&&window.fb?.auth?.currentUser?.uid===uid&&isGodUser(profile)&&
  typeof pool==='string'&&/^(NLH|PLO[4-7])-\d+$/.test(pool)&&typeof roomId==='string'&&roomId.startsWith(pool+'-')&&/^[1-9]\d{0,12}$/.test(roomId.slice(pool.length+1));
 const scope=allowed()?JSON.stringify([uid,pool,roomId]):'';
 const tr=(en,he)=>isHebrew519()?he:en;
 const request=(action,extra={})=>window.fb.fx('pkWorld',{op:'world-bot-roster',pool,roomId,action,...extra});
 function valid(x){
  return x?.ok===true&&x.rosterVersion===1&&typeof x.version==='string'&&typeof x.pauseRevision==='string'&&
    typeof x.canSeat==='boolean'&&Array.isArray(x.available)&&x.available.length<=64&&Array.isArray(x.seats)&&x.seats.length<=6&&
    x.available.every(p=>typeof p?.alias==='string'&&p.alias.length>0&&p.alias.length<=32)&&
    x.seats.every(p=>Number.isInteger(p?.index)&&p.index>=0&&p.index<6&&typeof p.alias==='string'&&typeof p.paused==='boolean'&&typeof p.renameAllowed==='boolean');
 }
 React.useEffect(()=>{
  const reset=()=>change();
  window.addEventListener('pokerten-access-changed',reset);
  document.addEventListener('visibilitychange',reset);
  return()=>{window.removeEventListener('pokerten-access-changed',reset);document.removeEventListener('visibilitychange',reset)};
 },[]);
 React.useEffect(()=>{
  const stamp={};lifecycle.current=stamp;flight.current=null;
  setData(null);setOpen(false);setName('');setError(false);setPending(false);
  if(scope)request('list').then(x=>{if(lifecycle.current===stamp&&allowed()&&valid(x))setData({scope,value:x})}).catch(()=>{});
  return()=>{if(lifecycle.current===stamp){lifecycle.current=null;flight.current=null}};
 },[scope,epoch]);
 const roster=scope&&data?.scope===scope?data.value:null;
 if(!roster)return {toggle:null,panel:null};
 const btn=(label,fn,disabled=false)=>h('button',{type:'button',disabled,onClick:fn,
  style:{minHeight:44,border:'1px solid #426276',borderRadius:9,background:'#132c40',color:'#d9f1ff',padding:'8px 10px',fontWeight:700,touchAction:'manipulation'}},label);
 async function run(action,seat){
  if(flight.current||busy||!allowed())return;
  const stamp=lifecycle.current, lock={};flight.current=lock;setPending(true);setError(false);
  const current=()=>lifecycle.current===stamp&&flight.current===lock&&allowed();
  try{
   // Fetch a current management version; never retry a mutation blindly.
   const fresh=await request('list');if(!current()||!valid(fresh))return;
   const chosen=fresh.available.find(p=>p.alias===name);
   const nowSeat=seat&&fresh.seats.find(p=>p.index===seat.index&&p.alias===seat.alias&&p.paused===seat.paused);
   if(action==='list'){setData({scope,value:fresh});return}
   if(action==='seat'&&(!chosen||!fresh.canSeat))throw Error();
   if(action!=='seat'&&!nowSeat)throw Error();
   if(action==='rename'&&(!chosen||!nowSeat.renameAllowed))throw Error();
   const additions=action==='seat'?{name:chosen.alias}:action==='pause'?{seatIndex:nowSeat.index,enabled:!nowSeat.paused}:{seatIndex:nowSeat.index,name:chosen.alias};
   const ack=await request(action,{version:fresh.version,pauseRevision:fresh.pauseRevision,...additions});
   if(!current()||ack?.ok!==true)throw Error();
   const result=await request('list');if(!current()||!valid(result))return;
   setData({scope,value:result});setName('');
  }catch(e){
   if(current())setError(true);
  }finally{
   if(lifecycle.current===stamp&&flight.current===lock){flight.current=null;setPending(false)}
  }
 }
 const blocked=busy||pending;
 const panel=open&&h('section',{className:'ww-menu world-roster537',role:'region','aria-label':tr('Manage bots','ניהול בוטים'),dir:isHebrew519()?'rtl':'ltr',
  style:{position:'absolute',zIndex:60,top:64,left:12,right:12,maxWidth:380,maxHeight:'min(54vh, 460px)',overflowY:'auto',background:'#0b1825',color:'#d9f1ff',border:'1px solid #4e879f',borderRadius:14,padding:12,boxShadow:'0 8px 32px #030810aa'}},
  h('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10}},h('b',null,tr('Manage bots','ניהול בוטים')),btn(tr('Close','סגור'),()=>{setOpen(false);setName('')})),
  h('select',{'aria-label':tr('Choose bot','בחר בוט'),value:name,disabled:blocked,onChange:e=>setName(e.target.value),
   style:{width:'100%',minHeight:44,background:'#101f2d',color:'#fff',border:'1px solid #38617a',borderRadius:9,padding:8,marginBottom:8}},
   h('option',{value:''},tr('Choose bot','בחר בוט')),roster.available.map(p=>h('option',{key:p.alias,value:p.alias},(p.avatarSeed==='av3d::butterfly'?'🦋 ':'')+p.alias))),
  h('div',{style:{display:'flex',gap:8,marginBottom:12}},btn(tr('Seat selected bot','הושב בוט נבחר'),()=>run('seat'),blocked||!name||!roster.canSeat),btn(tr('Refresh','רענן'),()=>run('list'),blocked)),
  roster.seats.map(p=>h('div',{key:p.index,style:{display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8,borderTop:'1px solid #294358',padding:'8px 0'}},
   h('b',{dir:'auto'},p.alias),
   h('div',{style:{display:'flex',gap:6}},btn(p.paused?p.queued?tr('Cancel Sit Out','בטל יציאה בהמתנה'):tr('Back In','חזרה למשחק'):tr('Sit Out','סיט אאוט'),()=>run('pause',p),blocked),
    btn(tr('Rename','שנה כינוי'),()=>run('rename',p),blocked||!name||!p.renameAllowed)))),
  error&&h('p',{role:'status',style:{color:'#ffb99a'}},tr('Table changed. Refresh and try again.','השולחן השתנה. רענן ונסה שוב.')));
 const toggle=btn(tr('Bots','בוטים'),()=>{setOpen(!open);setError(false);if(!open)run('list')});
 return {toggle,panel};
}
