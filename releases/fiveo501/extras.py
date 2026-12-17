"""Add the capability-gated WORLD gallery without changing table handlers."""
from pathlib import Path
import sys

MARK='/* Read-only shared WORLD tables v1 */'
ANCHOR="function SeatReturnCard("
AFTER='  state.seat&&worldSeatReturn(state,send,busy),'
MOUNT="""  !paused&&(mode==='mtt'&&!state.registered||mode==='lobby'&&filter!=='FIVEO'&&(!['DURAK','OFC'].includes(filter)||wallet.worldFeatures?.cards===1))&&
    h(WorldGallery501,{key:uid+':'+mode+':'+filter,uid,family:mode==='mtt'?'mtt':filter==='DURAK'?'durak':filter==='OFC'?'ofc':'poker',variant:filter}),"""
CSS=r"""
#root .ww-home .wg501-open,dialog.wg501 button{background:linear-gradient(#1b4c6f,#0b2a48);border-radius:12px;border:1px solid #417395;box-shadow:inset 0 1px 0 #a1c9fd2b;min-height:42px;color:#f5faff;font-size:14px;line-height:1.2;font-weight:750;display:flex;align-items:center;justify-content:center;gap:8px;padding:9px 14px;cursor:pointer}
#root .ww-home .wg501-open{width:max-content;max-width:100%;margin:6px 0 10px auto}
#root .ww-home .wg501-open:hover,dialog.wg501 button:hover{border-color:#9deaff;color:white}
#root .ww-home .wg501-open:focus-visible,dialog.wg501 button:focus-visible{outline:2px solid #fcdc90;outline-offset:-4px}
#root .wg501-open b,dialog.wg501 .wg501-live{font-size:11px;letter-spacing:.06em;font-weight:800;color:#85f2d0;text-transform:uppercase}
dialog.wg501{margin:auto;padding:0;position:fixed;inset:0;width:min(852px,calc(100vw - 20px));max-width:100%;max-height:calc(100vh - 26px);max-height:calc(100dvh - max(28px,env(safe-area-inset-bottom,0px) * 2,env(safe-area-inset-top,0px) * 2));color:#f8fbff;background:linear-gradient(159deg,#103453,#05162b 50%,#071b31);border:1px solid #467696;border-radius:18px;overflow:auto;overscroll-behavior:contain;box-shadow:0 18px 80px #000b;font-variant-numeric:tabular-nums;text-align:left}
dialog.wg501::backdrop{background:#010814d9}
dialog.wg501 .wg501-bar{display:flex;align-items:center;gap:10px;position:sticky;top:0;z-index:3;padding:11px 13px;background:#081f37;border-bottom:1px solid #335579}
dialog.wg501 .wg501-info{flex:1;min-width:0;display:grid;text-align:left;gap:4px;overflow-wrap:anywhere}
dialog.wg501 .wg501-info b{font-size:16px;color:#ffde8d;line-height:1.2}
dialog.wg501 small{font-size:13px;line-height:1.4;color:#cee2f5}
dialog.wg501 .wg501-pane{padding:12px;display:grid;gap:11px}
dialog.wg501 .wg501-rows{display:grid;gap:9px;grid-template-columns:repeat(auto-fit,minmax(min(265px,100%),1fr))}
dialog.wg501 .wg501-row{justify-content:space-between;padding:13px;gap:6px}
dialog.wg501 .wg501-head{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;font-size:14px;line-height:1.25}
dialog.wg501 .wg501-head strong{color:#ffdc8d}
dialog.wg501 .wg501-mat{background:radial-gradient(ellipse at center,#116e68,#093b46 68%,#052532);border:1px solid #818c80;box-shadow:inset 0 0 14px #00151d8a;display:grid;gap:9px;border-radius:19px;text-align:center;justify-items:center;padding:13px 7px}
dialog.wg501 .wg501-mat b{color:#ffdf88;font-size:17px}
dialog.wg501 .wg501-seat{min-width:0;display:flex;flex-direction:column;gap:7px;padding:12px 10px;background:#102c4a;border:1px solid #36587b;box-shadow:inset 0 1px 0 #4d739333;border-radius:14px}
dialog.wg501 .wg501-seat.wg501-turn{background:linear-gradient(135deg,#104953,#102e4d);border-color:#68e2d1}
dialog.wg501 .wg501-cards{display:flex;flex-flow:row wrap;align-items:center;justify-content:center;gap:4px;max-width:100%}
dialog.wg501 .wg501-cards>*{flex-shrink:0}
dialog.wg501 .wg501-joker{background:#f7fbfc;color:#a12444;display:inline-grid;place-content:center;width:24px;height:34px;border-radius:4px;font-size:18px}
dialog.wg501 .wg501-info b,dialog.wg501 .wg501-head b{overflow-wrap:anywhere}
dialog.wg501 .wg501-pages,dialog.wg501 .wg501-pairs{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:8px}
dialog.wg501 .wg501-pairs .wg501-cards{border:1px solid #599d96;border-radius:8px;padding:5px}
dialog.wg501 .wg501-message{font-size:15px;color:#d5e6f7;text-align:center;padding:16px 0}
@media(max-width:545px){dialog.wg501 .wg501-pane{gap:9px;padding:9px}dialog.wg501 .wg501-bar{padding:8px;gap:6px}dialog.wg501 .wg501-bar button{padding:9px 11px}dialog.wg501 .wg501-rows{gap:7px}dialog.wg501 .wg501-seat{padding:10px}}
"""
JS=r"""
/* Read-only shared WORLD tables v1 */
const worldGalleryCapabilities501=new Map();
function worldGalleryReady501(uid){
 const now=Date.now();
 for(const [key,entry] of worldGalleryCapabilities501)if(entry.until<=now)worldGalleryCapabilities501.delete(key);
 const cached=worldGalleryCapabilities501.get(uid);
 if(cached)return cached.promise;
 const promise=Promise.resolve()
  .then(()=>window.fb?.auth?.currentUser?.uid===uid&&window.fb.fx('fiveO',{scope:'world',action:'worldWatchReady'}))
  .then(r=>r?.worldWatchVersion===1&&Number.isFinite(r.serverNow))
  .catch(()=>false);
 worldGalleryCapabilities501.set(uid,{until:now+120000,promise});
 return promise;
}
function WorldGallery501({uid,family,variant}){
 const h=React.createElement, session=()=>{
  if(document.hidden||window.fb?.auth?.currentUser?.uid!==uid)return null;
  const grant=window.fb.viewerGrant;
  return isGodUser({uid})?{key:'r'+grant.generation,expires:grant.expiresAt,privileged:true}:{key:'p',privileged:false};
 };
 const [grant,renew]=React.useState(session);
 React.useLayoutEffect(()=>{
  const refresh=()=>renew(session());
  window.addEventListener('pokerten-access-changed',refresh);
  document.addEventListener('visibilitychange',refresh);
  const timer=grant?.privileged?setTimeout(refresh,Math.max(0,grant.expires-Date.now()+1)):null;
  return()=>{clearTimeout(timer);window.removeEventListener('pokerten-access-changed',refresh);document.removeEventListener('visibilitychange',refresh)};
 },[uid,grant?.expires]);
 if(!grant||session()?.key!==grant.key)return null;
 return h(WorldGalleryPanel501,{key:grant.key,uid,allowed:()=>session()?.key===grant.key,family,variant,privileged:grant.privileged});
}
function WorldGalleryPanel501({uid,family,variant,allowed,privileged}){
 const h=React.createElement;
 const [visible,open]=React.useState(false),[cursor,page]=React.useState(null),[selected,select]=React.useState(null);
 const [rows,list]=React.useState(null),[detail,display]=React.useState(null),[message,notify]=React.useState('');
 const [retry,again]=React.useState(0),modal=React.useRef(null),button=React.useRef(null),[supported,support]=React.useState(false);
 const title={poker:'Poker',mtt:'Tournaments',ofc:'Chinese Poker',durak:'Durak'}[family];
 const cash=family==='poker', cards=family==='ofc'||family==='durak';
 const fmt=n=>(Number(n)||0).toLocaleString('en-US',{maximumFractionDigits:2});
 const label=t=>cash||family==='mtt'?(t.game==='NLH'?'Texas Hold’em':t.game||title):title;
 const phase=t=>String(t.phase||'').replace(/[_-]+/g,' ').replace(/^./,c=>c.toUpperCase());
 const stakes=t=>[family==='mtt'&&t.tableNumber?'Table '+t.tableNumber:'',!cards&&t.bb>0?fmt(t.bb/2)+' / '+fmt(t.bb):'',cards&&t.variant?String(t.variant).replace(/^./,c=>c.toUpperCase()):'',family==='durak'&&t.deckSize?fmt(t.deckSize)+' cards':'',cards&&t.bb>0?(family==='ofc'?fmt(t.bb)+' / point':'Entry '+fmt(t.bb)):''].filter(Boolean).join(' · ');
 const close=()=>{select(null);display(null);list(null);page(null);notify('');open(false)};
 const navigate=(id,c)=>{select(id);display(null);notify('');if(c!==undefined){page(c);list(null)}if(modal.current)modal.current.scrollTop=0};
 React.useLayoutEffect(()=>{
  if(!visible)return;
  const d=modal.current, origin=button.current;
  if(!d?.showModal){close();return}
  d.showModal();
  const back=e=>{e.stopImmediatePropagation();close()};
  try{history.pushState({...history.state,ptGallery501:true},'');window.addEventListener('popstate',back,true)}catch{}
  return()=>{
   window.removeEventListener('popstate',back,true);
   if(d.open)d.close();
   if(history.state?.ptGallery501){
    const swallow=e=>e.stopImmediatePropagation();
    window.addEventListener('popstate',swallow,{capture:true,once:true});
    setTimeout(()=>window.removeEventListener('popstate',swallow,true),500);
    history.back();
   }
   if(origin?.isConnected)origin.focus({preventScroll:true});
  }
 },[visible]);
 React.useEffect(()=>{
  if(!allowed())return;
  let stale=false,timer;
  if(!visible){
   worldGalleryReady501(uid).then(ok=>{if(!stale&&allowed())support(ok)});
   return()=>{stale=true};
  }
  const load=async()=>{
   if(stale||!allowed())return;
   try{
    const req={scope:'world',family,...(selected?{action:'worldWatch',id:selected}:{action:'worldWatchList',...(cursor?{cursor}:{})})};
    const r=await window.fb.fx(privileged?'fiveOAdmin':'fiveO',req);
    if(stale||!allowed())return;
    if(r?.worldWatchVersion!==1||!Number.isFinite(r.serverNow))throw Error();
    if(selected){
     const t=r.table;
     if(!t||t.id!==selected||t.family!==family||t.observing!==true||t.privileged!==privileged||!Array.isArray(t.seats))throw Error();
     display(t);
    }else{
     if(!Array.isArray(r.tables)||r.tables.some(t=>typeof t.id!=='string'||t.family!==family||!Number.isInteger(t.seats)))throw Error();
     list({tables:r.tables,cursor:r.cursor||null});
    }
    notify('');
    if(visible)timer=setTimeout(load,selected?2200:12000);
   }catch(e){
    if(stale||!allowed())return;
    display(null);list(null);
    if(e?.code==='functions/permission-denied'&&privileged){
     window.dispatchEvent(new Event('pokerten-access-denied'));
    }
    if(visible)notify(selected?'This table is unavailable.':'Could not refresh the list.');
   }
  };
  load();
  return()=>{stale=true;clearTimeout(timer)};
 },[visible,selected,cursor,retry]);
 if(!supported||!allowed()||typeof window.HTMLDialogElement?.prototype?.showModal!=='function')return null;
 const btn=(txt,func,props={})=>h('button',{type:'button',onClick:func,...props},txt);
 const icon=n=>h('i',{className:'fa-solid fa-'+n,'aria-hidden':true});
 const face=(c,k,large)=>{
  const hidden=!c, size=large?'sm':'xs';
  if(!hidden&&c.r===0)return h('span',{key:k,className:'wg501-joker','aria-label':'Joker'},'★');
  const card=!hidden?{suit:c.s,val:({11:'J',12:'Q',13:'K',14:'A'})[c.r]||String(c.r)}:null;
  return h(PCard,{key:k,card,hidden,size});
 };
 const strip=(values,name,large=false)=>!Array.isArray(values)||!values.length?null:h('div',{className:'wg501-cards','aria-label':name},values.map((c,i)=>face(c,i,large)));
 function seat(t,p){
  const active=t.turn===p.index,ofc=family==='ofc';
  const privateCards=privileged||(!cards&&p.revealed===true)?p.cards:[];
  const tags=[p.fold?'Folded':p.waiting?'Waiting':p.won?'Won '+fmt(p.won):active?'Playing':p.out?'Out':'',['Check','Raise','Call'].includes(p.label)?p.label:'',t.button===p.index?'Dealer':'',
   t.attacker===p.index?'Attack':'',t.defender===p.index?'Defence':'',p.bet>0?'Bet '+fmt(p.bet):'',
   cards&&p.cardCount>0?fmt(p.cardCount)+' in hand':''].filter(Boolean);
  return h('section',{className:'wg501-seat'+(active?' wg501-turn':''),key:p.index},
    h('div',{className:'wg501-head'},h('b',null,'Seat '+(p.index+1)),Number.isFinite(p.stack)&&h('strong',null,fmt(p.stack))),
    tags.length>0&&h('small',null,tags.join(' · ')),
    ofc&&strip(p.top,'Top row'),ofc&&strip(p.mid,'Middle row'),ofc&&strip(p.bot,'Bottom row'),
    strip(privateCards?.length?privateCards:!cards?Array(Math.min(7,Math.max(0,p.cardCount|0))).fill(null):[],p.revealed?'Showdown':'Hand'));
 }
 function table(t){
  return h(React.Fragment,null,
    h('div',{className:'wg501-mat'},
      h('small',null,[phase(t),t.round?'Hand '+fmt(t.round):'',stakes(t)].filter(Boolean).join(' · ')),
      (!cards||t.pot>0)&&h('b',null,'Pot '+fmt(t.pot)),!cards&&strip(t.board,'Community cards',true),
      family==='durak'&&h(React.Fragment,null,h('div',{className:'wg501-pairs'},h('small',null,'Stock '+fmt(t.stock)+' · Trump '+(t.trumpSuit||'')),strip(t.trump?[t.trump]:[],'Trump')),
       h('div',{className:'wg501-pairs'},(t.pairs||[]).map(({a,d},i)=>h('div',{key:i},strip(d?[a,d]:[a],'Attack and defence',true)))))),
    h('div',{className:'wg501-rows'},t.seats.map(p=>seat(t,p))));
 }
 function gallery(){
  const all=rows?.tables||[],tables=cash&&variant!=='All'?all.filter(t=>t.game===variant):all;
  return h(React.Fragment,null,
   tables.length?h('div',{className:'wg501-rows'},tables.map(t=>h('button',{key:t.id,type:'button',className:'wg501-row',onClick:()=>navigate(t.id)},
    h('span',{className:'wg501-info'},h('b',null,[label(t),stakes(t)].filter(Boolean).join(' · ')),h('small',null,[phase(t),fmt(t.seats)+' seated',t.round?'Hand '+fmt(t.round):''].filter(Boolean).join(' · '))),
    h('span',{className:'wg501-live'},'Watch ',icon('chevron-right'))))):h('p',{className:'wg501-message'},rows?'No live tables on this page.':'Loading tables…'),
   (!!rows?.cursor||!!cursor)&&h('div',{className:'wg501-pages'},!!cursor&&btn('First page',()=>navigate(null,null)),!!rows?.cursor&&btn('More tables',()=>navigate(null,rows.cursor))));
 }
 return h(React.Fragment,null,
  btn([h('i',{key:'i',className:'fa-solid fa-eye','aria-hidden':true}),'Watch'],()=>open(true),{ref:button,className:'wg501-open','aria-haspopup':'dialog'}),
  visible&&ReactDOM.createPortal(h('dialog',{ref:modal,className:'wg501',dir:'ltr','aria-label':title+' · Watch',onCancel:e=>{e.preventDefault();close()}},
   h('header',{className:'wg501-bar'},selected&&btn(icon('chevron-left'),()=>navigate(null),{'aria-label':'Back to live tables'}),
    h('div',{className:'wg501-info'},h('b',null,detail?label(detail):title),h('small',null,selected?'Watching · Read only':'Live tables')),
    btn(icon('xmark'),close,{'aria-label':'Close viewer'})),
   h('div',{className:'wg501-pane'},
    message?h(React.Fragment,null,h('p',{className:'wg501-message',role:'status'},message),btn('Refresh',()=>{notify('');again(n=>n+1)})):
    selected?detail?table(detail):h('p',{className:'wg501-message',role:'status'},'Opening table…'):gallery())),document.getElementById('root')));
}
"""

def patch(text):
    if MARK in text:
        if any(text.count(item)!=1 for item in (MARK,MOUNT,CSS)):
            raise ValueError('Incomplete gallery')
        return text
    if any(text.count(item)!=1 for item in (ANCHOR,AFTER,'</head>')):
        raise ValueError('Unexpected WORLD lobby source')
    return text.replace('</head>','<style id="wg501">'+CSS+'</style></head>').replace(ANCHOR,JS+'\n'+ANCHOR).replace(AFTER,AFTER+'\n'+MOUNT)

if __name__=='__main__':
    for f in sys.argv[1:]:
        name=Path(f)
        name.write_text(patch(name.read_text()))
