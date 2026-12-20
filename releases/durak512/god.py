"""Apply the Durak viewer lifecycle patch to each reviewed 511 index."""
HELPERS = r"""
// Retries are restricted to a single read on the active revision. The
// controller is never shared with actions, account state or another table.
function durakRead512(allowed,read,accept,close) {
 let stale=false,timer;
 const current=()=>!stale&&allowed();
 async function run(attempt){
  if(!current())return;
  try{
   const result=await read();
   if(!current()||accept(result))return;
  }catch(error){
   if(!current())return;
   const code=String(error?.code||'').split('/').pop();
   if(!['failed-precondition','aborted','unavailable','deadline-exceeded','internal','unknown'].includes(code)){
    close();return;
   }
  }
  if(current()&&attempt<2)timer=setTimeout(()=>run(attempt+1),attempt?1350:450);
 }
 run(0);
 return()=>{stale=true;clearTimeout(timer)};
}
// Only public counts are painted while waiting. Never reuse any card from a
// previous revision, even when the number of cards in the hand is unchanged.
function durakSync512(world){
 return React.createElement('div',{className:'pt512-sync','aria-hidden':true,
  style:world?{width:'100%',height:'100%'}:{width:'2rem',height:'2.85rem'}});
}
"""

STYLE = """<style id="pt512-sync">
#root .pt512-sync{display:block;flex:none;box-sizing:border-box;border-radius:5px;
 border:1px solid #e9e3d4;background:linear-gradient(150deg,#fffcf3,#eae3d4);
 box-shadow:0 1px #ab9e87,0 2px 4px #03102380}
#root .pt512-sync:before{content:"";display:block;width:23%;height:24%;margin:10%;
 border-radius:2px;background:#9a93875c}
</style>
"""

def transform(s):
    def swap(old,new,n=1):
        nonlocal s
        if s.count(old)!=n:raise ValueError('Durak viewer input mismatch '+old[:70])
        s=s.replace(old,new)
    swap('</head>',STYLE+'</head>')
    anchor='function CardOversight497({uid,seatId,t}){'
    swap(anchor,HELPERS+anchor)
    # Scope the pending strip to the same authorized, active WORLD seat.
    swap("  return JSON.stringify([uid,g.email,g.generation,seatId,t.game]);",
         "  return JSON.stringify([uid,g.email,g.generation,seatId,t.game,t.pool,t.id]);")
    a=s.index(' const key=JSON.stringify([scope,t.handId,t.version]);',s.index(anchor))
    b=s.index(' const strip=(name,xs,id)=>',a)
    swap(s[a:b],""" const key=JSON.stringify([scope,t.handId,t.version]);
 React.useEffect(()=>{
  let timer;
  const revoke=()=>{
   clearTimeout(timer);
   const permitted=eligibility();
   if(!scope||permitted!==scope){show(null);opt(null)}
   if(permitted)timer=setTimeout(revoke,Math.max(1,window.fb.viewerGrant.expiresAt-Date.now()+1));
   refresh(v=>v+1);
  };
  window.addEventListener('pokerten-access-changed',revoke);
  document.addEventListener('visibilitychange',revoke);
  const stop=window.fb.onIdTokenChanged?.(window.fb.auth,revoke);
  revoke();
  return ()=>{clearTimeout(timer);window.removeEventListener('pokerten-access-changed',revoke);document.removeEventListener('visibilitychange',revoke);if(typeof stop==='function')stop()};
 },[scope,uid,seatId,t.game,t.pool,t.id]);
 React.useEffect(()=>{
  show(null);
  if(!enabled||!t.handId||!t.version)return;
  return durakRead512(()=>eligibility()===scope,
   ()=>window.fb.fx('pkWorld',{op:'cardPeek',seatId,handId:t.handId,version:t.version}),
   data=>{
    if(data?.seatId!==seatId||data.handId!==t.handId||data.version!==t.version||data.game!==t.game||
      !Array.isArray(data.players)||!Array.isArray(data.deck))return false;
    show({key,data});return true;
   },()=>{show(null);opt(null)});
 },[enabled,key]);
 if(!grant)return null;
 const view=enabled&&snapshot?.key===key?snapshot.data:null;
 const pending=enabled&&!view&&!!t.handId&&!!t.version;
 const blank=n=>Array.from({length:Math.min(52,Math.max(0,n||0))},()=>null);
 const preview=view||(pending?{players:t.players.filter(p=>!p.me).map(p=>({id:p.id,cards:blank(p.cardCount)})),deck:blank(t.stock)}:null);
""")
    swap("h('span',{className:'w491-card',key:i},h(Card495,{c}))", "h('span',{className:'w491-card',key:i},pending?durakSync512(true):h(Card495,{c}))")
    swap("enabled,'Toggle GOD view',{className:'w491-action pt497-eye'}", "enabled,'Toggle GOD view',{className:'w491-action pt497-eye','aria-busy':pending}")
    swap("""  view&&h('aside',{className:'pt497-watch','aria-label':'GOD MODE · current hand'},
   ...view.players.flatMap(p=>{""", """  preview&&h('aside',{className:'pt497-watch','aria-label':'GOD MODE · current hand','aria-busy':pending},
   ...preview.players.flatMap(p=>{""")
    swap("strip('Stock · '+view.deck.length,view.deck,'stock')","strip('Stock · '+preview.deck.length,preview.deck,'stock')")
    # A successful, in-scope renewal need only move the expiry deadline.
    # Keep the original OFC reset behavior.
    swap("  const [viewerEpoch509,bumpViewer509]=useState(0);","""  const [viewerEpoch509,bumpViewer509]=useState(0);
  const durakViewer512=publicState?.type==='durak';""")
    swap("""    window.addEventListener('pokerten-access-changed',reset);
    document.addEventListener('visibilitychange',reset);
    const until=window.fb?.viewerGrant?.expiresAt;
    const timer=Number.isFinite(until)&&until>Date.now()?setTimeout(reset,until-Date.now()+1):null;
    return()=>{clearTimeout(timer);window.removeEventListener('pokerten-access-changed',reset);document.removeEventListener('visibilitychange',reset)};
  },[wantPeek,peekGeneration,user.uid,tableDocId,viewerEpoch509]);""","""    let timer;
    const arm=()=>{
      clearTimeout(timer);
      const until=window.fb?.viewerGrant?.expiresAt;
      if(Number.isFinite(until)&&until>Date.now())timer=setTimeout(reset,until-Date.now()+1);
    };
    const refresh=()=>{
      if(durakViewer512 && !document.hidden && isGodUser(user) && peekEmail &&
        window.fb.auth.currentUser.email===peekEmail && window.fb.viewerGrant.generation===peekGeneration)arm();
      else reset();
    };
    window.addEventListener('pokerten-access-changed',refresh);
    document.addEventListener('visibilitychange',reset);
    arm();
    return()=>{clearTimeout(timer);window.removeEventListener('pokerten-access-changed',refresh);document.removeEventListener('visibilitychange',reset)};
  },[wantPeek,peekGeneration,user.uid,tableDocId,viewerEpoch509,durakViewer512,peekEmail]);""")
    swap('function useCardGame(tableDocId,user,showToast,onLeave,wantPeek=false){',
         'function useCardGame(tableDocId,user,showToast,onLeave,wantPeek=false,setDurakViewer512){')
    swap('const game=useCardGame(tableDocId,user,showToast,onLeave,godViewRequested);',
         'const game=useCardGame(tableDocId,user,showToast,onLeave,godViewRequested,setGodView);')
    a="    window.fb.fx('pkCardPeek',{tableId:tableDocId,seq,handN}).then(data=>{"
    swap(a,"""    if(durakViewer512)return durakRead512(
      ()=>!document.hidden && isGodUser(user) && window.fb.auth.currentUser.email===peekEmail &&
        window.fb.viewerGrant.generation===peekGeneration && current.current?.id===tableDocId &&
        current.current.seq===seq && current.current.handN===handN,
      ()=>window.fb.fx('pkCardPeek',{tableId:tableDocId,seq,handN}),
      data=>{
        if(data?.seq!==seq || data.handN!==handN || (data.tableId!=null&&data.tableId!==tableDocId) ||
           !data.players || !Array.isArray(data.deck) || !Array.isArray(data.pairs))return false;
        setPeek({tableId:tableDocId,uid:user.uid,email:peekEmail,generation:peekGeneration,data});return true;
      },()=>{setPeek(null);setDurakViewer512?.(false)});
"""+a)
    swap("  },[viewerEpoch509,peekEmail,peekGeneration,publicState?.id,publicState?.seq,publicState?.handN,tableDocId,user.uid]);",
         "  },[viewerEpoch509,peekEmail,peekGeneration,publicState?.id,publicState?.seq,publicState?.handN,tableDocId,user.uid,durakViewer512]);")
    swap('isGod&&ptView506(()=>setGodView(!godViewRequested),godView),',
         "isGod&&ptView506(()=>setGodView(!godViewRequested),godViewRequested,'Toggle GOD view',{'aria-busy':godViewRequested&&!godView}),")
    swap("    const showAll = godView && !isMe;", """    const showAll = godView && !isMe;
    const syncing512 = !isMe && isGod && godViewRequested && !godView && !document.hidden;""")
    swap("(showAll ? p.cards : p.cards.slice(0, 6)).map((c, ci)", "(showAll||syncing512 ? p.cards : p.cards.slice(0, 6)).map((c, ci)",2)
    swap('    }, React.createElement(PCard, {\n      card: c,\n      hidden: !showAll,', '    }, syncing512?durakSync512(false):React.createElement(PCard, {\n      card: c,\n      hidden: !showAll,',2)
    swap("godView && T.status === 'playing' && T.deck.length > 0 && React.createElement('details',{className:'card-game-god-stock'},",
         "isGod && godViewRequested && !document.hidden && T.status === 'playing' && T.deck.length > 0 && React.createElement('details',{className:'card-game-god-stock','aria-busy':!godView,key:T.handN},")
    swap("title:'Draw '+(i+1)},React.createElement(PCard,{card,size:'sm'})",
         "title:'Draw '+(i+1)},godView?React.createElement(PCard,{card,size:'sm'}):durakSync512(false)")
    return s
