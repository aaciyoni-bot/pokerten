"""Deal the first paid game after two Durak players choose a seat."""
HOOK = """// The club ledger charges Durak once per game at start. A rematch
// requires a new purchase. An empty table reused after showdown keeps
// its old status, but every freshly joined seat has inHand === false.
function useDurakOpening500(table,user,game,offline) {
  const t=table||{},uid=user.uid,me=t.players?.[uid];
  const seats=Object.values(t.players||{}).filter(p=>p&&!p.left&&p.status!=='left').sort((a,b)=>a.seatIndex-b.seatIndex);
  const ordinary=t.type==='durak'&&!t.tournamentId&&!t.tournament;
  const fresh=ordinary&&t.status==='showdown'&&seats.length>0&&seats.every(p=>p.inHand===false);
  const opening=t.status==='setup'||(fresh&&!!me&&!me.left);
  const active=ordinary&&opening&&!t.closeRequested&&!t.archived&&t.settings?.buyIn>0&&
    seats.length>=2&&seats.includes(me)&&seats.every(p=>!p.inHand&&!p.sitOut&&!p.leaveReq&&p.status!=='sitout');
  const key=active?JSON.stringify([t.id,uid,t.handN,t.status,t.showdownAt,seats.map(p=>[p.uid,p.seatIndex])]):null;
  const sent=useRef(null),latest=useRef(null);
  const [failed,setFailed]=useState(null);
  React.useLayoutEffect(()=>{
    latest.current={key,game};
    return()=>{latest.current=null;};
  });
  useEffect(()=>{
    sent.current=null;
    setFailed(null);
  },[key]);
  const delay=80+seats.indexOf(me)*450;
  useEffect(()=>{
    if(!key||offline||game.busy||game.error||sent.current===key)return;
    let timer;
    const visible=()=>document.visibilityState!=='hidden'&&navigator.onLine!==false;
    const arm=()=>{
      clearTimeout(timer);
      if(!visible())return;
      // Stagger fallback callers. Only the server can start or charge
      // a game, under its existing club, phase and balance checks.
      const review=fresh?Math.min(5000,Math.max(0,Number(t.showdownAt||0)+5000-Date.now())):0;
      timer=setTimeout(async()=>{
        const live=latest.current;
        if(!visible()||!live||live.key!==key||live.game.busy||live.game.error||
           sent.current===key||window.fb.auth?.currentUser?.uid!==uid)return;
        sent.current=key;
        const ok=await live.game.run('start',{seq:live.game.table.seq,handN:live.game.table.handN});
        if(!ok&&latest.current?.key===key)setFailed(key);
      },review+delay);
    };
    arm();
    document.addEventListener('visibilitychange',arm);
    return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',arm);};
  },[key,uid,game.busy,game.error,offline,fresh,t.showdownAt,delay]);
  return {opening,retry:!!key&&failed===key};
}
"""

def apply(s: str) -> str:
    def swap(a,b):
        nonlocal s
        if s.count(a)!=1:
            raise ValueError("Unexpected club card source: "+a[:50])
        s=s.replace(a,b,1)
    start='function DurakTable({tableDocId,user,clubSettings,onLeave,showToast}) {'
    swap(start,HOOK+start)
    swap("    catch(e){showToast(e.message||'The action failed. Please try again.','error');return false;}",
         """    catch(e){
      if(op==='start'&&current.current?.type==='durak'&&/game already running/i.test(e.message||''))return true;
      showToast(e.message||'The action failed. Please try again.','error');return false;
    }""")
    anchor="  useEffect(()=>setResHide(!isSeated),[T.status,isSeated]);"
    swap(anchor,"  const {opening,retry}=useDurakOpening500(tableState,user,game,dOffline);\n"+anchor)
    swap("  const openingStatus = T.closeRequested ? 'Table closing' : list.length>=2 ? 'Ready to start' : 'Waiting for players';",
         """  const tournament=!!(T.tournamentId||T.tournament);
  const openingStatus = T.closeRequested||T.archived ? 'Table closing' : retry ? 'Could not start' :
    list.length<2 ? (tournament?'Waiting for players':'Starts with two players') : tournament?'Ready to start':'Starting game…';""")
    swap("(T.status==='setup'||resHide&&T.status==='showdown')", "(opening||resHide&&T.status==='showdown')")
    swap("T.status==='setup'?openingStatus:", "opening?openingStatus:")
    swap("T.status === 'showdown' && resHide && React.createElement('button'", "!opening && T.status === 'showdown' && resHide && React.createElement('button'")
    swap("T.status === 'showdown' && res && !resHide && React.createElement", "!opening && T.status === 'showdown' && res && !resHide && React.createElement")
    swap("(T.status==='setup'||!isSeated)&&h('div',{className:'durak-observer-dock'}", "(opening||!isSeated)&&h('div',{className:'durak-observer-dock'}")
    swap("T.status==='setup'&&(isHost||isSuperAdmin||isSeated)&&list.length>=2&&!T.closeRequested&&h('button',{type:'button',className:'card-game-primary',onClick:startGame,disabled:game.busy},'Start game')",
         """(retry||tournament&&T.status==='setup'&&(isHost||isSuperAdmin||isSeated)&&list.length>=2&&!T.closeRequested)&&
      h('button',{type:'button',className:'card-game-primary',onClick:startGame,disabled:game.busy},retry?'Retry · '+formatMoney(setts.buyIn):'Start game')""")
    return s
