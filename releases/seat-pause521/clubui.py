"""Patch the club cash-table player popover in both POKERTEN clients."""


def patch(html: str) -> str:
    def once(source, old, new):
        if source.count(old) != 1:
            raise ValueError(f"Club seat patch anchor changed: {old[:70]!r}")
        return source.replace(old, new, 1)

    # The management control is its own slot. Fixed-lineup actions and normal
    # players' leave/sit-out controls retain their existing authorization.
    marker = 'const PlayerPeek = ({'
    html = once(html, marker, """function ClubSeatPause({tableId,viewerUid,seat,disabled,onChange}){
  const [supported,setSupported]=React.useState(false);
  React.useEffect(()=>{
    let live=true;
    pokerCommand('pkTableManage',{tableId,op:'seat-pause-capability'}).then(result=>{
      if(live && result?.ok===true && result.seatPauseVersion===1 &&
         window.fb.auth?.currentUser?.uid===viewerUid)setSupported(true);
    }).catch(()=>{});
    return ()=>{live=false;};
  },[tableId,viewerUid]);
  if(!supported || !isGodUser({uid:viewerUid}))return null;
  return React.createElement('button',{
    type:'button',disabled,dir:'ltr',onClick:()=>onChange(seat),
    className:'w-full mt-2 bg-slate-800 border border-amber-500/50 text-amber-200 py-2 rounded-xl font-black text-xs',
    style:{minHeight:44,opacity:disabled?0.6:1}
  },seat.sitOut?'Back In':seat.sitOutNext?'Cancel Sit Out':'Sit Out');
}
""" + marker)
    html = once(html, '\n  lineupActions,', '\n  botSitControl,\n  lineupActions,')
    html = once(html, '\n    lineupActions,', '\n    botSitControl,\n    lineupActions,')
    marker = 'function PokerTable({'
    before, delim, table = html.partition(marker)
    if not delim or marker in table or 'function botSitSeat(' in table:
        raise ValueError('Unexpected club PokerTable source')

    table = once(table, 'setPeek({uid:p.uid,name:isMe?',
                 'setPeek({uid:p.uid,seatIndex:p.seatIndex,seatStartedAt:p.seatStartedAt,name:isMe?')
    anchor = '  const manageLineup = async data => {'
    table = once(table, anchor, """  function botSitSeat(t) {
    if(!peek?.isBot || peek.uid===user.uid || !tableViewerIsGod || !tableViewerCanManage ||
       !isGodUser(user) || !canManageGame(user,'poker') || t?.id!==tableDocId ||
       t.type!=='poker' || t.authorityVersion!==2 || t.settings?.serverEngine!==true ||
       t.unionId || t.cardGameVersion || t.settings.demoOnly || t.tournamentId || t.tournament ||
       t.settings.spinMode || t.closeRequested || t.archived || !/^[A-Za-z0-9_-]{1,128}$/.test(peek.uid))return null;
    const p=t.players?.[peek.uid];
    if(!p || p.uid!==peek.uid || p.isBot!==true || !p.fundingUid || !Number.isInteger(p.seatIndex) || p.seatIndex<0 ||
       (t.gameState?.phase==='waiting' && !(p.stack>0) && !(p.pendingTopUp>0)) ||
       p.seatIndex!==peek.seatIndex || p.seatStartedAt!==peek.seatStartedAt || p.lineupRequest ||
       p.leaveReq || p.leavingAt || p.left || p.managerRemoval || p.status==='out' || p.status==='busted')return null;
    return p;
  }
  async function changeBotSit(seat) {
    if(lineupLock.current)return;
    const session=tableSessionRef.current, current=botSitSeat(tableRef.current);
    if(!session || !current || navigator.onLine===false || tableError ||
       !!seat.sitOut!==!!current.sitOut || !!seat.sitOutNext!==!!current.sitOutNext){
      showToast('The seat changed. Reopen the player to try again.','error');return;
    }
    const enabled=!current.sitOut && !current.sitOutNext;
    lineupLock.current=true;setLineupBusy(true);
    try{
      const result=await pokerCommand('pkTableManage',{tableId:tableDocId,op:'bot-sitout',
        targetUid:current.uid,seatIndex:current.seatIndex,seatStartedAt:current.seatStartedAt??null,enabled});
      if(session!==tableSessionRef.current || !isGodUser(user))return;
      if(result?.ok!==true)throw Error('Seat change not confirmed.');
      showToast(enabled ? (result.queued?'Sit Out after this hand.':'Sit Out requested.') :
        (current.sitOut?'Back In requested.':'Sit Out canceled.'),'success');
    }catch(e){
      if(session===tableSessionRef.current && isGodUser(user))showToast(e?.message||'Could not change this seat.','error');
    }finally{lineupLock.current=false;setLineupBusy(false);}
  }
""" + anchor)
    table = once(table, '  const lineupSeat=',
                 '  const sitSeat=canSetLineup ? botSitSeat(tableState) : null;\n  const lineupSeat=')
    anchor = '    lineupActions:lineupSeat &&'
    table = once(table, anchor, """    botSitControl:sitSeat && React.createElement(ClubSeatPause,{
      tableId:tableDocId,viewerUid:user.uid,seat:sitSeat,disabled:lineupBusy||!!tableError,onChange:changeBotSit
    }),
""" + anchor)
    table = once(table, '(tableState.tournamentId || fixedLineup && p.isBot)',
                 '(tableState.tournamentId || p.isBot && (fixedLineup || p.operatorSitOut===true))')
    return before + delim + table
