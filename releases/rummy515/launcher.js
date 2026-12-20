// POKERTEN Rummy 515. The isolated table has no account credentials or database handle.
const Rummy515=(()=>{
 const h=React.createElement,ready=new Map();
 const current=(uid,scope)=>!!uid&&!!scope&&window.fb?.auth?.currentUser?.uid===uid&&
  (scope==='world'?window.__pkAppView==='world':scope===CLUB_ID&&window.__pkAppView==='lobby');
 const requestId=()=>{
  if(crypto.randomUUID)return crypto.randomUUID();
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  return Array.from(bytes,(n,i)=>([4,6,8,10].includes(i)?'-':'')+n.toString(16).padStart(2,'0')).join('')
 };
 const input={
  list:[],create:['cfg'],view:['roomId'],join:['roomId','cost'],bot:['roomId','seq','cost'],
  leave:['roomId','yes','seq','cost'],play:['roomId','move','seq'],rematch:['roomId','yes','seq','cost'],
  chat:['roomId','text'],remove:['roomId'],policy:['cfg','roomId']
 };
 function invoke(uid,scope,act,c={}){
  if(!current(uid,scope))throw Error('Account changed');
  const payload={op:'rummy',scope,act,requestId:requestId()};
  if(act!=='cap')for(const k of input[act])if(Object.hasOwn(c,k))payload[k]=c[k];
  return window.fb.fx('pkWorld',payload)
 }
 function capability(uid,scope){
  const key=JSON.stringify([uid,scope]);
  const prior=ready.get(key);
  if(prior&&prior.until>Date.now())return prior.promise;
  const next={until:Date.now()+30000};
  next.promise=Promise.resolve().then(()=>invoke(uid,scope,'cap')).then(d=>{
   if(d?.enabled!==true||!current(uid,scope))return false;
   next.until=Date.now()+180000;
   return true
  }).catch(()=>false);
  if(ready.size>=24)ready.delete(ready.keys().next().value);
  ready.set(key,next);
  return next.promise
 }
 let source;
 async function load(signal){
  if(source)return source;
  const r=await fetch('RUMMY_ASSET_PATH',{credentials:'omit',redirect:'error',signal});
  if(!r.ok)throw Error('Unavailable');
  const bytes=await r.arrayBuffer();
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  if(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')!=='RUMMY_ASSET_DIGEST')
   throw Error('Updated table');
  source=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  return source
 }
 const validStars=items=>Array.isArray(items)&&items.length<=200&&[...items].every(k=>typeof k==='string'&&/^[-_a-zA-Z0-9]{1,80}$/.test(k));
 function Surface({uid,scope,onClose,onWallet}){
  const dialog=React.useRef(null),frame=React.useRef(null),loads=React.useRef(0);
  const [html,present]=React.useState(''),[failed,fail]=React.useState(false);
  const actions=React.useRef({}),backRef=React.useRef(onClose);
  actions.current={onClose,onWallet};
  React.useLayoutEffect(()=>{
   const panel=dialog.current;
   if(!panel?.showModal||!current(uid,scope)){actions.current.onClose();return}
   const starKey='ptRummyStars:'+uid+':'+scope;
   let active=true,full=false,reveal=true;
   const live=()=>active&&panel.open&&current(uid,scope);
   const close=()=>{if(!active)return;active=false;actions.current.onClose()};
   const guard=()=>{if(!current(uid,scope))close()};
   const seen=new Set();
   const stepBack=()=>{
    const target=frame.current?.contentWindow;
    if(!live()||!target||!seen.size){close();return}
    target.postMessage({ptRummy:1,back:true},'*')
   };
   backRef.current=stepBack;
   const historyBack=()=>{
    if(!live()||!full)return;
    armBack();
    stepBack()
   };
   function armBack(){
    try{history.pushState({...history.state,ptRummy515:true},'');ptModalBack506=historyBack}catch{}
   }
   function disarmBack(){
    if(ptModalBack506===historyBack){
     ptModalBack506=null;
     if(history.state?.ptRummy515)ptPopViewer506()
    }
   }
   // Keep the same frame connected through both transitions. A second iframe
   // would discard the player's draft and duplicate the room listener.
   function expand(value){
    if(value===full)return;
    full=value;
    panel.close();
    panel.dataset.full=String(full);
    if(full){
     panel.showModal();
     armBack();
     window.PokerAppUpdate?.setView('rummy-table')
    }else{
     panel.show();
     disarmBack();
     window.PokerAppUpdate?.setView(window.__pkAppView||'auth')
    }
   }
   const receive=async ev=>{
    const sender=frame.current?.contentWindow,m=ev.data;
    if(!sender||ev.source!==sender||ev.origin!=='null'||m?.ptRummy!==1)return;
    if(!live()||m.close===true){close();return}
    if(typeof m.height==='number'&&Number.isFinite(m.height)&&m.height>0){
     const wanted=Math.max(90,Math.min(12000,Math.ceil(m.height)));
     panel.parentElement.style.height=wanted+'px';
     if(reveal&&!full&&wanted>=200){
      reveal=false;
      const rail=panel.closest('.club-lobby')?.querySelector('.pt-genres');
      const box=panel.getBoundingClientRect();
      if(rail&&box.top>innerHeight*.47)rail.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'})
     }
    }
    if(typeof m.expanded==='boolean')expand(m.expanded);
    if(m.requestFavorites===true){
     let favorites=[];
     try{
      const raw=localStorage.getItem(starKey);
      if(raw&&raw.length<=17000){const list=JSON.parse(raw);if(validStars(list))favorites=[...new Set(list)]}
     }catch{}
     sender.postMessage({ptRummy:1,favorites},'*');
     return
    }
    if(validStars(m.favorites)){
     try{localStorage.setItem(starKey,JSON.stringify([...new Set(m.favorites)]))}catch{}
     return
    }
    const {id,call}=m;
    if(typeof id!=='string'||!/^u[0-9]{1,12}$/.test(id)||seen.has(id)||
       typeof call?.act!=='string'||!Object.hasOwn(input,call.act))return;
    seen.add(id);
    if(seen.size>4096)seen.delete(seen.values().next().value);
    const reply=msg=>{
     if(!live()){close();return}
     if(sender===frame.current?.contentWindow)sender.postMessage({ptRummy:1,id,...msg},'*')
    };
    try{
     const data=await invoke(uid,scope,call.act,call);
     if(live()&&Number.isFinite(data?.balance))actions.current.onWallet?.(data.balance);
     reply({ok:true,data})
    }catch(e){
     const known=/^(?:functions\/)?(?:invalid-argument|failed-precondition|unauthenticated|permission-denied|already-exists|not-found|resource-exhausted)$/.test(e?.code);
     reply({ok:false,error:known?String(e.message||'Table unavailable.').slice(0,190):'Connection lost. Check your table before retrying.'})
    }
   };
   const ac=new AbortController();
   const timer=setTimeout(()=>ac.abort(),18000);
   const watch=setInterval(guard,1000);
   window.addEventListener('focus',guard);
   window.addEventListener('message',receive);
   panel.show();
   load(ac.signal).then(content=>{if(live())present(content)}).catch(()=>{if(live())fail(true)}).finally(()=>clearTimeout(timer));
   return ()=>{
    active=false;ac.abort();clearTimeout(timer);clearInterval(watch);
    window.removeEventListener('focus',guard);
    window.removeEventListener('message',receive);
    if(panel.open)panel.close();
    disarmBack();
    if(full)window.PokerAppUpdate?.setView(window.__pkAppView||'auth')
   }
  },[uid,scope]);
  return h('div',{className:'rummy515-host'},h('dialog',{ref:dialog,className:'pt-rummy514',dir:'ltr','aria-label':'Rummy',
   onCancel:e=>{e.preventDefault();backRef.current()}},
   !html&&h('section',null,
    h('p',{role:'status'},failed?'Rummy could not load. Check your connection.':'Opening Rummy…'),
    h('button',{type:'button',onClick:onClose},'Back to lobby')),
   html&&h('iframe',{ref:frame,sandbox:'allow-scripts',title:'Rummy',srcDoc:html,referrerPolicy:'no-referrer',
    onLoad:()=>{if(++loads.current>1)onClose()}})))
 }
 return function RummyCard515({uid,scope,paused,selected,onPick,body,onClose,onWallet}){
  const [enabled,allow]=React.useState(false);
  const exit=React.useRef(onClose);
  exit.current=onClose;
  React.useEffect(()=>{
   if(paused||!uid||!scope)return;
   let gone=false,retry;
   const check=()=>{
    if(gone||document.hidden)return;
    clearTimeout(retry);
    if(!current(uid,scope)){allow(false);retry=setTimeout(check,1500);return}
    if(body&&enabled)return;
    capability(uid,scope).then(ok=>{
     if(gone)return;
     const available=ok&&current(uid,scope);
     allow(available);
     if(body&&!available){exit.current();return}
     if(!body)retry=setTimeout(check,available?185000:60000)
    })
   };
   const start=setTimeout(check,0);
   document.addEventListener('visibilitychange',check);
   return ()=>{gone=true;clearTimeout(start);clearTimeout(retry);document.removeEventListener('visibilitychange',check)}
  },[uid,scope,paused,body,enabled]);
  if(!enabled||paused)return null;
  if(body)return h(Surface,{uid,scope,onClose,onWallet});
  return h('button',{type:'button','data-category':'RUMMY','aria-label':'RUMMY','aria-pressed':!!selected,
   onClick:event=>{
    if(!current(uid,scope))return;
    event.currentTarget.scrollIntoView({block:'nearest',inline:'center'});
    onPick()
   }},h('span',{className:'gs-label'},'RUMMY'))
 }
})();
// End of POKERTEN Rummy 515.
