"""Share the WORLD poker felt with the read-only room viewer."""

_STYLE = """
<style id="watch-felt524">
#root .poker-room.watch-felt524 {
  position:relative;display:flex;flex-direction:column;width:100%;height:100%;
  min-height:0;overflow:hidden;isolation:isolate;background:#071524;color:#f3f8ff;
}
#root .watch-felt524 > .pt-stage {position:relative;flex:1 1 0;min-height:0;inset:auto}
#root .watch-felt524 > .watch-bar524 {
  display:flex;align-items:center;justify-content:space-between;gap:8px;flex:none;
  min-height:48px;padding:max(4px,env(safe-area-inset-top,0px)) 10px 4px;
  background:#061525;border-bottom:1px solid #233d55;color:#e7f6ff;
  font:700 clamp(12px,3.5vw,16px)/1.2 system-ui,sans-serif;
}
#root .watch-bar524 .watch-back524 {
  display:inline-flex;align-items:center;justify-content:center;flex:none;gap:6px;
  min-height:42px;padding:5px 10px;background:linear-gradient(#1c4161,#0d263c);
  color:#eefaff;border:1px solid #3b607f;border-radius:12px;font-size:inherit;cursor:pointer;
}
#root .watch-bar524 .watch-back524:focus-visible{outline:2px solid #f6cd72;outline-offset:1px}
#root .watch-bar524 .watch-sub524{color:#91e9d1;font-size:.88em}
#root .watch-bar524 .watch-name524{min-width:0;text-align:center}
#root .watch-bar524 .watch-name524 bdi{white-space:nowrap}
#root .watch-felt524 .player-pod,#root .watch-felt524 .poker-seat-plaque,
#root .watch-felt524 .poker-hole-cards{cursor:default;pointer-events:none}
#root .watch-felt524 .watch-space524{
  width:clamp(26px,9cqw,44px);aspect-ratio:1;border-radius:50%;position:absolute;
  border:1px dashed #aad9f785;background:#020f218f;box-shadow:inset 0 3px 7px #0004;
  color:#bdd5e8;transform:translate(-50%,-50%);pointer-events:none;
  display:grid;place-items:center;font:600 12px/1 system-ui,sans-serif;
}
</style>
"""

_PUBLIC_SEAT = """
 // Observers have no identity at a physical seat. Build a display record
 // from the public projection only, never from a profile or a player hand.
 function railSeat524(p){
  const id='world-seat-'+p.index;
  const count=variant==='NLH'?2:Number(variant.slice(-1));
  const dealt=p.waiting||p.fold||p.sitOut?0:Math.max(0,Math.min(count,p.cardCount|0));
  const show=(finished||view523.phase==='showdown')&&p.revealed===true&&dealt===count&&
    Array.isArray(p.cards)&&p.cards.length===count&&p.cards.every(c=>
      Number.isInteger(c?.r)&&c.r>=2&&c.r<=14&&['♠','♥','♦','♣'].includes(c.s));
  return {uid:id,index:p.index,seatIndex:p.index,avatarSeed:id,
    name:typeof p.alias==='string'&&p.alias.trim()?p.alias:'Seat '+(p.index+1),
    stack:p.stack,bet:idle?0:p.bet||0,won:p.won||0,cardCount:dealt,cards:show?p.cards.map(card):[],
    status:p.sitOut?'sitout':p.fold?'folded':p.waiting?'waiting':'active',
    sitOut:!!p.sitOut,label:idle?'':p.label||'',actionText:p.waiting?'Waiting':''};
 }
"""

_SPECTATOR = """
 if(watching524)return h('div',{
   className:'poker-room is-spectating world-club watch-felt524',
   'data-table-finish':'true','data-tournament-table':tour?'true':undefined,
   'data-desktop-client':desktopTable?'true':undefined,'data-iphone':onIPhone?'true':undefined,dir:'ltr'},
   h('div',{className:'watch-bar524'},
    h('button',{className:'watch-back524',type:'button',onClick:spectator524.back},
      h('svg',{width:14,height:16,viewBox:'0 0 16 16',fill:'none','aria-hidden':true},
        h('path',{d:'M10.5 2.5 5 8l5.5 5.5',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round'})),
      h('bdi',{dir:'auto'},ptL518.t('Back'))),
    h('div',{className:'watch-name524'},h('bdi',{dir:'auto'},gameName519(tableVariant)),' · ',h('bdi',{dir:'ltr'},tableStakes)),
    h('bdi',{className:'watch-sub524',dir:'auto'},ptL518.t('Spectating'))),
   field(),spectator524.dock);
"""


def apply(html):
    """Patch only WorldClubFelt, leaving the club seat picker untouched."""
    start = 'function WorldClubFelt({'
    finish = '// Integrated into the same React tree and account session as WORLD and the club lobby.'
    style = '<style id="pt-controls506">'
    if any(html.count(token) != 1 for token in (start, finish, style)):
        raise ValueError('Incompatible WORLD poker table source')
    before, body = html.split(start, 1)
    body, after = body.split(finish, 1)

    def replace(old, new):
        nonlocal body
        if body.count(old) != 1:
            raise ValueError('Unexpected WORLD felt near ' + old[:60])
        body = body.replace(old, new, 1)

    replace('seatId,paused,event523}){',
            'seatId,paused,event523,spectator524}){\n const watching524=!!spectator524;')
    replace('const self=t.seats.find(p=>p.me);', 'const self=watching524?null:t.seats.find(p=>p.me);')
    replace('const canStart=!tour', 'const canStart=!watching524&&!tour')
    replace('const user={...profile,uid},isSeated=true,railSeated=true,',
            'const user=watching524?{uid:null}:{...profile,uid},isSeated=!watching524,railSeated=isSeated,')
    replace('useWorldClosingWagers523(t,uid,hand523,paused,',
            'useWorldClosingWagers523(t,uid,hand523,paused||watching524,')
    replace(' const list=view523.seats.map(p=>(', _PUBLIC_SEAT + ' const list=view523.seats.map(watching524?railSeat524:p=>(')
    replace('const me=list.find(p=>p.uid===uid)', 'const me=watching524?null:list.find(p=>p.uid===uid)')
    replace('displayList=list.slice(', 'displayList=watching524?list:list.slice(')
    replace('myPrivCards=me.cards,myCards=me.cards,', 'myPrivCards=me?.cards||[],myCards=myPrivCards,')
    replace('const o=t.options,', 'const o=watching524?null:t.options,')
    replace('turnStartedAt:Date.now()+t.deadline', 'turnStartedAt:watching524?0:Date.now()+t.deadline')

    # A WORLD buy-in targets a room, not a particular seat. Never mount the
    # copied club picker here. Numbered vacant slots are passive indicators.
    a = body.index('!isSeated && !tableState?.tournamentId && (() => {')
    b = body.index('Object.keys(ch.bubbles).length>0', a)
    replace(body[a:b], """watching524 && compactVacancy && (() => {
    const occupied=new Set(list.map(p=>p.seatIndex));
    return Array.from({length:capN},(_,s)=>{
      if(occupied.has(s))return null;
      const [x,y]=slotXY(s);
      return h('span',{key:s,className:'watch-space524','aria-hidden':true,
        style:{left:x+'%',top:y+'%'}},s+1);
    });
  })(), """)
    replace('const openSeatDetails = e => {', 'const openSeatDetails = watching524?undefined:e => {')
    replace("role:'button',tabIndex:0,'aria-label':ptL518.t('View ')+(isMe?'your seat':p.name),\n      onKeyDown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openSeatDetails(e);}},",
            """...(watching524?{}:{role:'button',tabIndex:0,'aria-label':ptL518.t('View ')+(isMe?'your seat':p.name),
        onKeyDown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openSeatDetails(e);}}}),""")
    replace("})(), isTurn ? React.createElement('div', {", "})(), isTurn && !watching524 ? React.createElement('div', {")
    replace("const leaveDisabled=t.phase!=='idle'&&!self.waiting;",
            _SPECTATOR + " const leaveDisabled=t.phase!=='idle'&&!self.waiting;")
    return before.replace(style, _STYLE + style, 1) + start + body + finish + after
