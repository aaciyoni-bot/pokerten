// POKERTEN Rummy 514. The isolated table has no account credentials or database handle.
const Rummy514=(()=>{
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
  chat:['roomId','text'],remove:['roomId']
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
 function Surface({uid,scope,onClose}){
  const dialog=React.useRef(null),frame=React.useRef(null),loads=React.useRef(0);
  const [html,present]=React.useState(''),[failed,fail]=React.useState(false);
  const closeRef=React.useRef(onClose),backRef=React.useRef(onClose);
  closeRef.current=onClose;
  React.useLayoutEffect(()=>{
   const panel=dialog.current;
   if(!panel?.showModal||!current(uid,scope)){closeRef.current();return}
   let active=true;
   const live=()=>active&&panel.open&&current(uid,scope);
   const close=()=>{if(!active)return;active=false;closeRef.current()};
   const guard=()=>{if(!current(uid,scope))close()};
   const seen=new Set();
   const stepBack=()=>{
    const target=frame.current?.contentWindow;
    if(!live()||!target||!seen.size){close();return}
    target.postMessage({ptRummy:1,back:true},'*')
   };
   backRef.current=stepBack;
   const historyBack=()=>{
    if(!live()){close();return}
    try{history.pushState({...history.state,ptRummy514:true},'');ptModalBack506=historyBack}
    catch{close();return}
    stepBack()
   };
   const receive=async ev=>{
    const sender=frame.current?.contentWindow,m=ev.data;
    if(!sender||ev.source!==sender||ev.origin!=='null'||m?.ptRummy!==1)return;
    if(!live()||m.close===true){close();return}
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
   panel.showModal();
   try{history.pushState({...history.state,ptRummy514:true},'');ptModalBack506=historyBack}catch{}
   window.PokerAppUpdate?.setView('rummy-table');
   load(ac.signal).then(content=>{if(live())present(content)}).catch(()=>{if(live())fail(true)}).finally(()=>clearTimeout(timer));
   return ()=>{
    active=false;ac.abort();clearTimeout(timer);clearInterval(watch);
    window.removeEventListener('focus',guard);
    window.removeEventListener('message',receive);
    if(panel.open)panel.close();
    if(ptModalBack506===historyBack){
     ptModalBack506=null;
     if(history.state?.ptRummy514)ptPopViewer506()
    }
    window.PokerAppUpdate?.setView(window.__pkAppView||'auth')
   }
  },[uid,scope]);
  return ReactDOM.createPortal(h('dialog',{ref:dialog,className:'pt-rummy514',dir:'ltr','aria-label':'Rummy',
   onCancel:e=>{e.preventDefault();backRef.current()}},
   !html&&h('section',null,
    h('p',{role:'status'},failed?'Rummy could not load. Check your connection.':'Opening Rummy…'),
    h('button',{type:'button',onClick:onClose},'Back to lobby')),
   html&&h('iframe',{ref:frame,sandbox:'allow-scripts',title:'Rummy',srcDoc:html,referrerPolicy:'no-referrer',
    onLoad:()=>{if(++loads.current>1)onClose()}})),document.body)
 }
 return function RummyCard514({uid,scope,paused,onReturn}){
  const [enabled,allow]=React.useState(false),[open,show]=React.useState(false);
  const ref=React.useRef(null);
  React.useEffect(()=>{
   if(paused||open||!uid||!scope)return;
   let gone=false,retry;
   const check=()=>{
    if(gone||document.hidden)return;
    clearTimeout(retry);
    if(!current(uid,scope)){allow(false);retry=setTimeout(check,1500);return}
    capability(uid,scope).then(ok=>{
     if(gone)return;
     const available=ok&&current(uid,scope);
     allow(available);
     retry=setTimeout(check,available?185000:60000)
    })
   };
   const start=setTimeout(check,0);
   document.addEventListener('visibilitychange',check);
   return ()=>{gone=true;clearTimeout(start);clearTimeout(retry);document.removeEventListener('visibilitychange',check)}
  },[uid,scope,paused,open]);
  if(!enabled||paused)return null;
  const close=()=>{
   show(false);
   if(current(uid,scope)){onReturn?.();ref.current?.focus({preventScroll:true})}
  };
  return h(React.Fragment,null,
   h('button',{ref,type:'button','data-category':'RUMMY','aria-label':'Rummy','aria-haspopup':'dialog','aria-expanded':open,
    onClick:event=>{
     if(!current(uid,scope))return;
     event.currentTarget.scrollIntoView({block:'nearest',inline:'center'});
     show(true)
    }},h('span',{className:'gs-label'},'Rummy')),
   open&&h(Surface,{uid,scope,onClose:close}))
 }
})();
// End of POKERTEN Rummy 514.
