"""Close a betting round visually before the first reveal or prize animation."""
import re

TRANSFER=r"""
// Only a pair of observed snapshots of the same deal can create a transfer.
// A single server commit can clear the bets, pay several pots and remove a
// tournament seat. Compare values in cents, undoing awards for display only.
function closingChips523(previous,current,positions) {
  const g=previous.gameState, next=current.gameState;
  const showdown=next.phase==='showdown';
  if(!['preflop','flop','turn','river'].includes(g.phase) || g.allInReveal ||
     next.earlyWin || !['preflop','discard','flop','turn','river','showdown'].includes(next.phase) ||
     (g.phase===next.phase && !next.allInReveal) ||
     (Number.isFinite(g.__seq)&&Number.isFinite(next.__seq)&&next.__seq<g.__seq))return null;
  const cents=n=>Number.isFinite(n)&&n>=0?Math.round(n*100):NaN;
  const awards=new Map(),payments=new Map(),priorBets=[],incoming=[],rail=[];
  if(showdown){
    for(const a of next.lastAwards||[]){
      if(!a.uid||!Number.isSafeInteger(cents(a.amount)))return null;
      awards.set(a.uid,(awards.get(a.uid)||0)+cents(a.amount));
    }
    if(!awards.size && next.lastWinAmount>0){
      const single=Object.values(current.players||{}).filter(p=>p.name===next.lastWinners);
      if(single.length!==1)return null;
      awards.set(single[0].uid,cents(next.lastWinAmount));
    }
  }
  const seats=Object.entries(previous.players||{});
  const highest=Math.max(cents(g.highestBet||0),...seats.map(([,p])=>cents(p.bet||0)));
  const singleStep=Number.isSafeInteger(g.__seq)&&next.__seq===g.__seq+1;
  let oldPot=(g.pots||[]).reduce((n,p)=>n+cents(p.amount),0),paid=0;
  for(const [uid,before] of seats){
    const p=current.players?.[uid],from=positions[uid]?.pos||{left:'50%',top:'55%'};
    const stack=cents(before.stack),bet=cents(before.bet||0),win=awards.get(uid)||0;
    const owes=Math.min(stack,Math.max(0,highest-bet));
    const acting=g.activeTurnUid===uid;
    const removed=!p && showdown && current.tournamentId && acting &&
      before.status==='active' && stack>0 && stack===owes && !win &&
      (!next.resultSeats?.length||next.resultSeats.some(s=>s.uid===uid&&s.seatIndex===before.seatIndex));
    if(!p&&!removed)continue;
    if(p && ((p.uid && p.uid!==uid) || p.seatIndex!==before.seatIndex ||
       (before.seatStartedAt!=null && p.seatStartedAt!=null && p.seatStartedAt!==before.seatStartedAt)))continue;
    const after=removed?0:cents(p.stack);
    // A coalesced snapshot can already include a bet on the following street.
    // Leave that wager on the rail and move only the completed round's chips.
    const fresh=next.phase!==g.phase&&!showdown?cents(p?.bet||0):0;
    const delta=stack+win-after-fresh;
    const eligible=before.status==='active' && (removed || ['active','busted','out'].includes(p.status)) &&
      !before.left && !p?.left && Number.isSafeInteger(delta) && delta>0 && delta<=stack;
    // Only the matched part of an overbet enters the pot.
    const matched=Number.isFinite(delta)?Math.max(0,bet+Math.min(0,delta)):bet;
    if(matched>0){
      priorBets.push({uid,collect:true,amount:matched/100,from,id:'rack-'+uid});
      oldPot+=matched;
    }
    let visible=before.stack;
    if(eligible && (!singleStep || !g.activeTurnUid || (acting && delta===owes))){
      const amount=delta/100;
      incoming.push({uid,amount,from,collect:true,fromSeat:true,final:true,id:'paid-'+uid});
      paid+=delta;
      visible=(stack-delta)/100;
      if(acting&&delta===owes)payments.set(uid,{uid,name:before.name,street:g.phase,action:'call',amount,allIn:visible===0});
    }else if(delta<0 && matched<bet)visible=(stack+bet-matched)/100;
    rail.push({...before,stack:visible,bet:0});
  }
  // A check, an early win, or reopening a settled hand is not a payment.
  if(!incoming.length||!Number.isSafeInteger(oldPot))return null;
  const terminal=showdown||!!next.allInReveal;
  const fx=[...priorBets,...incoming];
  incoming[0].sound=true;
  return {fx,rail,payments,terminal,oldPot:oldPot/100,total:(oldPot+paid)/100,
    game:{...g,activeTurnUid:null,highestBet:0,turnStartedAt:0},street:next.phase};
}

function useClosingChips523(table,tableId,viewer,disabled,layout) {
  const memory=React.useRef(null);
  const [,refresh]=React.useReducer(x=>x+1,0);
  const game=table?.gameState;
  const passive=disabled || document.visibilityState==='hidden' || !game || table.id!==tableId ||
    (game.handN==null && table.handCount==null);
  const key=game&&JSON.stringify([tableId,viewer,game.handN,table.handCount]);
  const last=memory.current,matched=!passive&&last?.key===key;
  const running=matched&&last.batch;
  const keep=running&&(running.terminal?(game.phase==='showdown'||game.allInReveal):
     (game.phase===running.street&&!game.allInReveal));
  const batch=keep?running:matched&&last.table!==table?
    closingChips523(last.table,table,last.positions):null;
  const swept=!!(game?.allInReveal && (batch?.terminal || (matched && last.swept)));
  React.useLayoutEffect(()=>{
    memory.current=passive?null:{key,table,positions:layout.current.now,batch,swept};
  });
  React.useLayoutEffect(()=>{
    if(!batch)return;
    let frame=0,timer=0;
    const done=()=>{
      if(memory.current?.batch!==batch)return;
      memory.current.batch=null;
      refresh();
    };
    // Start from the first paint. Keep the packet at the pot for one beat.
    frame=requestAnimationFrame(()=>{timer=setTimeout(done,760)});
    return ()=>{cancelAnimationFrame(frame);clearTimeout(timer)};
  },[batch]);
  React.useLayoutEffect(()=>{
    const reset=()=>{memory.current=null;refresh()};
    document.addEventListener('visibilitychange',reset);
    return ()=>document.removeEventListener('visibilitychange',reset);
  },[]);
  return {batch,swept,hold:batch?.terminal?batch:null};
}
"""

def apply(html):
    def once(s,a,b):
        if s.count(a)!=1:raise ValueError((a[:84],s.count(a)))
        return s.replace(a,b,1)
    html=once(html,'const start=fx.collect ? fx.from : pokerVisualPoint', 'const start=fx.collect && !fx.fromSeat ? fx.from : pokerVisualPoint')
    html=once(html,"className:'pt-chip-transfer','data-direction':", """className:'pt-chip-transfer',
    'data-final-call':fx.final?'true':undefined,'data-uid':fx.uid,'data-amount':fx.amount,
    style:fx.final?{zIndex:135,opacity:1}:fx.collect?{zIndex:130}:undefined,'data-direction':""")
    html=once(html,'amount:fx.amount,unit,scale:.68,showLabel:false})));',"""amount:fx.amount,unit,scale:fx.final ? .98 : .68,showLabel:false}),
      fx.final&&React.createElement('span',{className:'pt-chip-sum',dir:'ltr',style:{
        position:'absolute',left:'50%',top:'100%',transform:'translateX(-50%)',marginTop:'2px',
        border:'1px solid #d6ad66',borderRadius:'6px',fontSize:'12px',lineHeight:'15px',
        color:'#fff2cd',backgroundColor:'#121927',boxShadow:'0 2px 5px #02051080'
      }},formatShort(fx.amount))));""")
    top=html.index('function PokerTable({')
    end=html.index('const DURAK_TIME = ',top)
    body=html[top:end]
    def change(a,b):
        nonlocal body
        body=once(body,a,b)
    change('  const reducedResultMotion = useReducedPokerMotion();','')
    change('  const tableVisualRef = useRef(null);',"""  const reducedResultMotion = useReducedPokerMotion();
  const {batch:chips523,swept:swept523,hold:hold523}=useClosingChips523(
    tableState,tableDocId,user.uid,headless||loading||!!tableError||reducedResultMotion,betLayoutRef);
  const tableVisualRef = useRef(null);""")
    change("if (same && !headless && document.visibilityState", "if (same && !hold523 && !swept523 && !L.swept523 && !headless && document.visibilityState")
    change("fx.push({uid,scope,id:++L.seq,from:was.pos","fx.push({uid,scope,street,id:++L.seq,from:was.pos")
    change("if (street!==L.street && pot>L.pot", "if (!chips523 && street!==L.street && pot>L.pot")
    change("L.prev=L.now; L.scope=scope;", "L.swept523=swept523; L.prev=L.now; L.scope=scope;")
    # Drive all decisions, timers, writes and private hand handling from the
    # original data. Only the felt and result presentation receive a short hold.
    change("  const resultPresentation = usePokerResultPresentation(tableDocId, awardGame, players, headless || reducedResultMotion);",
    """  const felt523=hold523?.game||gs;
  const timing523=usePokerResultPresentation(tableDocId,hold523?felt523:awardGame,players,headless||reducedResultMotion);
  const resultPresentation=hold523?{...timing523,winnerReady:false}:timing523;""")
    change('const awardsArrived = timelinePaid','const awardsArrived = !hold523 && timelinePaid')
    change('const list = (payout ? [...payout.rail] : Object.values(players)).sort(','''const list = (hold523?[...hold523.rail]:payout?[...payout.rail]:Object.values(players))
    .map(p=>swept523 && p.bet>0?{...p,bet:0}:p).sort(''')
    change("const resultPot = gs.phase === 'showdown' ?", "const resultPot = !hold523 && gs.phase === 'showdown' ?")
    change('const collectedPot = (gs.pots || []).reduce((s, p) => s + p.amount, 0);',
           '''const collectedPot = hold523 ? hold523.oldPot : (gs.pots || []).reduce((s, p) => s + p.amount, 0);''')
    change('const totalPot = round2(collectedPot + Object.values(players).reduce(', 'const totalPot = hold523 ? hold523.total : round2(collectedPot + Object.values(players).reduce(')
    change("const footerHand = liveGame.phase === 'showdown'", "const footerHand = !hold523 && liveGame.phase === 'showdown'")
    change('const heroHandStatus = isSeated &&', 'const heroHandStatus = !hold523 && isSeated &&')
    change('const lastAction = bettingActions.at(-1);','const lastAction = (hold523?.payments.size?[...hold523.payments.values()].at(-1):bettingActions.at(-1));')
    change('const decision = seatActions.get(p.uid);','const decision = (hold523?.payments.get(p.uid)||seatActions.get(p.uid));')
    # Do not replace the active game seen by the action dock or other effects.
    a=body.index("    'data-hand-phase': gs.phase,")
    b=body.index("    const now = {};",a)
    body=body[:a]+re.sub(r'\bgs\b','felt523',body[a:b])+body[b:]
    change("  }), betFx.filter(fx=>fx.scope===", """  }), chips523?.fx.map(fx=>React.createElement(ChipTransfer,{key:fx.id,fx,unit:chipUnit})),
  !hold523 && !swept523 && betFx.filter(fx=>(!chips523 || fx.street===gs.phase) && fx.scope===""")
    change("tournamentEnded ? ptL518.t('Tournament complete') : tourCoordinatorIssue", "hold523 ? '' : tournamentEnded ? ptL518.t('Tournament complete') : tourCoordinatorIssue")
    change('}), podium && React.createElement(PodiumScreen,','}), !hold523 && podium && React.createElement(PodiumScreen,')
    change('}), setts.spinMode && tableState.spinDone && !podium &&','}), !hold523 && setts.spinMode && tableState.spinDone && !podium &&')
    change("})(), myPlayer && myPlayer.status === 'busted' &&", "})(), !hold523 && myPlayer && myPlayer.status === 'busted' &&")
    return html[:top]+TRANSFER+body+html[end:]
