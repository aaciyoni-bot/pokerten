// Shared tournament entry. The iframe gets no Firebase handle or authentication token.
const durakCup513 = (()=>{
 const ready=new Map(),h=React.createElement;
 const current=(uid,scope)=>!!uid&&window.fb?.auth?.currentUser?.uid===uid&&
   (scope==='world'?window.__pkAppView==='world':scope===CLUB_ID&&window.__pkAppView==='lobby');
 const uuid=()=>{
  if(crypto.randomUUID)return crypto.randomUUID();
  const a=crypto.getRandomValues(new Uint8Array(16));a[6]=a[6]&15|64;a[8]=a[8]&63|128;
  return Array.from(a,(v,i)=>([4,6,8,10].includes(i)?'-':'')+v.toString(16).padStart(2,'0')).join('')
 };
 function invoke(uid,scope,act,source={}){
  if(!current(uid,scope))throw Error('Account changed');
  const input={op:'durakCup',scope,act,requestId:uuid()};
  for(const k of ['eventId','cfg','move','round','cost','seq'])if(Object.hasOwn(source,k))input[k]=source[k];
  return window.fb.fx('pkWorld',input)
 }
 function supports(uid,scope){
  const key=JSON.stringify([uid,scope]),item=ready.get(key);
  if(item&&Date.now()<item.until)return item.promise;
  const entry={until:Date.now()+30000};
  entry.promise=Promise.resolve().then(()=>invoke(uid,scope,'cap')).then(res=>{
   if(res?.enabled===true&&current(uid,scope)){entry.until=Date.now()+300000;return true}
   return false
  }).catch(()=>false);
  if(ready.size>30)ready.clear();
  ready.set(key,entry);return entry.promise;
 }
 let source;
 async function asset(signal){
  if(source)return source;
  const request=await fetch('CUP_ASSET_PATH',{signal,redirect:'error',credentials:'omit'});
  if(!request.ok)throw Error('Asset unavailable');
  const bytes=await request.arrayBuffer();
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  if(hash!=='CUP_ASSET_DIGEST')throw Error('Asset changed');
  source=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  return source;
 }
 const actions=new Set(['list','create','view','join','withdraw','reenter','decline','cancel','play']);
 function Overlay({uid,scope,onClose}){
  const dialog=React.useRef(null),frame=React.useRef(null),loads=React.useRef(0),[html,setHtml]=React.useState(''),[failed,fail]=React.useState(false);
  React.useLayoutEffect(()=>{
   const panel=dialog.current;
   if(!current(uid,scope)||!panel?.showModal){onClose();return}
   let alive=true;
   const stop=()=>{if(!alive)return;alive=false;onClose()};
   const ac=new AbortController();
   const timer=setTimeout(()=>ac.abort(),15000);
   const live=()=>alive&&panel.open&&current(uid,scope);
   const seen=new Set();
   const incoming=async ev=>{
    const win=frame.current?.contentWindow,m=ev.data;
    if(!win||ev.source!==win||ev.origin!=='null'||m?.cup!==1)return;
    if(!live()||m.close===true){stop();return}
    const id=m.id,c=m.call;
    if(typeof id!=='string'||!/^u[0-9]{1,12}$/.test(id)||seen.has(id)||!c||!actions.has(c.act))return;
    seen.add(id);if(seen.size>5000)seen.delete(seen.values().next().value);
    const send=body=>{
     if(!live()){stop();return}
     if(win===frame.current?.contentWindow)win.postMessage({cup:1,id,...body},'*')
    };
    try{
     const data=await invoke(uid,scope,c.act,c);
     send({ok:true,data})
    }catch(err){
     const known=/^(?:functions\/)?(?:failed-precondition|invalid-argument|permission-denied|not-found|already-exists|resource-exhausted|unauthenticated)$/.test(err?.code);
     send({ok:false,error:known?String(err.message||'Tournament unavailable.').slice(0,220):'Unable to confirm. Check your tournament before trying again.'})
    }
   };
   const closeOnSwitch=()=>{if(!current(uid,scope))stop()};
   const checkSession=setInterval(closeOnSwitch,1000);
   panel.showModal();
   window.addEventListener('message',incoming);
   window.addEventListener('focus',closeOnSwitch);
   const closeBack=()=>stop();
   try{history.pushState({...history.state,cup513:true},'');ptModalBack506=closeBack}catch{}
   window.PokerAppUpdate?.setView('durak-table');
   asset(ac.signal).then(markup=>{
     if(!live())return;
     setHtml(markup)
   }).catch(()=>{if(live())fail(true)}).finally(()=>clearTimeout(timer));
   return ()=>{
    alive=false;ac.abort();clearTimeout(timer);clearInterval(checkSession);
    window.removeEventListener('message',incoming);
    window.removeEventListener('focus',closeOnSwitch);
    if(panel.open)panel.close();
    if(ptModalBack506===closeBack){ptModalBack506=null;if(history.state?.cup513)ptPopViewer506()}
    window.PokerAppUpdate?.setView(window.__pkAppView||'auth')
   };
  },[uid,scope]);
  return ReactDOM.createPortal(h('dialog',{ref:dialog,className:'pt-cup513-surface',dir:'ltr','aria-label':'Durak tournaments',
    onCancel:e=>{e.preventDefault();onClose()}},
   !html&&h('section',null,h('p',{role:'status'},failed?'Cannot load the tournament. Check your connection and try again.':'Opening Durak tournaments…'),
     h('button',{type:'button',onClick:onClose},'Back to lobby')),
   html&&h('iframe',{ref:frame,sandbox:'allow-scripts',title:'Durak Cup',srcDoc:html,
     referrerPolicy:'no-referrer',onLoad:()=>{if(++loads.current>1)onClose()}})),document.body);
 }
 function useAvailability(uid,scope,eligible){
  const [marker,enable]=React.useState('');
  React.useEffect(()=>{
   if(!eligible)return;
   let stale=false;
   const check=()=>{if(!document.hidden&&current(uid,scope))supports(uid,scope).then(value=>{if(!stale&&current(uid,scope))enable(value?JSON.stringify([uid,scope]):'')})};
   const timeout=setTimeout(check,0);
   document.addEventListener('visibilitychange',check);
   return()=>{stale=true;clearTimeout(timeout);document.removeEventListener('visibilitychange',check)}
  },[uid,scope,eligible]);
  return !!eligible&&marker===JSON.stringify([uid,scope])
 }
 function DurakCup513({uid,scope,onReturn}){
  const [open,show]=React.useState(false),ref=React.useRef(null);
  const close=()=>{show(false);if(current(uid,scope))onReturn?.();ref.current?.focus({preventScroll:true})};
  return h(React.Fragment,null,h('button',{ref,type:'button',className:'pt-cup513-entry',dir:'ltr',
      'aria-label':'Durak tournaments','aria-haspopup':'dialog',onClick:()=>{if(current(uid,scope))show(true)}},
    h('img',{src:'assets/tournaments/gold-cup.webp',alt:'',width:40,height:43}),
    h('span',null,h('strong',null,'Durak tournaments'),h('small',null,'Registration, tables & prizes')),
    h('b',{'aria-hidden':true},'›')),
    open&&h(Overlay,{scope,uid,onClose:close}))
 }
 function World({uid,onReturn}){
  return useAvailability(uid,'world',true)?h(DurakCup513,{key:uid,uid,scope:'world',onReturn}):null
 }
 return {useAvailability,World,Club:DurakCup513}
})();
// End of Durak Cup client.
