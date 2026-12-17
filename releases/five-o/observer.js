// Ephemeral, read-only admin views. Never route privileged responses through player state.
function FiveOversight({uid,scope}){
 const h=React.createElement;
 const current=()=>!document.hidden&&isGodUser({uid})?window.fb.viewerGrant.generation:null;
 const [generation,grant]=React.useState(current);
 React.useLayoutEffect(()=>{
  const check=()=>grant(current());
  window.addEventListener('pokerten-access-changed',check);
  document.addEventListener('visibilitychange',check);check();
  return()=>{
   window.removeEventListener('pokerten-access-changed',check);
   document.removeEventListener('visibilitychange',check);
  }
 },[uid]);
 return generation!=null&&current()===generation?h(FiveMonitor,{key:uid+'-'+scope+'-'+generation,scope,uid,generation}):null;
}
function FiveMonitor({scope,uid,generation}){
 const h=React.createElement;
 const [opened,toggle]=React.useState(false), [cursor,page]=React.useState(null),[feed,list]=React.useState(null);
 const [id,select]=React.useState(null), [view,setView]=React.useState(null), [err,report]=React.useState('');
 const [clock,time]=React.useState(Date.now);
 const panel=React.useRef(null), focus=React.useRef(null);
 const allowed=()=>!document.hidden&&isGodUser({uid})&&window.fb.viewerGrant.generation===generation;
 const reset=()=>{setView(null);select(null);requestAnimationFrame(()=>focus.current?.isConnected&&focus.current.focus({preventScroll:true}))};
 const leave=()=>{
  if(history.state?.ptFiveMonitor===id)history.back();
  else reset();
 };
 const watch=(e,t)=>{
  focus.current=e.currentTarget;
  try{history.pushState({...history.state,ptFiveMonitor:t.id},'')}catch{}
  report('');select(t.id);
 };
 React.useLayoutEffect(()=>{
  if(!id)return;
  window.ptFiveBack=reset;
  const esc=e=>{if(e.key==='Escape'&&!document.querySelector('.ft-overlay [role=dialog]'))leave()};
  document.addEventListener('keydown',esc);
  const shell=panel.current?.closest('.club-lobby'),was=shell?.inert;
  if(shell)shell.inert=true;
  const timer=setInterval(()=>time(Date.now()),500);
  return()=>{
   if(shell)shell.inert=!!was;
   clearInterval(timer);
   if(window.ptFiveBack===reset)delete window.ptFiveBack;
   document.removeEventListener('keydown',esc);
   // If access is revoked while watching, consume exactly our own history
   // entry so the next press of Back leaves the club normally.
   if(history.state?.ptFiveMonitor===id){
    const consume=e=>e.stopImmediatePropagation();
    window.addEventListener('popstate',consume,{once:true,capture:true});
    setTimeout(()=>window.removeEventListener('popstate',consume,true),600);
    history.back();
   }
  };
 },[id]);
 React.useLayoutEffect(()=>{
  if(!opened||!allowed())return;
  let stale=false, alarm, revision=0;
  const update=async()=>{
   if(stale||!allowed())return;
   try{
    const r=await window.fb.fx('fiveOAdmin',id?{action:'watch',scope,id}:{action:'list',scope,cursor});
    if(stale||!allowed())return;
    if(!Number.isFinite(r?.serverNow))throw Error('Invalid response');
    if(id){
     const t=r.table;
     if(t?.id!==id||t.scope!==scope||t.observing!==true||t.seat!==null||t.legal?.length!==0||
        !Number.isSafeInteger(t.version)||t.version<revision||t.players?.length!==2)throw Error('Expired table');
     revision=t.version;
     time(Date.now());setView({table:t,offset:r.serverNow-Date.now()});
    }else{
     if(!Array.isArray(r.tables)||r.tables.some(t=>t.scope!==scope||t.players?.length!==2))throw Error('Invalid list');
     report('');list({tables:r.tables,cursor:r.cursor});
    }
    alarm=setTimeout(update,id?1800:10000);
   }catch(error){
    if(stale||!allowed())return;
    setView(null);list(null);
    if(/unauthenticated|permission-denied/.test(error.code||'')){
     window.dispatchEvent(new Event('pokerten-access-denied'));
     return;
    }
    report(/not-found/.test(error.code||'')?'The table closed.':'Unable to refresh tables. Try again.');
    if(id)leave();
    else alarm=setTimeout(update,10000);
   }
  };
  update();
  return()=>{stale=true;clearTimeout(alarm)};
 },[opened,cursor,id,generation,scope,uid]);
 if(!allowed())return null;
 const glyph=s=>h('i',{className:'fa-solid fa-'+s,'aria-hidden':true});
 const button=(title,fn)=>h('button',{type:'button',onClick:fn},title);
 const flip=c=>{list(null);report('');page(c)};
 const panelView=h('div',{ref:panel,className:'fo-monitor'},
  h('button',{className:'fo-admin-toggle',type:'button','aria-label':'GOD MODE','aria-pressed':opened,
   onClick:()=>{toggle(!opened);flip(null)}},glyph('eye'),' GOD MODE ',glyph(opened?'chevron-up':'chevron-down')),
  opened&&h('div',{className:'fo-observers'},
   err&&h('small',{role:'status'},err),
   !feed&&!err&&h('small',null,'Loading tables…'),
   feed&&!feed.tables.length&&h('small',null,feed.cursor||cursor?'No live matches on this page.':'No live matches to watch.'),
   feed&&feed.tables.map(t=>h('button',{className:'fo-observe',key:t.id,type:'button',onClick:e=>watch(e,t)},
    h('span',null,h('b',null,t.players.map(p=>p.name).join(' vs ')),
     h('small',null,glyph('user'),' ',t.humans,'  ',glyph('robot'),' ',t.bots,' · ',Number(t.stake).toLocaleString('en-US'),' chips · ',t.options.bestOf===3?'Best of 3':'Single')),
    h('strong',null,glyph('eye'),' Watch'))),
   (cursor||feed?.cursor)&&h('div',null,cursor&&button('First page',()=>flip(null)),feed?.cursor&&button('More tables',()=>flip(feed.cursor))))); 
 const overlay=id&&ReactDOM.createPortal(h('div',{className:'ww-root w13 ft-overlay'},
  view?.table?.id===id?h(FiveTable,{t:view.table,now:clock+view.offset,back:leave,busy:false,notice:'',act:()=>{}}):
  h('div',{className:'fo-connecting'},'Opening table…',button('Back to lobby',leave))), document.getElementById('root'));
 return h(React.Fragment,null,panelView,overlay);
}
