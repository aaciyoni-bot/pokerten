"""Apply the same client-only move and viewer UI changes to both pinned bundles."""
from pathlib import Path
import sys
import durak, five

root = Path(__file__).resolve().parent
def transform(s):
    def one(old, new):
        nonlocal s
        if s.count(old) != 1:
            raise ValueError(f'Unexpected number of source markers ({s.count(old)}): {old[:100]}')
        s = s.replace(old, new, 1)
    s = five.transform(durak.transform(s))
    one('const pokerCommand=',(root/'move506.js').read_text() + '\nconst pokerCommand=')
    one('</head>', '<style id="pt-controls506">\n'+(root/'controls.css').read_text()+'</style>\n</head>')
    one('function fiveMoveKey506(', """function ptView506(onClick,pressed=false,title='Toggle GOD view',extra={}){
 return React.createElement('button',{type:'button','aria-label':'GOD MODE','aria-pressed':pressed,title,
  onClick,...extra,className:'pt-view506 '+(extra.className||'')},'GOD');
}
function fiveMoveKey506(""")
    # Clubs: use the same existing, scope-bound server request. No second data path.
    one("isGod&&h('button',{type:'button','aria-label':'GOD MODE','aria-pressed':godView,onClick:()=>setGodView(!godViewRequested)},'GOD')",
        "isGod&&ptView506(()=>setGodView(!godViewRequested),godView)")
    one("    (isSeated || isGod) && h('details', {className:'ofc-options'},",
        """    isGod && ptView506(()=>setGodView(!godViewRequested),godView),
    (isSeated || isGod) && h('details', {className:'ofc-options'},""")
    one("isGod && h('button', {type:'button','aria-label':'GOD MODE','aria-pressed':godView,onClick:()=>setGodView(!godViewRequested)}, 'GOD')",
        "isGod && h('button', {type:'button','aria-label':'Toggle GOD view','aria-pressed':godView,onClick:()=>setGodView(!godViewRequested)}, 'GOD')")
    one("'data-god-view': godView,", "'data-god-view': godView || undefined,")
    # WORLD: keep the existing capability requirement for this hand. Without it,
    # the read-only gallery only offers other, server-approved tables.
    a=s.index("  h('button',{type:'button',className:'w491-action pt497-eye'")
    b=s.index("  view&&h('aside',{className:'pt497-watch'",a)
    one(s[a:b],"""  ptView506(()=>{show(null);opt(enabled?null:eligibility())},enabled,'Toggle GOD view',{className:'w491-action pt497-eye'}),
""")
    one("  canInspect&&!idle&&t.handId&&me&&h(CardOversight497,{key:seatId,uid,seatId,t}),",
        """  canInspect&&!idle&&t.handId&&me?h(CardOversight497,{key:seatId,uid,seatId,t}):
   !paused&&h(WorldGallery501,{key:seatId,uid,family:durak?'durak':'ofc',variant:t.game,header:true}),""")
    one('function WorldGallery501({uid,family,variant})','function WorldGallery501({uid,family,variant,header=false})')
    one(""" return h(WorldGalleryPanel501,{key:grant.key,uid,allowed:()=>session()?.key===grant.key,family,variant,privileged:grant.privileged});""",
        """ const allowed=()=>session()?.key===grant.key;
 const cards=family==='ofc'||family==='durak';
 if(header&&(!cards||!grant.privileged))return null;
 const panel=privileged=>h(WorldGalleryPanel501,{key:grant.key+'-'+privileged,uid,allowed,family,variant,header,privileged});
 if(!header&&cards&&grant.privileged)return h('div',{className:'pt-watch506'},panel(false),panel(true));
 return panel(grant.privileged);""")
    one('function WorldGalleryPanel501({uid,family,variant,allowed,privileged})',
        'function WorldGalleryPanel501({uid,family,variant,allowed,privileged,header})')
    one("  btn([h('i',{key:'i',className:'fa-solid fa-eye','aria-hidden':true}),'Watch'],()=>open(true),{ref:button,className:'wg501-open','aria-haspopup':'dialog'}),",
        """  cards&&privileged?h('div',{className:header?'pt497-monitor':undefined},ptView506(()=>{if(allowed())open(true)},visible,
   header?'Watch other tables · your clock continues':'Watch live tables',{ref:button,className:header?'w491-action':'wg501-open','aria-haspopup':'dialog'})):
  btn([h('i',{key:'i',className:'fa-solid fa-eye','aria-hidden':true}),'Watch'],()=>open(true),{ref:button,className:'wg501-open','aria-haspopup':'dialog'}),""")
    one("h('small',null,selected?'Watching · Read only':'Live tables')",
        "h('small',null,header?'Other tables · Your clock continues':selected?'Watching · Read only':'Live tables')")
    # FIVE-O: separate player, public watcher and read-only admin projections.
    # A seated operator can open the monitor for other tables without standing up.
    one(" const canWatch=data?.spectateVersion===1;", """ const canWatch=data?.spectateVersion===1;
 const requestView506=React.useRef(null);""")
    one(" function enter(){\n  if(!showRef.current){"," function enter(){\n  requestView506.current=null;\n  if(!showRef.current){")
    one("!!data&&!table&&!paused&&!busy&&h(FiveOversight,{uid,scope})",
        "!!data&&!visible&&!paused&&!busy&&h(FiveOversight,{uid,scope,exclude:table?.id,request:requestView506})")
    one('h(FiveTable,{t:table,act:send,busy,notice,back:close,now,session:data.session})',
        """h(FiveTable,{t:table,act:send,busy,notice,back:close,now,session:data.session,
   toolbar:!paused&&!busy&&h(FiveOversight,{uid,scope,returnToList:g=>{requestView506.current=g;close()}})})""")
    one('function FiveTable({t,act,busy,notice,back,now,session})','function FiveTable({t,act,busy,notice,back,now,session,toolbar})')
    one("  h('div',{className:'ft-tools'},button(icon(mute?", "  h('div',{className:'ft-tools'},toolbar,button(icon(mute?")
    one('function FiveOversight({uid,scope})','function FiveOversight({uid,scope,exclude,request,returnToList})')
    one(" return generation!=null&&current()===generation?h(FiveMonitor,{key:uid+'-'+scope+'-'+generation,scope,uid,generation}):null;",
        """ if(generation==null||current()!==generation)return null;
 if(returnToList)return ptView506(()=>{if(current()===generation)returnToList(generation)},false,'Watch other tables · your clock continues');
 return h(FiveMonitor,{key:JSON.stringify([uid,scope,generation,exclude]),scope,uid,generation,exclude,request});""")
    one('function FiveMonitor({scope,uid,generation,publicOnly=false})','function FiveMonitor({scope,uid,generation,publicOnly=false,exclude,request})')
    one(' const [opened,toggle]=React.useState(false), [cursor,page]=React.useState(null),[feed,list]=React.useState(null);',
        """ const [opened,toggle]=React.useState(()=>!!exclude&&generation!=null&&request?.current===generation), [cursor,page]=React.useState(null),[feed,list]=React.useState(null);
 React.useLayoutEffect(()=>{if(request)request.current=null},[request]);""")
    one(" const watch=(e,t)=>{\n  focus.current=e.currentTarget;", """ const watch=(e,t)=>{
  if(!allowed()||!t.id||t.id===exclude)return;
  focus.current=e.currentTarget;""")
    one("if(t?.id!==id||t.scope!==scope||t.observing!==true||t.seat!==null||t.legal?.length!==0||",
        "if(id===exclude||t?.id!==id||t.scope!==scope||t.observing!==true||t.seat!==null||t.legal?.length!==0||")
    one("report('');list({tables:r.tables,cursor:r.cursor});","report('');list({tables:exclude?r.tables.filter(t=>t.id!==exclude):r.tables,cursor:r.cursor});")
    a=s.index("  h('button',{className:publicOnly?'fo-watch-toggle'")
    b=s.index("   err&&h('small'",a)
    one(s[a:b],"""  publicOnly?h('button',{className:'fo-watch-toggle',type:'button','aria-label':'Watch','aria-pressed':opened,
   onClick:()=>{toggle(!opened);flip(null)}},glyph('eye'),' Watch ',glyph(opened?'chevron-up':'chevron-down')):
   ptView506(()=>{if(allowed()){toggle(!opened);flip(null)}},opened,'Watch live tables',{className:'fo-admin-toggle'}),
  opened&&h('div',{className:'fo-observers'},
   !!exclude&&h('small',{className:'pt-view-note506'},'Other tables only · Your turn clock continues'),
""")
    one("back:leave,busy:false,notice:'',act:()=>{}}):", """back:leave,busy:false,notice:'',act:()=>{},
   toolbar:!publicOnly&&allowed()&&ptView506(leave,true,'Close GOD view')}):""")
    # Revocation closes the overlay without sending a second Back to the main router.
    one('''    const consume=e=>e.stopImmediatePropagation();
    window.addEventListener('popstate',consume,{once:true,capture:true});
    setTimeout(()=>window.removeEventListener('popstate',consume,true),600);
    history.back();''','''    ptPopViewer506();''')
    one("try{history.pushState({...history.state,ptGallery501:true},'');window.addEventListener('popstate',back,true)}catch{}",
        '''try{
   history.pushState({...history.state,ptGallery501:true},'');
   if(cards)ptModalBack506=close;else window.addEventListener('popstate',back,true);
  }catch{}''')
    one('''   window.removeEventListener('popstate',back,true);
   if(d.open)d.close();
   if(history.state?.ptGallery501){''','''   if(cards&&ptModalBack506===close)ptModalBack506=null;
   window.removeEventListener('popstate',back,true);
   if(d.open)d.close();
   if(cards&&history.state?.ptGallery501)ptPopViewer506();
   else if(history.state?.ptGallery501){''')
    return s

if __name__=='__main__':
    f=Path(sys.argv[1])
    f.write_text(transform(f.read_text()))
