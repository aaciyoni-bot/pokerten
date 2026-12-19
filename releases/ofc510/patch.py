from pathlib import Path
import sys

base = Path(__file__).resolve().parent
file = Path(sys.argv[1])
s = file.read_bytes().decode()

def once(old,new):
    global s
    assert s.count(old)==1, (old[:150],s.count(old))
    s=s.replace(old,new,1)

def region(start,end,at,new):
    i=s.index(start,s.index(at))
    j=s.index(end,i)
    once(s[i:j],new)

once('</head>','<style id="pt510-scores">\n'+(base/'style.css').read_text()+'\n</style>\n</head>')
anchor = 'function WorldCardRoom491('
once(anchor, '\n'.join((base/name).read_text() for name in ['calc.js','session.js','display.js'])+'\n'+anchor)
once(" const byId=p=>displays.get(p.id);",""" const byId=p=>displays.get(p.id);
 const ptRows=t.results?.rows||[];
 const stacks510=useOfcStacks510({scope:durak?null:'world',uid,tableId:seatId,players,handId:t.handId||t.results?.handId,active:t.phase==='card',rows:ptRows});
 const people510=reviewing?players.map(p=>({...p,resolved:byId(p)?.resolved})):players;
 const chips510=React.useMemo(()=>reviewing?ofcScore510(ptRows,people510,t.point,stacks510.opening):{},[reviewKey,JSON.stringify(ptRows),t.point,JSON.stringify(stacks510.opening)]);""")
old="h('div',{className:'w491-nameplate'},h('strong',null,own?'You':p.name||'Player'),h('span',{className:'pt502-balance'},fmt(p.stack),cardChips502(p.stack)))"
once(old, "durak?"+old+":h(OfcSeat510,{name:own?'You':p.name||'Player',start:stacks510.start[p.id],amount:p.stack})")
once('idle&&!reviewing?idleView:durak?activeDurak:activeOfc',"""idle&&!reviewing?idleView:durak?activeDurak:reviewing?h(OfcReview510,{
   people:people510,rows:ptRows,heroId:me.id,world:true,starts:stacks510.start,scores:chips510,discards:drawn,
   mark:h('div',{className:'pt495-signature'},h(WBrand)),
   seal:(r,p)=>qualifies495(r,p)&&h(Rainbow495,{hand:t.results.handId||t.handId||reviewKey,at:t.results.endedAt,now})}):activeOfc""")
a="if(window.fb.auth.currentUser?.uid!==uid||r.playVersion!==1)throw Error();"
once(a,a+"""
   if(op==='join'&&!r.replayed&&r.seat?.id&&r.seat.pool===extra.pool&&/^OFCC?-/.test(extra.pool))rememberOfcJoin510(uid,r.seat.id,extra.amount);""")
a="key:handKey + '/' + table.status, user,onLeave,game,ch,review"
once(a,a+',showToast')
a="function OFCHandView({user,onLeave,game,ch,review"
once(a,a+',showToast')
once("const showBoards = T.status === 'playing' || review;", "const showBoards = T.status === 'playing' || (review&&!T.lastResults?.rows?.length);")
region("  const res = betweenHands ? T.lastResults : null;", "  const seenSet =",a,"""  const res = betweenHands ? T.lastResults : null;
  const stacks510=useOfcStacks510({scope:'club',uid:user.uid,tableId:T.id,players:list,handId:T.handN,active:T.status==='playing',rows:res?.rows||[],buyIn:isTournament?null:setts.buyIn});
  const people510=list.map(p=>({...p,resolved:jokerViz[p.uid]}));
  const chips510=useMemo(()=>res?.rows?ofcScore510(res.rows,people510,res.pv??Math.max(.01,Math.round((Number(setts.stake)||5)*10)/100),stacks510.opening):{},[T.id,T.handN,T.seq,JSON.stringify(res),JSON.stringify(stacks510.opening),JSON.stringify(people510.map(p=>[p.top,p.mid,p.bot]))]);
  const reveal510=!!(review&&res?.rows?.length);
  const resultsOpen=!!res&&resultView==='open';
  const next510=ownBoard&&reveal510&&ofcNext507(res.rows.find(r=>r.uid===user.uid));
""")
once("h('strong', null, phaseText),\n    h('span', null, seats.length", "next510?h('strong',{className:'pt507-next',dir:'ltr'},next510):h('strong', null, phaseText),\n    h('span', null, seats.length")
once("}, !showBoards && h('section', {className:'ofc-waiting-felt'", """}, reveal510&&h(OfcReview510,{people:people510,rows:res.rows,heroId:user.uid,world:false,starts:stacks510.start,scores:chips510,discards:T.myDiscards,rake:res.rake,seal:(r,p)=>p&&celebration(p)}),
    !showBoards && !reveal510 && h('section', {className:'ofc-waiting-felt'""")
once("h('strong',null,p ? p.name : 'Open seat'), p && h('span',{className:'ofc-rail-stack'},formatShort(p.stack || 0))","p?h(OfcSeat510,{name:p.name,start:stacks510.start[p.uid],amount:p.stack}):h('strong',null,'Open seat')")
region('React.createElement("span", {\n    className: "text-[10px] font-black text-white truncate max-w-[80px]"',', p.flC > 0',a,
       'h(OfcSeat510,{name:p.name,start:stacks510.start[p.uid],amount:p.stack})')
region('React.createElement("span", {\n    className: "text-[11px] font-black text-white"\n  }, user.username), celebration(me),',', me.flC > 0',a,
       "h(OfcSeat510,{name:user.username||'You',start:stacks510.start[user.uid],amount:me.stack}), celebration(me)")
region('      }, React.createElement("div", {\n        className: "flex justify-between items-center gap-2"',"\n    })), h('p', {className:'ofc-result-status'}", "resultsOpen && (() => {",
"""      }, h('div',{className:'pt510-head',dir:'ltr'},
       h(OfcSeat510,{name:r.uid===user.uid?'You':r.name||players[r.uid]?.name||'Player',start:stacks510.start[r.uid],amount:r.stack}),
       h(OfcTotal510,{score:chips510[r.uid]})),
       h(OfcHandBreakdown510,{score:chips510[r.uid]}),
       h(OfcExtras510,{score:chips510[r.uid],row:r,rake:res.rake}),
       r.uid===user.uid&&ofcNext507(r)&&h('div',{className:'pt507-next',dir:'ltr'},ofcNext507(r)),
       r.hands&&h('p',{className:'text-[11px] text-slate-300'},r.hands.t,' · ',r.hands.m,' · ',r.hands.b));""")
from oversight import patch as oversight
s=oversight(s)
from leave import patch as leave
s=leave(s)
from lobby import patch as lobby
s=lobby(s)
from fiveui import patch as fiveui
s=fiveui(s)
# Additional table controls are applied after the session hooks.
file.write_bytes(s.encode('utf-8'))
