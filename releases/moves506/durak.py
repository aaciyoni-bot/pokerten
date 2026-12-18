"""Durak input changes for the 505 web and Android bundles. Requires ptMove506."""
def once(s, old, new):
    n = s.count(old)
    if n != 1:
        raise ValueError(f'Expected one Durak marker, got {n}: {old[:85]}')
    return s.replace(old, new, 1)


def transform(s):
    # A WORLD poll can update a revision without changing the available move.
    # Preserve a selected card separately from a physical press in progress.
    s = once(s, ' const draftKey=dealKey||JSON.stringify([seatId,t.handId,t.version]);',
        """ // Keep selection across clock/version-only changes. A press is stricter:
 // never carry the finger across a revision, a reflow of the hand or a new intent.
 const durakDeal506=durak?JSON.stringify(['DURAK',seatId,mine,t.pool,t.variant,t.handId||t.version,
  t.phase,turn,!!me?.out,!!me?.waiting,t.turnId,t.turnStartedAt,t.attackerId,t.defenderId,t.trumpSuit,
  (t.pairs||[]).map(p=>[p.a?.id,p.d?.id,!!p.blind]),(t.cards||[]).map(c=>c.id).sort()]):null;
 const draftKey=dealKey||durakDeal506||JSON.stringify([seatId,t.handId,t.version]);
 const durakPress506=(intent,cardId)=>JSON.stringify([uid,durakDeal506,t.version,
  (t.cards||[]).map(c=>c.id),selected,paused,busy,intent,cardId]);""")
    s = once(s, 'disabled:(!fn&&!movable)||busy,onClick:fn,...(movable?',
        """disabled:(!fn&&!movable)||busy||(durak&&paused),
  ...(durak&&fn?ptMove506(fn,durakPress506('select',c.id),{touchAction:t.cards.length>8?'pan-x':'none'}):{onClick:fn}),
  ...(movable?""")
    s = once(s, ' const status=p=>reviewing?', """ const durakButton506=(label,fn,disabled,primary=false)=>h('button',{
  className:'w491-action'+(primary?' primary':''),type:'button',disabled:busy||paused||disabled,
  ...ptMove506(fn,durakPress506(label,selected))},label);
 const status=p=>reviewing?""")
    for label in ('PLAY', 'TAKE', 'PASS'):
        mark=f"button('{label}',()=>action('{label.lower()}'"
        s = once(s, mark, mark.replace('button(', 'durakButton506('))

    # The stale-version path already reads the table again. Give feedback
    # without replaying a move on a different layout, turn or revision.
    s = once(s, " r=await window.fb.fx('pkWorld',{op,seatId:extra.seatId});\n    if(seq===sequence.current)report('')",
        """ r=await window.fb.fx('pkWorld',{op,seatId:extra.seatId});
    if(seq===sequence.current)report(state.table?.game==='DURAK'&&['play','take','pass'].includes(extra.action)?durakDeclined506:'')""")
    s = once(s, ' const now=time+offset.current;\n async function send(op,extra={},quiet=false){',
        """ const now=time+offset.current;
 const durakDeclined506='Move declined · Check the table';
 React.useEffect(()=>{
  if(notice!==durakDeclined506)return;
  const timer=setTimeout(()=>report(text=>text===durakDeclined506?'':text),4200);
  return()=>clearTimeout(timer);
 },[notice]);
 async function send(op,extra={},quiet=false){""")

    # A pending public snapshot can be newer than the hand currently painted.
    # Include the revision of the actual move instead of re-reading it later.
    s = once(s, "  const playCard=(uid,cardId,blind)=>game.run('play',{cardId,blind}),takeCards=()=>game.run('take'),passAttack=()=>game.run('pass'),acceptBlind=()=>game.run('accept'),challengeBlind=()=>game.run('challenge');",
        """  const move506=(op,data={})=>game.run(op,{...data,seq:T.seq});
  const playCard=(uid,cardId,blind)=>move506('play',{cardId,blind}),takeCards=()=>move506('take'),passAttack=()=>move506('pass'),acceptBlind=()=>move506('accept'),challengeBlind=()=>move506('challenge');""")
    s = once(s, '  const res = T.lastResults;\n  const tournament=!!(T.tournamentId||T.tournament);\n  const openingStatus = T.closeRequested',
        """  const durakScope506=(intent,cardId)=>JSON.stringify(['durak',user.uid,tableDocId,T.handN,T.seq,T.status,
    T.turnUid,T.turnStartedAt,T.attackerUid,T.defenderUid,T.trumpSuit,setts.variant,game.busy,isSeated,
    myTurn,canIAdd,canIDefend,canTransfer,blindPending,canBluff,bluffMode,
    pairs.map(p=>[p.a?.id,p.d?.id,!!p.blind]),(me?.cards||[]).map(c=>c.id),intent,cardId]);
  const res = T.lastResults;
  const tournament=!!(T.tournamentId||T.tournament);
  const openingStatus = T.closeRequested""")
    s = once(s, """      onClick: () => {
        if (!clickable) return;
        playCard(user.uid, c.id, bluffMode && canBluff);
        setBluffMode(false);
      },""", """      ...ptMove506(() => {
        if (!clickable) return;
        playCard(user.uid, c.id, bluffMode && canBluff);
        setBluffMode(false);
      },durakScope506('play',c.id),{
        touchAction:me.cards.length>=8?'pan-x':'none',
        '--tilt':((ci-((me.cards||[]).length-1)/2)*3.5)+'deg',marginLeft:ci>0?'-10px':0,zIndex:ci
      }),""")
    s = once(s, """      style: {
        '--tilt':((ci-((me.cards||[]).length-1)/2)*3.5)+'deg', marginLeft: ci > 0 ? '-10px' : 0,
        zIndex: ci
      }""", "")
    for action, callback in [('challenge','challengeBlind(user.uid)'), ('accept','acceptBlind(user.uid)'),
                             ('take','takeCards(user.uid)'), ('bluff','setBluffMode(!bluffMode)'),
                             ('pass','passAttack(user.uid)')]:
        s = once(s, f'    onClick: () => {callback},',
            f"    ...ptMove506(() => {callback},durakScope506('{action}')),")
    return s
