"""FIVE-O opt-in features on assembled web or Android. No release metadata changes."""
from pathlib import Path
import sys

MARKER = '/* FIVE-O spectator and WORLD opponent controls, v1 */'
CSS_ANCHOR = '#root .fo-buy>div strong{font-size:15px;color:#ffdb8b}'
CSS = """
#root .fo-lobby .fo-public{display:flex;flex-direction:column;align-items:stretch;text-align:left;gap:0}
#root .fo-lobby .fo-public .fo-watch-toggle,#root .fo-lobby .fo-quick{
 display:flex;align-items:center;justify-content:center;gap:8px;color:#daf5ff;
 background:linear-gradient(180deg,#174871,#0c2d4b);border:1px solid #3f92bd;
 box-shadow:inset 0 1px 0 #a3dfff2b,0 3px 9px #0003;border-radius:13px;
 padding:9px 13px;font-size:14px;line-height:1.2;min-height:44px;
 font-weight:800;letter-spacing:0;white-space:normal;text-align:center
}
#root .fo-lobby .fo-public .fo-watch-toggle{align-self:flex-start;min-width:110px}
#root .fo-lobby .fo-public .fo-watch-toggle[aria-pressed=true]{border-color:#8adfff;color:#fff}
#root .fo-lobby .fo-buy>div.fo-choices{display:grid;grid-template-columns:1fr 1fr}
#root .fo-lobby .fo-buy>div.fo-choices strong{grid-column:1 / -1}
#root .fo-lobby .fo-buy>div.fo-choices>button{width:100%;height:100%;min-width:0;padding-inline:5px;white-space:normal;font-size:14px}
#root .fo-lobby .fo-buy>div.fo-choices>.fo-quick{gap:5px}
#root .fo-lobby .fo-buy>div.fo-choices>.fo-quick i{font-size:11px}
#root .fo-lobby .fo-quick:disabled{opacity:.55}
#root .fo-lobby .fo-public .fo-observe{min-width:0}
#root .fo-lobby .fo-public .fo-observe span{overflow:hidden}
#root .fo-lobby .fo-public .fo-observe strong{flex:none}
#root .fo-lobby .fo-public .fo-observers{grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr))}
"""

def one(text, target, replacement):
    if text.count(target)!=1:
        raise ValueError('Unexpected FIVE-O source near '+target[:64])
    return text.replace(target,replacement)

def patch(text):
    if MARKER in text:
        if text.count(MARKER)!=1 or any(part not in text for part in
                (CSS, 'spectateVersion===1', "action:'spectateList'", "action:'spectate'", 'vsBot:true', 'publicOnly:true', 'data-public-view')):
            raise ValueError('Partial or incompatible FIVE-O changes')
        return text
    start=text.index('function FiveLobby(')
    end=text.index('// Only pass the current seat',start)
    prefix=one(text[:start],CSS_ANCHOR,CSS_ANCHOR+CSS)
    s=text[start:end]
    s=one(s," const live=React.useRef(false), op=", """ const canWatch=data?.spectateVersion===1;
 const canQuickPlay=world&&data?.vsBot===true;
 const live=React.useRef(false), op=""")
    s=one(s,"  const token={write:!quiet};", """  if(extra.vsBot&&(!world||latest.current?.vsBot!==true||action!=='join'||extra.id))return;
  const clearTaken=()=>{
   const d=latest.current;
   if(!d||d.table||!extra.id)return;
   const fresh={...d,tables:d.tables.filter(row=>row.id!==extra.id)};
   latest.current=fresh;update(fresh);expand(extra.stake);
   report('That seat was taken. Play again to open a table.');
  };
  const token={write:!quiet};""")
    s=one(s,"   if(action==='leave'||r.unavailable)expand(null);","""   if(action==='join'&&r.unavailable&&extra.id)clearTaken();
   else if(action==='leave'||r.unavailable)expand(null);""")
    s=one(s,"   if(!latest.current?.table&&action==='list')", """   if(action==='join'&&extra.id&&/seat is no longer available/i.test(e.message||'')){clearTaken();return}
   if(!latest.current?.table&&action==='list')""")
    s=one(s,"  const poll=()=>{","""  const wakeAt=t=>world&&t?.phase==='waiting'&&Number.isSafeInteger(t.autoAt)?Math.min(t.deadline,t.autoAt):t?.deadline;
  const poll=()=>{""")
    s=one(s,"Date.now()+d.offset>=t.deadline","Date.now()+d.offset>=wakeAt(t)")
    s=one(s,"table.deadline-Date.now()-(latest.current?.offset||0)+80","wakeAt(table)-Date.now()-(latest.current?.offset||0)+80")
    s=one(s,"[table?.id,table?.version,visible,paused]","[table?.id,table?.version,table?.autoAt,visible,paused,world]")
    s=one(s,"   const next={...r,tables:", """   const previous=latest.current;
   const flags=action==='list'||!previous?{}:{spectateVersion:previous.spectateVersion,vsBot:previous.vsBot};
   const next={...flags,...r,tables:""")
    s=one(s," function choose(k,v){", """ React.useLayoutEffect(()=>{
  if(expanded&&canQuickPlay&&!table)menu.current?.querySelector('.fo-buy')?.scrollIntoView({block:'nearest',inline:'nearest'});
 },[expanded,canQuickPlay,!!table]);
 function choose(k,v){""")
    s=one(s,"'You pay only when both players join.'","canQuickPlay?'Play starts within 20s. Entry is charged at the start.':'You pay only when both players join.'")
    s=one(s,"h('div',null,h('strong',null,'Pot · '", "h('div',{className:canQuickPlay?'fo-choices':undefined},h('strong',null,'Pot · '")
    s=one(s,"(w?'Join table':'Play')+' · '+fmt(n)))));","""(w?'Join table':'Play')+' · '+fmt(n)),
    canQuickPlay&&h('button',{type:'button',className:'fo-quick',disabled:!enabled,onClick:()=>send('join',{stake:n,options:opts,vsBot:true})},
     h('i',{className:'fa-solid fa-play','aria-hidden':true}),'Quick play · '+fmt(n)))));
""")
    s=one(s,"  !!data&&!table&&!paused&&!busy&&h(FiveOversight,{uid,scope}),", """  canWatch&&!table&&!paused&&!busy&&h(FiveMonitor,{key:'public-'+uid+'-'+scope,scope,uid,publicOnly:true}),
  !!data&&!table&&!paused&&!busy&&h(FiveOversight,{uid,scope}),""")
    s=one(s," const watching=t.observing===true&&t.seat===null;",""" const watching=t.observing===true&&t.seat===null;
 const publicView=watching&&t.publicOnly===true;""")
    s=one(s,"(mine||watching)&&hidden&&playing","(mine||(watching&&!publicView))&&hidden&&playing")
    s=one(s,"const caption=waiting?(left+'s'):", """const auto=waiting&&t.scope==='world'&&Number.isSafeInteger(t.autoAt);
 const seconds=auto?Math.max(0,Math.min(20,Math.ceil((t.autoAt-now)/1000))):0;
 const caption=waiting?(auto?(seconds?'Starting in '+seconds+'s':'Connecting…'):left+'s'):""")
    s=one(s,"icon('eye'),' GOD MODE · Read only'", """icon('eye'),publicView?' Watching · Read only':' GOD MODE · Read only'""")
    s=one(s,"const drawn=playing&&h(","const drawn=playing&&!publicView&&h(")
    s=one(s,"'data-observing':watching","'data-observing':watching,'data-public-view':publicView")
    s=one(s,"function FiveMonitor({scope,uid,generation}){", """// Reject anything except a server-masked public view before storing a snapshot.
function fivePublicViewValid(t){
 if(t.publicOnly!==true||t.draw!==null||t.legal?.length!==0||!Array.isArray(t.votes)||
    t.votes.length!==2||t.votes.some(v=>v!==null)||'deck' in t||'uids' in t||
    !['play','round','done'].includes(t.phase)||!Array.isArray(t.boards)||t.boards.length!==2)return false;
 if(t.phase==='play'&&t.result!=null)return false;
 if(typeof t.options?.doubleHidden!=='boolean')return false;
 return t.boards.every(b=>Array.isArray(b?.cards)&&b.cards.length===25&&b.cards.every((c,i)=>
  t.phase!=='play'||c==null||c==='??'||(i<20&&(!t.options.doubleHidden||i<10||i>=15))));
}
function FiveMonitor({scope,uid,generation,publicOnly=false}){""")
    s=one(s," const allowed=()=>!document.hidden&&isGodUser({uid})&&window.fb.viewerGrant.generation===generation;", """ const allowed=()=>!document.hidden&&window.fb.auth.currentUser?.uid===uid&&
  (publicOnly||(isGodUser({uid})&&window.fb.viewerGrant.generation===generation));
 const [wake,resume]=React.useState(0);
 React.useLayoutEffect(()=>{
  if(!publicOnly)return;
  const change=()=>{if(document.hidden){setView(null);list(null)}resume(v=>v+1)};
  document.addEventListener('visibilitychange',change);
  return()=>document.removeEventListener('visibilitychange',change);
 },[publicOnly]);""")
    s=one(s,"    const r=await window.fb.fx('fiveOAdmin',id?{action:'watch',scope,id}:{action:'list',scope,cursor});", """    const r=publicOnly?
     await window.fb.fx('fiveO',id?{action:'spectate',scope,id}:{action:'spectateList',scope,...(cursor?{cursor}:{})}):
     await window.fb.fx('fiveOAdmin',id?{action:'watch',scope,id}:{action:'list',scope,cursor});""")
    s=one(s,"     revision=t.version;", """     if(publicOnly&&!fivePublicViewValid(t))throw Error('Invalid spectator data');
     revision=t.version;""")
    s=one(s,"    if(/unauthenticated|permission-denied/.test(error.code||'')){", "    if(!publicOnly&&/unauthenticated|permission-denied/.test(error.code||'')){")
    s=one(s," },[opened,cursor,id,generation,scope,uid]);", " },[opened,cursor,id,generation,scope,uid,publicOnly,wake]);")
    s=one(s,"  h('button',{className:'fo-admin-toggle',type:'button','aria-label':'GOD MODE','aria-pressed':opened,", """  h('button',{className:publicOnly?'fo-watch-toggle':'fo-admin-toggle',type:'button','aria-label':publicOnly?'Watch':'GOD MODE','aria-pressed':opened,""")
    s=one(s,"ref:panel,className:'fo-monitor'", "ref:panel,className:publicOnly?'fo-monitor fo-public':'fo-monitor'")
    s=one(s,"glyph('eye'),' GOD MODE ',glyph","glyph('eye'),publicOnly?' Watch ':' GOD MODE ',glyph")
    s=one(s,"h('small',null,glyph('user'),' ',t.humans,'  ',glyph('robot'),' ',t.bots,' · ',Number(t.stake)", """h('small',null,!publicOnly&&h(React.Fragment,null,glyph('user'),' ',t.humans,'  ',glyph('robot'),' ',t.bots,' · '),Number(t.stake)""")
    return prefix+MARKER+'\n'+s+text[end:]

def main(paths):
    if not paths:raise SystemExit('Pass the web and/or Android index.html paths')
    updates=[]
    for f in map(Path,paths):
        data=f.read_bytes()
        updated=patch(data.decode('utf8')).encode('utf8')
        updates.append((f,data,updated))
    for f,data,updated in updates:
        if data!=f.read_bytes():raise RuntimeError('Concurrent change: '+str(f))
        if updated!=data:f.write_bytes(updated)
        print(f,'FIVE-O controls ready')
if __name__=='__main__':main(sys.argv[1:])
