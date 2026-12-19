"""Show live, server-confirmed FIVE-O bot matches separately from payable games."""

CSS="""
#root .fo-lobby .fo-exhibition510 {
 display:flex;align-items:center;gap:10px;grid-column:1/-1;width:100%;max-width:100%;text-align:start;
 min-height:62px;margin:1px 0 9px;padding:8px 12px;border:1px solid #4b94ba;border-radius:14px;
 background:radial-gradient(ellipse at left top,#15628166,transparent 75%),linear-gradient(125deg,#0b2942,#07182a);
 box-shadow:inset 0 0 16px #199cdb24;color:#f4fbff;cursor:pointer;touch-action:manipulation
}
#root .fo-exhibition510>span{display:grid;gap:2px;min-width:0}
#root .fo-exhibition510 b{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#root .fo-exhibition510 small{display:flex;align-items:center;gap:5px;line-height:1.25;font-size:11px;color:#beeaff}
#root .fo-exhibition510 small:before{content:'';width:7px;height:7px;flex:none;border-radius:50%;background:#41e3a5;box-shadow:0 0 8px #4af9c6}
#root .fo-exhibition510 strong{margin-inline-start:auto;white-space:nowrap;color:#ffe295;font-size:14px}
#root .fo-exhibition510:focus-visible{outline:2px solid #ffe295;outline-offset:2px}
"""

def patch(s):
    def replace(old,new):
        nonlocal s
        if s.count(old)!=1:raise ValueError('unexpected FIVE-O display source '+old[:60])
        s=s.replace(old,new,1)
    replace('</head>','<style id="fo-exhibition510">'+CSS+'</style></head>')
    anchor=" const canWatch=data?.spectateVersion===1;"
    replace(anchor,anchor+"""
 const canSeeShow=world&&data?.exhibitionVersion===1;
 const showMatch=canSeeShow&&data.exhibition?.scope==='world'&&data.exhibition.exhibition===true&&
  data.exhibition.stake===0&&data.exhibition.players?.length===2&&Number.isSafeInteger(data.exhibition.expiresAt)&&
  data.exhibition.expiresAt>now?data.exhibition:null;
 React.useEffect(()=>{
   if(!showMatch||table||paused)return;
   const delay=Math.max(50,showMatch.expiresAt-Date.now()-data.offset+80);
   const timeout=setTimeout(()=>{
     tick(Date.now());
     if(!document.hidden&&!latest.current?.table)open.current('list',{},true);
   },delay);
   return()=>clearTimeout(timeout);
 },[showMatch?.expiresAt,!!table,paused]);""")
    anchor="  clubPanel(),\n  table?h('div',{className:'fo-resume'}"
    replace(anchor,"""  clubPanel(),
  canSeeShow&&!table&&!paused&&!busy&&h(FiveMonitor,{key:'exhibition-'+uid,scope,uid,publicOnly:true,showOnly:true,showMatch}),
  table?h('div',{className:'fo-resume'}""")
    replace("function FiveMonitor({scope,uid,generation,publicOnly=false,exclude,request})",
            "function FiveMonitor({scope,uid,generation,publicOnly=false,exclude,request,showOnly=false,showMatch=null})")
    anchor="  if(!opened||!allowed())return;\n  let stale=false, alarm, revision=0;"
    replace(anchor,"  if(!(showOnly?id:opened)||!allowed())return;\n  let stale=false, alarm, revision=0;")
    replace("     if(publicOnly&&!fivePublicViewValid(t))throw Error('Invalid spectator data');",
            """     if((publicOnly||t.exhibition===true)&&!fivePublicViewValid(t))throw Error('Invalid spectator data');
     if(showOnly&&(t.exhibition!==true||scope!=='world'||t.stake!==0))throw Error('Expired exhibition');""")
    replace(" const panelView=h('div',{ref:panel,className:publicOnly?'fo-monitor fo-public':'fo-monitor'},",
            """ const panelView=showOnly?(showMatch?h('button',{type:'button',className:'fo-exhibition510',ref:panel,
    onClick:e=>watch(e,showMatch),'aria-label':'Watch live bot match · No entry fee'},
    h('span',null,h('b',{dir:'auto'},showMatch.players.map(p=>p.name).join(' vs ')),
     h('small',null,err||'Live bot match · No chips')),
    h('strong',null,glyph('eye'),' Watch')):null):
  h('div',{ref:panel,className:publicOnly?'fo-monitor fo-public':'fo-monitor'},""")
    replace("Number(t.stake).toLocaleString('en-US'),' chips · ',t.options.bestOf===3?",
            "t.exhibition?'Bot match · No chips':Number(t.stake).toLocaleString('en-US')+' chips',' · ',t.options.bestOf===3?")
    replace(" const publicView=watching&&t.publicOnly===true;",
            " const publicView=watching&&t.publicOnly===true;\n const exhibition=publicView&&t.scope==='world'&&t.exhibition===true&&t.stake===0;")
    replace("     done?h('b',null,paid?(t.winner===null?",
            "     exhibition?h('b',null,done?(t.winner===null?'Draw':t.winner===i?'Winner':'Finished'):'Bot'):\n     done?h('b',null,paid?(t.winner===null?")
    replace(" const outcome=tied?(done?'Split pot':'Round tied')", " const outcome=tied?(exhibition?'Draw':done?'Split pot':'Round tied')")
    replace("  h('b',null,waiting?'Entry ':'Pot ',fmt(pot)));",
            "  exhibition?h('b',null,'Bot match'):h('b',null,waiting?'Entry ':'Pot ',fmt(pot)));")
    replace("  change?h('b',{className:tied?'':mine?'fs-plus':'fs-minus'},change)",
            "  exhibition?h('b',null,'Next match in '+left+'s'):change?h('b',{className:tied?'':mine?'fs-plus':'fs-minus'},change)")
    replace("   paid&&h('div',{className:'ft-winnings'", "   paid&&!exhibition&&h('div',{className:'ft-winnings'")
    replace("  h('p',null,'Beat the opposing hand in more columns to win. ',series?", "  exhibition?h('p',null,'This live bot match uses no chips. Most columns won takes the match. One bot rotates after each match.'):h('p',null,'Beat the opposing hand in more columns to win. ',series?")
    replace("  h('p',null,'After 30 seconds your card goes in the first available column. '", "  !exhibition&&h('p',null,'After 30 seconds your card goes in the first available column. '")
    replace("  done&&h('span',{className:'ft-awarded'", "  done&&!exhibition&&h('span',{className:'ft-awarded'")
    return s
