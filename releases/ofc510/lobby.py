from pathlib import Path
root=Path(__file__).resolve().parent
def patch(s):
    def once(a,b):
        nonlocal s
        assert s.count(a)==1, a[:95]
        s=s.replace(a,b,1)
    once('</head>','<style id="pt510-world">'+(root/'lobby.css').read_text()+'</style>\n</head>')
    a="function WorldPlay({"
    once(a,(root/'lobby.js').read_text()+'\n'+a)
    a='  state.seat&&worldSeatReturn(state,send,busy),'
    once(a,a+"""
  !paused&&mode==='lobby'&&state.worldFeatures?.liveRooms===1&&isGodUser(profile)&&h(WorldBotTables510,{key:uid,uid,profile,tables:state.tables||[],filter,refresh:()=>refresh(true)}),""")
    # Legacy servers do not accept room identifiers. The new API binds a buy-in
    # to the selected room and rejects stale seat requests.
    once('full=seat.count>=seat.capacity;', "full=seat.joinable===false||seat.count>=seat.capacity;")
    once("send('join',{pool:seat.pool,amount:buy,requestId:crypto.randomUUID()})","send('join',{pool:seat.pool,amount:buy,requestId:crypto.randomUUID(),...(state.worldFeatures?.liveRooms===1&&seat.id?{roomId:seat.id}:{})})")
    a='  const pools=new Map();\n  for(const t of state.tables||[]){'
    once(a,"""  const pools=new Map();
  const exact=state.worldFeatures?.liveRooms===1;
  const roomKey=t=>exact&&t.id?t.id:t.pool;
  for(const t of state.tables||[]){
   if(exact&&t.id){pools.set(t.id,t);continue}""")
    once("seatSort==='high'?b.sb-a.sb:a.sb-b.sb).map(t=>h('article',{key:t.pool,className:'pt-pool'}","""seatSort==='high'?b.sb-a.sb:seatSort==='default'&&exact?
    Number(b.live===true)-Number(a.live===true)||b.count-a.count||a.sb-b.sb:a.sb-b.sb).map(t=>h('article',{key:roomKey(t),className:'pt-pool'}""")
    once("'aria-expanded':expanded===t.pool","'aria-expanded':expanded===roomKey(t)")
    once('expand(expanded===t.pool?null:t.pool)','expand(expanded===roomKey(t)?null:roomKey(t))')
    once('expanded===t.pool&&stakes(t,true)','expanded===roomKey(t)&&stakes(t,true)')
    once("h('i'),label))\n  }\n\n  const pools", """h('i'),live&&t.bots===n&&n>0&&!showBreakdown?'LIVE · Auto':label))
  }

  const pools""")
    once("id:'world-table-notice'},worldDisclosure","id:'world-table-notice'},seat.bots===seat.count&&seat.bots>0?'Computer players are playing here. You join at the next deal.':worldDisclosure")
    return s

