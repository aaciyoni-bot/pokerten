"""Replace only the legacy WORLD Durak/OFC seat handshake and idle copy."""

_AUTO = """ // The seat is already funded. Legacy servers expect this versioned signal
 // again after showdown or when the previous 60-second readiness expires.
 // Keep one review deadline across polls and simultaneous opponent updates.
 const legacyReview=!!t.results&&!t.handId&&!t.results.handId;
 const reviewKey=reviewing?JSON.stringify([seatId,...players.map(p=>[p.id,...['top','mid','bot'].flatMap(k=>(p[k]||[]).map(c=>c.id))])] ):null;
 React.useEffect(()=>{
  if(!idle||!me||!seatId||!t.ready||!(me.stack>=(durak?t.buyIn||1:1))||me.sitOut||me.sittingOut||(t.results&&!legacyReview)){
   readyAttempt.current=null;
   return;
  }
  const key=JSON.stringify([uid,seatId,me.id,legacyReview]);
  const start=Date.now();
  if(readyAttempt.current?.key!==key){
   readyAttempt.current={key,due:start+(legacyReview?5200:250),attempts:0};
  }
  const pending=readyAttempt.current;
  if(me.ready){
   pending.attempts=0;
   pending.due=start;
   return;
  }
  if(paused||busy)return;
  let timer;
  const arm=(at)=>{
   clearTimeout(timer);
   if(document.hidden)return;
   timer=setTimeout(()=>{
    if(document.hidden||readyAttempt.current!==pending)return;
    // Recheck only after a fresh snapshot or busy transition. A dropped
    // request must not permanently block this seat on the same version.
    pending.due=Date.now()+Math.min(15000,1500*2**Math.min(4,pending.attempts++));
    send('table',{seatId,action:'ready',version:t.version});
   },Math.max(0,pending.due-at));
  };
  const visibility=()=>arm(Date.now());
  arm(start);
  document.addEventListener?.('visibilitychange',visibility);
  return()=>{clearTimeout(timer);document.removeEventListener?.('visibilitychange',visibility)};
 },[uid,seatId,t,t.version,idle,legacyReview,me?.id,me?.ready,me?.stack,me?.sitOut,me?.sittingOut,!!t.ready,busy,paused]);
"""

def apply(s: str) -> str:
    marker='function WorldCardRoom491('
    assert s.count(marker)==1, 'Missing WORLD card room'
    head, room=s.split(marker)
    before,tail=room.split(' // Older tables require the same READY command again after each showdown.',1)
    assert before.count(',uid,canInspect}){')==1
    before=before.replace(',uid,canInspect}){',',uid,canInspect,paused=false}){')
    after=tail[tail.index(' React.useEffect(()=>{choose(null);setPlaces({})},[seatId,t.handId,t.version]);'):]
    stop=after.index('\n}\n')
    room,rest=after[:stop],after[stop:]
    for old,new in [
      ("idle?(p.ready?'Ready':'Joining')", "idle?'Seated'"),
      ("idle&&t.results&&!t.ready?'Not enough chips · Leave to buy in':reviewing?(me.ready?'Waiting for another ready player…':'Hand complete'):idle?(me.ready?'Waiting for another ready player…':'Preparing your seat…')",
       "idle?(!t.ready?'Not enough chips · Leave to buy in':opponents.some(p=>p.stack>=(durak?t.buyIn||1:1))?(t.results?'Next hand starts automatically':'Dealing automatically…'):'Waiting for another player…')"),
      ("idle?((!t.results||legacyReview&&!!notice)&&!me.ready&&button('READY',()=>action('ready'),!t.ready,true)):turn&&","turn&&")]:
        assert room.count(old)==1, 'Unexpected WORLD card-room controls'
        room=room.replace(old,new)
    return head+marker+before+_AUTO+room+rest
