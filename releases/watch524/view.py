"""WORLD poker viewer. No role information or private cards enter a public table."""
HOOK = r"""
function useWorldView524({uid,id,seatId,tour,event523,enabled,watching524,t,variant,paused,closing}){
 const [request,toggle]=React.useState(null),[data,save]=React.useState(null);
 const [fault,fail]=React.useState(null),[,update]=React.useReducer(n=>n+1,0);
 const guard=()=>{
  const g=window.fb?.viewerGrant;
  return enabled&&!document.hidden&&!paused&&isGodUser({uid})&&Number.isSafeInteger(g.generation)?
   JSON.stringify([uid,g.email,g.generation,id,seatId,watching524,tour,event523,variant]):null;
 };
 const permission=guard(),pressed=!!permission&&request===permission;
 const version=t.version, live=!!(pressed&&!closing&&version&&['Preflop','Flop','Turn','River'].includes(t.phase));
 const stamp=live?JSON.stringify([permission,version,t.phase,t.board,t.seats.map(p=>[p.index,!!p.waiting,!!p.fold])]):null;
 React.useLayoutEffect(()=>{
  let timer;
  function changed(){
   const fresh=guard();
   clearTimeout(timer);
   if(fresh!==permission||!fresh){save(null);toggle(null);fail(null)}
   if(fresh)timer=setTimeout(changed,Math.max(1,window.fb.viewerGrant.expiresAt-Date.now()+1));
   update();
  }
  changed();
  window.addEventListener('pokerten-access-changed',changed);
  document.addEventListener('visibilitychange',changed);
  return()=>{clearTimeout(timer);window.removeEventListener('pokerten-access-changed',changed);document.removeEventListener('visibilitychange',changed)};
 },[permission,uid,id,seatId,tour,event523,variant,watching524,enabled,paused]);
 React.useLayoutEffect(()=>{
  save(null);fail(null);
  if(!stamp)return;
  let ended=false,timer,expiry;
  const active=()=>!ended&&guard()===permission;
  const read=async()=>{
   if(!active())return;
   try{
    const route=watching524?{roomId:id}:tour?{tournament:true}:{seatId};
    const r=await window.fb.fx('pkWorld',{op:'pokerView524',version,...route});
    if(!active())return;
    const valid=c=>Number.isInteger(c?.r)&&c.r>=2&&c.r<=14&&['♠','♥','♦','♣'].includes(c.s);
    const eq=(c,q)=>c&&q&&c.r===q.r&&c.s===q.s;
    if(r?.viewVersion!==1||r.version!==version||r.finalBoard?.length!==5||
       !Array.isArray(r.finalBoard)||!r.finalBoard.every(valid)||!Array.isArray(r.board)||
       r.board.length!==t.board.length||!r.board.every((c,i)=>eq(c,t.board[i])&&eq(c,r.finalBoard[i]))||
       !Array.isArray(r.hands)||r.hands.length>t.seats.length)throw Error();
    const hands=new Map(),seen=new Set(r.finalBoard.map(c=>c.r+c.s));
    for(const h of r.hands){
     const p=t.seats.find(x=>x.index===h?.index);
     if(!p||p.waiting||hands.has(p.index)||!Array.isArray(h.cards)||
       h.cards.length!==(variant==='NLH'?2:+variant.slice(-1))||!h.cards.every(valid))throw Error();
     for(const c of h.cards){if(seen.has(c.r+c.s))throw Error();seen.add(c.r+c.s)}
     hands.set(p.index,{cards:h.cards,automated:h.automated===true});
    }
    if(new Set(r.finalBoard.map(c=>c.r+c.s)).size!==5||!hands.size||
       t.seats.some(p=>!p.waiting&&!p.fold&&!p.sitOut&&!hands.has(p.index)))throw Error();
    clearTimeout(expiry);fail(null);save({stamp,hands,board:r.finalBoard});
    expiry=setTimeout(()=>{if(active())save(null)},6000);
    timer=setTimeout(read,4300);
   }catch(e){
    if(!active())return;
    save(null);
    if(['functions/permission-denied','functions/unauthenticated'].includes(e?.code)){
     toggle(null);window.dispatchEvent(new Event('pokerten-access-denied'));return;
    }
    fail(stamp);timer=setTimeout(read,2600);
   }
  };
  read();
  return()=>{ended=true;clearTimeout(timer);clearTimeout(expiry)};
 },[stamp]);
 const packet=stamp&&data?.stamp===stamp?data:null;
 const control=permission&&ptView506(()=>{
   if(!guard()||permission!==guard())return;
   save(null);fail(null);toggle(pressed?null:permission);
 },pressed,pressed?'GOD view on':'Enable GOD view',{className:'pt-view524','aria-busy':!!stamp&&!packet});
 const unavailable=permission&&pressed&&fault&&fault===stamp;
 return {packet,control,unavailable};
}
"""
def apply(html):
    prefix,part=html.split('function WorldClubFelt({')
    part,suffix=part.split('// Integrated into the same React tree and account session as WORLD and the club lobby.')
    def change(before,after):
        nonlocal part
        if part.count(before)!=1: raise ValueError(before)
        part=part.replace(before,after)
    change('event523,spectator524}){','event523,spectator524,canView524}){')
    change(' const godView=false,godFutureVisible=false,godFinalLeaders={uids:[],score:0},eligibleBot=null,discHide=null;',"""
 const admin524=useWorldView524({uid,id,seatId,tour,event523,enabled:canView524===true,watching524,t,variant,paused,closing:!!closing523?.view});
 const godView=!!admin524.packet, tableViewerIsGod=godView&&isGodUser({uid});
 const godRunout=godView?admin524.packet.board.map(card):[];
 const godHands=React.useMemo(()=>Object.fromEntries(list.map(p=>[p.uid,admin524.packet?.hands.get(p.index)?.cards.map(card)||[]])),[admin524.packet]);
 const godFinalLeaders=React.useMemo(()=>godView?pokerFinalHandLeaders(players,godRunout,tableVariant,gs.phase,godHands):{uids:[],score:null},[admin524.packet]);
 const godFutureVisible=godView&&godRunout.length===5&&gs.board.length<5,eligibleBot=null,discHide=null;
 const control524=admin524.control;
 const warning524=admin524.unavailable&&h('div',{role:'status',className:'watch-warn524'},ptL518.t('This table is unavailable.'));
""")
    change("h('bdi',{className:'watch-sub524'", "control524||h('bdi',{className:'watch-sub524'")
    change("field(),spectator524.dock","warning524,field(),spectator524.dock")
    change("h('strong',null,'WORLD')),","control524||h('strong',null,'WORLD')),warning524,")
    change("className:'poker-room is-spectating world-club watch-felt524',","className:'poker-room is-spectating world-club watch-felt524'+(godView?' is-god-view':''),")
    change("relative is-seated world-club',","relative is-seated world-club'+(godView?' is-god-view':''),")
    part=part.replace("p.isBot === true","admin524.packet?.hands.get(p.index)?.automated===true")
    change("}, godView && React.createElement('span', {","}, godView && admin524.packet.hands.has(p.index) && React.createElement('span', {")
    return prefix+HOOK+"function WorldClubFelt({"+part+'// Integrated into the same React tree and account session as WORLD and the club lobby.'+suffix
