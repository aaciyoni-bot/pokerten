"""Add a read-only, grant-scoped snapshot to the seated WORLD OFC viewer."""

CSS = """
dialog.wg501 .wg510-title{display:flex;align-items:center;justify-content:space-between;gap:8px;line-height:1.25;color:#ffde8d;font-size:16px}
dialog.wg501 .wg510-clock{font-weight:750;color:#8df2d9}
dialog.wg501 .wg510-clock[data-end=true]{color:#ffd089}
dialog.wg501 .wg510-board{gap:4px;background:linear-gradient(145deg,#102f4e,#081b30)}
dialog.wg501 .wg510-board.wg501-turn{background:linear-gradient(140deg,#10404f,#0a243e);box-shadow:inset 0 0 16px #38f5ff0f}
dialog.wg501 .wg510-board .wg501-head{margin-bottom:3px;font-size:16px}
dialog.wg501 .wg510-line{display:grid;align-items:center;grid-template-columns:62px minmax(0,1fr);min-height:24px;gap:6px}
dialog.wg501 .wg510-line>small{font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:#a4c8e4}
dialog.wg501 .wg510-cards{display:flex;align-items:center;flex-wrap:wrap;gap:4px}
dialog.wg501 .wg510-blank{display:block;width:24px;height:15px;border:1px solid #81bfff40;border-radius:4px;background:#04132460}
dialog.wg501 .wg510-help{display:block;padding:7px 0 11px;border-bottom:1px solid #36587b}
dialog.wg501 .wg510-help b{color:#97e7ff}
dialog.wg501 .wg510-title~.wg501-message{padding:2px 0 6px;text-align:left;font-size:14px}
"""

JS = """
// The server already masks unrevealed rows. Use only visible, placed cards.
// A seated board is never an observer response and never goes through table().
function OfcHere510({players,acting,fmt}){
 const h=React.createElement;
 const row=(cards,label,capacity)=>{
  const placed=Array.isArray(cards)?cards.slice(0,capacity):[];
  const masked=placed.some(c=>!c||c.hidden);
  return h('div',{className:'wg510-line'},
   h('small',null,label),
   masked?h('small',null,'Face down'):
    h('div',{className:'wg510-cards',role:'group','aria-label':label+' · '+placed.length+' of '+capacity},
     Array.from({length:capacity},(_,i)=>{
      const c=placed[i];
      if(!c)return h('i',{key:i,className:'wg510-blank','aria-hidden':true});
      const joker=c.v===0,rank=joker?'★':pt495Rank(c),suit=joker?'🃏':pt495Suit(c);
      return h('span',{key:i,className:'pt509-face','data-suit':suit,'aria-label':joker?'Joker':rank+suit},
       rank,h('small',null,joker?'J':suit));
     })));
 };
 return h(React.Fragment,null,
  h('div',{className:'wg510-title'},h('b',null,'This table'),h('small',null,'Visible rows')),
  h('div',{className:'wg501-rows'},players.map(p=>{
   const active=p===acting;
   return h('section',{className:'wg501-seat wg510-board'+(active?' wg501-turn':''),key:p.id},
    h('div',{className:'wg501-head'},h('b',null,p.me?'You':p.name),
     active&&h('span',{className:'wg501-live'},'Playing'),
     h('strong',null,Number.isFinite(p.stack)?fmt(p.stack)+' chips':'—')),
    p.waiting?h('small',null,'Waiting for next hand'):h(React.Fragment,null,
     row(p.top,'Top',3),row(p.mid,'Middle',5),row(p.bot,'Bottom',5)));
  })),
  h('small',{className:'wg510-help'},h('b',null,'NEXT'),' is available only when watching a table where you’re not seated.'),
  h('div',{className:'wg510-title'},h('b',null,'Other tables')));
}
"""


def patch(s):
    def change(old, new):
        nonlocal s
        if s.count(old) != 1:
            raise ValueError("Unexpected WORLD viewer input " + old[:90])
        s = s.replace(old, new, 1)

    anchor = 'dialog.wg501 .wg501-message{'
    change(anchor, CSS + anchor)
    # Keep legacy Durak inspection separate. OFC players never request a peek
    # even if an older backend advertises the cardPeek capability.
    change('canInspect&&!idle&&t.handId&&me?h(CardOversight497,',
           'durak&&canInspect&&!idle&&t.handId&&me?h(CardOversight497,')
    change("family:durak?'durak':'ofc',variant:t.game,header:true}",
           """family:durak?'durak':'ofc',variant:t.game,header:true,
    here:t.game==='OFC'&&me?{players,acting:idle?null:players.find(p=>p.id===t.turnId),
     remaining:!idle&&t.deadline&&Number.isFinite(remaining)?remaining:null,reviewing}:null}""")
    change('function WorldGallery501({uid,family,variant,header=false}){',
           JS + 'function WorldGallery501({uid,family,variant,header=false,here}){')
    change('uid,allowed,family,variant,header,privileged});',
           "uid,allowed,family,variant,header,privileged,here:header&&privileged&&family==='ofc'?here:null});")
    change('function WorldGalleryPanel501({uid,family,variant,allowed,privileged,header}){',
           'function WorldGalleryPanel501({uid,family,variant,allowed,privileged,header,here}){')
    # Render the local board independently of network latency or a list error.
    change('if(!supported||!allowed()||typeof window.HTMLDialogElement?.prototype?.showModal',
           'if((!supported&&!here)||!allowed()||typeof window.HTMLDialogElement?.prototype?.showModal')
    change("rows?'No live tables on this page.':'Loading tables…'",
           "rows?(here?'No other live tables on this page.':'No live tables on this page.'):'Loading tables…'")
    change("header?'Watch other tables · your clock continues':'Watch live tables'",
           "here?'This table and other live tables':header?'Watch other tables · your clock continues':'Watch live tables'")
    change("h('small',null,header?'Other tables · Your clock continues':selected?'Watching · Read only':'Live tables')",
           """here?h('small',{className:'wg510-clock','data-end':here.remaining!=null&&here.remaining<=5},
     selected?'Your table · ':'',
     here.acting?(here.acting.me?'Your turn':here.acting.name+' is playing'):here.reviewing?'Hand complete':'Waiting for players',
     here.acting&&here.remaining!=null?' · '+here.remaining+'s':''):
     h('small',null,header?'Other tables · Your clock continues':selected?'Watching · Read only':'Live tables')""")
    anchor = "h('div',{className:'wg501-pane'},"
    change(anchor, anchor + "\n    !selected&&here&&h(OfcHere510,{players:here.players,acting:here.acting,fmt}),")
    return s
