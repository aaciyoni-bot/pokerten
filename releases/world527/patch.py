"""WORLD observer fixes against pinned release 526. No player-action or wallet changes."""
def apply(s):
    def once(a,b):
        nonlocal s
        assert s.count(a)==1,(a[:100],s.count(a))
        s=s.replace(a,b,1)
    # Keep the same existing lobby heartbeat running behind the observer.
    # It is not a table action, doesn't buy in, and uses the existing quiet gate.
    once("if(atFloor)return; if(paused||watching524){","if(atFloor)return; if(paused){")
    # Never use the numbered vacancy to represent a real player.
    once("name:typeof p.alias==='string'&&p.alias.trim()?p.alias:'Seat '+(p.index+1),",
         "name:publicName527(p),")
    once("function watchData524(reply,room){", """function publicName527(p){
 const alias=typeof p.alias==='string'?p.alias.trim():'';
 return alias&&alias!=='Seat '+(p.index+1)?alias:ptL518.t('Player');
}
function watchData524(reply,room){""")
    once("h('b',null,p.alias||'#'+(p.index+1))","h('b',null,publicName527(p))")
    # Watch has its own trusted server clock, independent of lobby latency.
    once("return {seats,board,version:t.version,phase:t.phase,pot:t.pot,turn:t.turn,button:t.button,deadline:t.deadline,",
         """return {seats,board,version:t.version,phase:t.phase,pot:t.pot,turn:t.turn,button:t.button,deadline:t.deadline,
  deadlineLocal527:Number.isFinite(t.deadline)&&t.deadline>0?Date.now()+t.deadline-reply.serverNow:0,""")
    once("turnStartedAt:watching524?0:Date.now()+t.deadline-now-25000",
         "turnStartedAt:watching524?(t.deadlineLocal527?t.deadlineLocal527-25000:0):Date.now()+t.deadline-now-25000")
    once("})(), isTurn && !watching524 ? React.createElement('div', {",
         "})(), isTurn && (!watching524||t.deadlineLocal527>0) ? React.createElement('div', {")
    # Keep ordinary watchers on the existing exact-room buy-in. The server still assigns the available index.
    once("""      return h('span',{key:s,className:'watch-space524','aria-hidden':true,
        style:{left:x+'%',top:y+'%'}},s+1);""",
         """      return h('button',{key:s,type:'button',className:'watch-space524 poker-empty-seat',
        'aria-label':ptL518.t('Take a seat'),title:ptL518.t('Open seat'),disabled:!spectator524.canSit,
        style:{left:x+'%',top:y+'%'},onClick:spectator524.sit},
        h('svg',{viewBox:'0 0 28 28',width:26,height:26,fill:'none',stroke:'currentColor',
          strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},
          h('path',{d:'M7 15V5Q7 3 9 3H19Q21 3 21 5V15M5 15H23V20H5ZM8 20V25M20 20V25'})),
        h('span',{className:'watch-plus527','aria-hidden':true},'+'));""")
    once("canView524:state.worldFeatures?.watchSeat===1,spectator524:{back:leave,dock}",
         "canView524:state.worldFeatures?.watchSeat===1,spectator524:{back:leave,dock,canSit:!reason&&!busy,sit:()=>{if(!reason&&!busy&&current())choose(room.min)}}")
    # Transient errors used to end the watch polling loop until a manual refresh.
    once("""   }catch{
    if(ended||job!==epoch||!current())return;
    show(null);choose(null);fail(true);
   }""",
         """   }catch(err){
    if(ended||job!==epoch||!current())return;
    show(null);choose(null);fail(true);
    if(!['functions/permission-denied','functions/unauthenticated'].includes(err?.code))
      timer=setTimeout(read,4500);
   }""")
    # Clear any scheduled retry when explicitly refreshing or leaving.
    once("""#root .watch-felt524 .watch-space524{
  width:clamp(26px,9cqw,44px);aspect-ratio:1;border-radius:50%;position:absolute;
  border:1px dashed #aad9f785;background:#020f218f;box-shadow:inset 0 3px 7px #0004;
  color:#bdd5e8;transform:translate(-50%,-50%);pointer-events:none;
  display:grid;place-items:center;font:600 12px/1 system-ui,sans-serif;
}""",
         """#root .watch-room524 .watch-felt524 button.watch-space524.poker-empty-seat{
  position:absolute;z-index:32;display:grid;place-items:center;box-sizing:border-box;
  width:clamp(44px,12cqw,58px);height:clamp(44px,12cqw,58px);min-height:44px;
  padding:0;border-radius:50%;border:1px solid #d6b878aa;background:linear-gradient(#15384d,#091c32);
  color:#ffdc94;transform:translate(-50%,-50%);box-shadow:0 3px 10px #0006,inset 0 1px 3px #fbdf8a30;
  cursor:pointer;pointer-events:auto;touch-action:manipulation;
}
#root .watch-room524 .watch-felt524 button.watch-space524:disabled{opacity:.48;cursor:default}
#root .watch-room524 .watch-felt524 button.watch-space524:enabled:active{filter:brightness(1.25)}
#root .watch-room524 .watch-felt524 .watch-plus527{
  position:absolute;right:-3px;bottom:-2px;width:19px;height:19px;display:grid;place-items:center;
  border:1px solid #ffe2a5;border-radius:50%;background:#ffda83;color:#192838;font:900 17px/1 system-ui;
}""")
    return s
