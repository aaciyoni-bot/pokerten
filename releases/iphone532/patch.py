from pathlib import Path
from hashlib import sha256
import sys
ROOT=Path(__file__).resolve().parent
BASE='bd7eed247229dea00259c8fa05d6af1b63cf3b0ca29b300314b050a12dcd31e2'
def exact(s,old,new):
    if s.count(old)!=1: raise ValueError((old[:130],s.count(old)))
    return s.replace(old,new,1)
NATIVE='63340b735a49088a121bed68f02f2df84cafbb9599469f1a8407ac4e61a2d17e'
def android_uniform(source):
    old='  if (!surface.width || !surface.height) return;\n  const box = el => el.getBoundingClientRect();'
    new='''  if (!surface.width || !surface.height) return;
  const androidUniform=/Android/i.test(navigator.userAgent||'')&&!room.hasAttribute('data-desktop-client')&&window.matchMedia('(orientation: portrait)').matches;
  field.toggleAttribute('data-pt-android-uniform',androidUniform);
  if(androidUniform){
    const w=Math.max(21,Math.min(34,surface.width*.064));
    field.style.setProperty('--pt-android-opp-card-width',w.toFixed(2)+'px');
  }else field.style.removeProperty('--pt-android-opp-card-width');
  const box = el => el.getBoundingClientRect();'''
    return exact(source,old,new)
def build(source):
    digest=sha256(source.encode()).hexdigest()
    assert digest in (BASE,NATIVE), ('Expected published 530 index',digest)
    source=android_uniform(source)
    if digest==NATIVE:
        return exact(source,'</head>','<style id="android-uniform-cards">'+(ROOT/'android-uniform.css').read_text()+'</style></head>')
    helper="""function isIPhonePokerLayoutDevice() {
  const ua=navigator.userAgent||'', platform=navigator.platform||'';
  if (/Android/i.test(ua)) return false;
  return /iPhone|iPod/i.test(ua+' '+platform) ||
    (/Mac/i.test(platform) && navigator.maxTouchPoints>1 && screen.width<=600);
}
function lockedIPhonePokerGeometry(w,h,n) {
  const dense=n>=7;
  const opp=Math.max(15,Math.min(27,w*(dense?.059:.065),h*(dense?.041:.052)));
  const hero=Math.max(24,Math.min(46,w*.104,h*.085));
  const board=Math.min(w*(dense?.56:.63),h*.48,260);
  return {opp,hero,board,top:h*(dense?.15:.17),upper:h*(dense?.30:.32),
    lower:h*.67,bottom:h*.85,center:h*.49-board*1.4/10};
}
function positionLockedIPhonePoker(field,surface) {
  const g=lockedIPhonePokerGeometry(surface.width,surface.height,Number(field.dataset.seatCount)||2);
  for(const [k,v] of Object.entries({'--pt-opp-card':g.opp,'--pt-hero-card':g.hero,'--pt-board-width':g.board,'--pt-row-0':g.top,'--pt-row-1':g.upper,'--pt-row-2':g.lower,'--pt-row-3':g.bottom,'--pt-board-y':g.center})){
    const val=v.toFixed(2)+'px';
    if(field.style.getPropertyValue(k)!==val)field.style.setProperty(k,val);
  }
}
"""
    anchor='function anchorIPhoneSeatHands(field, surface) {'
    source=exact(source,anchor,helper+anchor)
    source=exact(source,"    anchorIPhoneSeatHands(field, surface);\n    positionCollectedChips","    if(room.hasAttribute('data-iphone-locked')) positionLockedIPhonePoker(field,surface);\n    else anchorIPhoneSeatHands(field, surface);\n    positionCollectedChips")
    layoutold="""  const layoutN = !railSeated ? capN : Math.max(2, displayList.length);
  const gameForLayout = gs.currentGameType || setts.baseGameType;
  const tournamentPairs = !!tableState.tournament && gameForLayout === 'NLH' && layoutN !== 8 && layoutN !== 9;
  const iphoneSeatLayout = onIPhone && !desktopTable && railSeated && !!iPhoneOmahaSeats[layoutN] &&
    (tournamentPairs || ['Omaha 4','Omaha 5','Omaha 6'].includes(gameForLayout));
  const iphoneRail = onIPhone && !desktopTable && railSeated && !!tableState.tournament &&
    (layoutN === 8 || layoutN === 9) && (gs.currentGameType || setts.baseGameType) === 'NLH';"""
    def layout(part):
      note="""  const iphoneLocked = onIPhone && !desktopTable && window.matchMedia('(orientation: portrait)').matches && !!iPhoneOmahaSeats[capN];
  const layoutN = iphoneLocked || !railSeated ? capN : Math.max(2, displayList.length);
  const iphoneSeatLayout = iphoneLocked;
  const iphoneRail = false; // one iPhone portrait positioning path for all poker variants"""
      part=exact(part,layoutold,note)
      part=exact(part,"  const slotMap = displayList.map((p,i)=>railSeated?i:Number(p.seatIndex)||0);","""  const heroPhysical = Number(displayList.find(p=>p.uid===user.uid)?.seatIndex)||0;
  const slotMap = displayList.map((p,i)=>iphoneLocked&&railSeated?((Number(p.seatIndex)||0)-heroPhysical+capN)%capN:railSeated?i:Number(p.seatIndex)||0);""")
      part=exact(part,"    if(desktopTable)return desktopPokerRail[desktopPokerSlots[Math.max(2,Math.min(10,layoutN))][s]??0];\n    const ring","""    if(desktopTable)return desktopPokerRail[desktopPokerSlots[Math.max(2,Math.min(10,layoutN))][s]??0];
    if(iphoneLocked){
      const slot=iPhoneOmahaSeats[layoutN][s],row=Math.floor(slot/10),col=slot%10;
      return [s===0?(railSeated?(layoutN>=7?17:24):17):[17,50,83][col],[layoutN>=7?15:17,layoutN>=7?30:32,67,85][row]];
    }
    const ring""")
      part=exact(part,"  const seatXY = i => !desktopTable && railSeated && displayList[i]?.uid === user.uid ? [16.125,76.875] : slotXY(slotOf(i));","  const seatXY = i => iphoneLocked ? slotXY(slotOf(i)) : !desktopTable && railSeated && displayList[i]?.uid === user.uid ? [16.125,76.875] : slotXY(slotOf(i));")
      part=exact(part,"    const fanBelow = !isMe && (topSeat || seatXv <= 20 || seatXv >= 80);","    const fanBelow = !iphoneLocked && !isMe && (topSeat || seatXv <= 20 || seatXv >= 80);")
      return part
    rules=[
      ("onClick: () => dockAct('fold'),","...iphonePokerPress(() => dockAct('fold'),'fold'),"),
      ("onClick: () => dockAct('call'),","...iphonePokerPress(() => dockAct('call'),'check'),"),
      ("""onClick: () => {
          setRaiseOpen(false);
          dockAct('raise', raiseAmt);
        },""","""...iphonePokerPress(() => {
          setRaiseOpen(false);
          dockAct('raise', raiseAmt);
        },'raise',raiseAmt),"""),
      ("""onClick: () => {
        toCallMe > 0 && toCallMe >= (actionPlayer?.stack || 0) ? dockAct('call') : dockAct('raise', allInTo);
      },""","""...iphonePokerPress(() => {
        toCallMe > 0 && toCallMe >= (actionPlayer?.stack || 0) ? dockAct('call') : dockAct('raise', allInTo);
      },'all-in',allInTo),"""),
      ("""onClick: () => {
        setRaiseOpen(false);
        dockAct('fold');
      },""","""...iphonePokerPress(() => {
        setRaiseOpen(false);
        dockAct('fold');
      },'fold'),"""),
      ("""onClick: () => {
        setRaiseOpen(false);
        dockAct('call');
      },""","""...iphonePokerPress(() => {
        setRaiseOpen(false);
        dockAct('call');
      },toCallMe>0?'call':'check',toCallMe),"""),
      ("""onClick: () => {
        if (!pickerOpen) setRaiseAmt(minRaiseTo);
        if(!actionBot)setRaiseOpen(o=>!o);
        else if(controlledBot)setRaiseForTurn(pickerOpen?null:operatorTurn);
        else operatorAction('claim',undefined,true);
      },""","""...iphonePokerPress(() => {
        if (!pickerOpen) setRaiseAmt(minRaiseTo);
        if(!actionBot)setRaiseOpen(o=>!o);
        else if(controlledBot)setRaiseForTurn(pickerOpen?null:operatorTurn);
        else operatorAction('claim',undefined,true);
      },'raise-picker',pickerOpen),""")
    ]
    def buttons(dock):
      for old,new in rules:dock=exact(dock,old,new)
      return dock
    # The WORLD renderer has a separate server action pipeline. Retain its
    # version check, authentication, busy gate and server transport unchanged.
    a=source.index('function WorldClubFelt(')
    b=source.index('// Integrated into the same React tree and account session as WORLD and the club lobby.',a)
    world=source[a:b]
    world=exact(world,"onIPhone=/iPhone/i.test(navigator.userAgent);","onIPhone=isIPhonePokerLayoutDevice();")
    world=layout(world)
    world=exact(world," const dockAct=(a,n)=>{if(a==='raise'&&(!o.canRaise||n<o.min||n>o.max))return;move(a,n)};",""" const dockAct=(a,n)=>{if(a==='raise'&&(!o.canRaise||n<o.min||n>o.max))return;move(a,n)};
 const iphonePokerPress=(activate,action,amount)=>!onIPhone||watching524||actionBot?{onClick:activate}:
    ptMove506(activate,JSON.stringify(['world-poker',id,seatId,t.version,t.turn,t.phase,t.deadline,action,amount]));""")
    x=world.index(' function actions(){');y=world.index(' function field(){',x)
    world=world[:x]+buttons(world[x:y])+world[y:]
    old="'data-iphone':onIPhone?'true':undefined,dir:'ltr'"
    new="'data-iphone':onIPhone?'true':undefined,'data-iphone-locked':onIPhone&&!desktopTable&&window.matchMedia('(orientation: portrait)').matches?'true':undefined,dir:'ltr'"
    assert world.count(old)==2
    world=world.replace(old,new)
    source=source[:a]+world+source[b:]
    # Club path: action transport starts before feedback, without altering the
    # authoritative turn, idempotency key or the non-iOS action order.
    a=source.index('function PokerTable(')
    b=source.index('const DURAK_TIME = ',a)
    club=source[a:b]
    club=exact(club,"const onIPhone = /\\biPhone\\b/i.test(navigator.userAgent) || navigator.platform === 'iPhone';","const onIPhone = isIPhonePokerLayoutDevice();")
    club=layout(club)
    anchor='  const myAct = (type, amt) => {'
    club=exact(club,anchor,"""  const iphonePokerPress = (activate, action, amount) => {
    if (!onIPhone || actionBot) return {onClick:activate};
    return ptMove506(activate, JSON.stringify(['club-poker',tableDocId,gs.handN,gs.phase,gs.activeTurnUid,gs.turnStartedAt,gs.highestBet,action,amount]));
  };
"""+anchor)
    club=exact(club,"""    clearSelectedCheckFold();
    // instant local feedback — the sound fires on the press itself, not after the
    // Firestore round-trip (the sync effect skips our own echo to avoid doubling)
    try {""","""    clearSelectedCheckFold();
    // Initiate the server command before audio work on iPhone.
    if(onIPhone) {
      setActing(true);
      actedTurnRef.current = gs.turnStartedAt;
      const timing=window.PokerRuntime?.timings;
      const started=timing?.now();
      performAction(user.uid, type, amt);
      if(started!=null) timing.add('iphone-action:dispatch',timing.now()-started);
    }
    try {""")
    club=exact(club,"""    } catch (e) {}
    setActing(true);
    actedTurnRef.current = gs.turnStartedAt;
    performAction(user.uid, type, amt);
  };
  const firstAfterDealer""","""    } catch (e) {}
    if(!onIPhone) {
      setActing(true);
      actedTurnRef.current = gs.turnStartedAt;
      performAction(user.uid, type, amt);
    }
  };
  const firstAfterDealer""")
    club=exact(club,"    'data-iphone': onIPhone ? 'true' : undefined,","    'data-iphone': onIPhone ? 'true' : undefined,\n    'data-iphone-locked': iphoneLocked ? 'true' : undefined,")
    x=club.index('    className: "poker-action-dock"');y=club.index('    className: "poker-action-meta',x)
    club=club[:x]+buttons(club[x:y])+club[y:]
    source=source[:a]+club+source[b:]
    source=exact(source,'</head>','<style id="iphone-locked-layout">\n'+(ROOT/'locked-layout.css').read_text()+'\n'+(ROOT/'android-uniform.css').read_text()+'\n</style></head>')
    return source
if __name__=='__main__':
    path=Path(sys.argv[1]);out=Path(sys.argv[2]);out.write_text(build(path.read_bytes().decode('utf-8')),encoding='utf-8')
