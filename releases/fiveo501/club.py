"""Opt-in FIVE-O club Quick play UI. Apply after options.py to either assembled HTML."""
from pathlib import Path
import sys

MARKER = '/* FIVE-O club quick play, v1 */'
CSS_ANCHOR = '#root .fo-lobby .fo-public .fo-observers{grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr))}'
CSS = """
#root .fo-club .fo-offer{
 grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;
 gap:10px 14px;flex-wrap:wrap;min-width:0;padding:13px 14px;margin:4px 0;
 background:linear-gradient(145deg,#113655,#081727);border:1px solid #4687ae;
 border-radius:16px;color:#f4fbff;text-align:left
}
#root .fo-club .fo-offer>div{flex:1 1 265px;min-width:0}
#root .fo-club .fo-offer strong{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:15px;line-height:1.3;font-weight:800}
#root .fo-club .fo-offer b{color:#ffdc8c;font-size:14px;font-weight:800}
#root .fo-club .fo-offer small{display:block;font-weight:550;font-size:13px;color:#c0d7e9;line-height:1.4;margin-top:4px;overflow-wrap:anywhere}
#root .fo-club .fo-offer button{
 flex:1 1 156px;min-width:0;max-width:100%;margin:0;
 display:flex;align-items:center;justify-content:center;gap:7px;
 padding:8px 13px;min-height:44px;background:linear-gradient(180deg,#194e77,#0b2c49);
 border:1px solid #66cdf2;box-shadow:inset 0 1px 0 #ffffff22;
 font-size:14px;line-height:1.25;font-weight:800;color:white;border-radius:13px;
 text-align:center;white-space:normal
}
#root .fo-club .fo-offer button i{font-size:11px}
#root .fo-club .fo-offer button:disabled{opacity:.58}
#root .fo-club .fo-offer .fo-cancel{background:#091c2d;border-color:#80aeca;color:#d4ebfd}
#root .fo-club .fo-buy .fo-offer{border:0;border-top:1px solid #ffffff30;border-radius:0;padding:12px 0 0;margin:12px 0 0;background:transparent}
@media(min-width:720px){
 #root .fo-club .fo-offer button{flex-grow:0;flex-basis:200px}
}
"""

def one(text, old, new):
    if text.count(old)!=1:raise ValueError('Unexpected FIVE-O source near '+old[:70])
    return text.replace(old,new)

def main(paths):
    if not paths:raise SystemExit('Pass web and/or Android index.html paths after options.py')
    updates=[]
    for f in map(Path,paths):
        data=f.read_bytes()
        updated=patch(data.decode('utf8')).encode('utf8')
        updates.append((f,data,updated))
    for f,data,updated in updates:
        if data!=f.read_bytes():raise RuntimeError('Concurrent edit: '+str(f))
        if data!=updated:f.write_bytes(updated)
        print(f,'FIVE-O club controls ready')

LOGIC = """
 const clubReady=!world&&data?.clubBotVersion===1;
 const canOpen=clubReady&&data.canOpenBot===true;
 const underway=clubReady&&data.quickInProgress===true;
 const offer=clubReady&&data.tables.find(t=>t.clubBot===true&&t.scope===scope&&t.phase==='waiting'&&
  t.deadline>now&&Number.isSafeInteger(t.deadline)&&entries.includes(t.stake)&&typeof t.id==='string'&&
  t.id.length>0&&typeof t.options?.doubleHidden==='boolean'&&typeof t.options?.jokers==='boolean'&&
  [1,3].includes(t.options?.bestOf));
 const pending=!!offer&&canOpen;
 const roomBlocked=underway||pending;
 const ownerLimit=canOpen&&Number.isFinite(data.botAvailable)?Math.min(data.balance,data.botAvailable):0;
 React.useLayoutEffect(()=>{
  if(pending&&!table)menu.current?.querySelector('.fo-available')?.scrollIntoView({block:'nearest',inline:'nearest'});
 },[pending,!!table]);
 React.useEffect(()=>{
  if(!offer||table)return;
  const timer=setInterval(()=>tick(Date.now()),1000);
  return()=>clearInterval(timer);
 },[offer?.id,!!table]);
"""

VALIDATION = """
  const managing=action==='openBot'||action==='cancelBot';
  const accepting=!world&&extra.vsBot===true;
  const current=latest.current;
  if(action==='join'&&!world&&roomBlocked)return;
  if(extra.vsBot&&world&&(current?.vsBot!==true||action!=='join'||extra.id))return;
  if(managing||accepting){
   if(!clubReady||world||current!==data||blocked||table||underway||paused)return;
   if(managing&&!canOpen)return;
   if(action==='openBot'){
    if(offer||!entries.includes(extra.stake)||ownerLimit<extra.stake)return;
   }else{
    if(!offer||extra.id!==offer.id||Date.now()+current.offset>=offer.deadline){
     report('Quick play has expired. Refresh the tables.');return;
    }
    if(accepting&&(canOpen||action!=='join'||offer.stake!==extra.stake||offer.options!==extra.options))return;
   }
  }
  let refreshOffers=false;
"""
PANELS = """
 const offerInfo=o=>(o.bestOf===1?'Single':'Best of 3')+' · '+(o.jokers?'2 jokers':'52 cards')+' · '+(o.doubleHidden?'3rd + 5th':'5th')+' hidden';
 function ownerPanel(n){
  if(!canOpen||offer||underway)return null;
  const enough=ownerLimit>=n;
  return h('aside',{className:'fo-offer fo-setup'},
   h('div',null,h('strong',null,'Quick play',h('b',null,'One match')),
    h('small',null,'Reserve '+fmt(n)+' of your chips only when a player joins. The offer expires in 5 minutes.'),
    !enough&&h('small',null,'Available chips: '+fmt(ownerLimit))),
   h('button',{type:'button',className:'fo-open',disabled:!enough||busy||blocked||paused,
    onClick:()=>send('openBot',{stake:n,options:opts})},'Open quick play · '+fmt(n)));
 }
 function clubPanel(){
  if(!clubReady||table)return null;
  if(underway)return h('aside',{className:'fo-offer fo-held'},
   h('div',null,h('strong',null,'Quick play in progress'),
    h('small',null,'Your chips are in play. You can watch the match and open another table when it ends.')));
  if(!offer)return null;
  const n=offer.stake, o=offer.options;
  const left=Math.ceil((offer.deadline-now)/1000);
  const remaining=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
  return h('aside',{className:'fo-offer fo-available','aria-label':'Quick play'},
   h('div',null,
    h('strong',null,'Quick play',h('b',null,'Pot · '+fmt(n*2))),
    h('small',null,offerInfo(o)),
    h('small',null,(pending?fmt(n)+' chips reserved on acceptance':'Entry · '+fmt(n)+' chips')+' · '+remaining+' left')),
   pending?h('button',{type:'button',className:'fo-cancel',disabled:busy||paused,
    onClick:()=>send('cancelBot',{id:offer.id})},'Cancel quick play'):
   h('button',{type:'button',className:'fo-accept',disabled:busy||blocked||paused||data.balance<n,
    onClick:()=>send('join',{id:offer.id,options:o,stake:n,vsBot:true})},
     h('i',{className:'fa-solid fa-play','aria-hidden':true}),data.balance<n?'Not enough chips':'Quick play · '+fmt(n)));
 }
"""
def patch(text):
    if MARKER in text:
        if text.count(MARKER)!=1 or any(k not in text for k in (CSS,LOGIC,PANELS,VALIDATION,"'openBot'","'cancelBot'")):
            raise ValueError('Incomplete club Quick play support')
        return text
    start=text.index('function FiveLobby(')
    end=text.index('// Ephemeral, read-only admin views.',start)
    prefix=one(text[:start],CSS_ANCHOR,CSS_ANCHOR+CSS)
    s=text[start:end]
    s=one(s," const wallet=React.useRef(onWallet);",LOGIC+" const wallet=React.useRef(onWallet);")
    s=one(s,"  if(extra.vsBot&&(!world||latest.current?.vsBot!==true||action!=='join'||extra.id))return;",VALIDATION)
    s=one(s,"if(action==='join'||action==='leave')req.requestId","if(managing||action==='join'||action==='leave')req.requestId")
    s=one(s,"   if(action==='list'&&!Array.isArray(r.tables))", """   if(managing||(accepting&&!r.table)){
    refreshOffers=true;
    if(accepting)report('Quick play is no longer available.');
    return;
   }
   if(action==='list'&&!Array.isArray(r.tables))""")
    s=one(s,"   if(action==='join'&&extra.id&&/seat", """   if(managing||accepting){
    refreshOffers=true;
    report('Quick play changed. Check the latest tables and your balance.');
    return;
   }
   if(action==='join'&&extra.id&&/seat""")
    s=one(s,"}finally{if(op.current===token){op.current=null;if(live.current)lock(false)}}", """}finally{
   if(op.current===token){
    op.current=null;
    if(live.current){
     lock(false);
     if(refreshOffers){
      latest.current=null;update(null);expand(null);
      open.current('list',{},true);
     }
    }
   }
  }""")
    s=one(s,"if(expanded&&canQuickPlay&&!table)", "if(expanded&&(canQuickPlay||canOpen)&&!table)")
    s=one(s," },[expanded,canQuickPlay,!!table]);"," },[expanded,canQuickPlay,canOpen,!!table]);")
    s=one(s,".filter(t=>t.options&&t.deadline>now", ".filter(t=>t.clubBot!==true&&t.options&&t.deadline>now")
    s=one(s," function pool(n){",PANELS+" function pool(n){")
    s=one(s,"const enabled=data&&data.balance>=n&&!blocked", "const enabled=data&&data.balance>=n&&!roomBlocked&&!blocked")
    s=one(s,"busy?'Joining…':blocked?", "busy?'Joining…':roomBlocked?'Quick play active':blocked?")
    s=one(s,"'Quick play · '+fmt(n)))));","'Quick play · '+fmt(n))),ownerPanel(n)));")
    s=one(s,"  table?h('div',{className:'fo-resume'}", "  clubPanel(),\n  table?h('div',{className:'fo-resume'}")
    s=one(s," const decision=done&&(votes.includes(false)", " const decision=done&&(t.clubBot===true||votes.includes(false)")
    s=one(s,"h('p',null,'After 30 seconds your card goes in the first available column. Both players must agree to a rematch.')", """h('p',null,'After 30 seconds your card goes in the first available column. ',t.clubBot===true?'This table closes after one match.':'Both players must agree to a rematch.')""")
    return prefix+MARKER+'\n'+s+text[end:]

if __name__=='__main__': main(sys.argv[1:])
