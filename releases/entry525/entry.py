"""Direct table entry in the WORLD cash list. The buy-in belongs to the table."""

# Older servers with exact room joins expose a separate public table reader.
# Never mix this projection with an owner view or fallback from a denied watch.
PUBLIC = r"""
async function readRoom525(room,features){
 const {id,pool,game,capacity,count,sb,bb}=room;
 if(features?.watchSeat===1){
  const r=await window.fb.fx('pkWorld',{op:'watch',pool,roomId:id});
  return watchData524(r,room);
 }
 const family=game==='OFC'?'ofc':game==='DURAK'?'durak':'poker';
 // An older reader covers active games and briefly their public showdown.
 // For a waiting room, only use the lobby's count, never invented seats.
 const lobbyOnly=()=>({
   seats:[],occupancy525:count,board:[],version:'',phase:'idle',turn:null,button:null,deadline:0,
   stock:0,pairs:[],pot:0,joinable:room.joinable!==false&&count<capacity
 });
 let r;
 try{
  r=await window.fb.fx('fiveO',{scope:'world',family,action:'worldWatch',id});
 }catch(e){
  if(['functions/not-found','functions/unimplemented'].includes(e?.code))return lobbyOnly();
  throw e;
 }
 const t=r?.table;
 if(r?.worldWatchVersion!==1||!Number.isFinite(r.serverNow)||!t||t.id!==id||t.family!==family||
     t.observing!==true||t.privileged!==false||t.game!==game||t.bb!==bb||!Array.isArray(t.seats)||
     (family!=='poker'&&(t.deckSize!==room.deckSize||t.variant!==room.variant)))throw Error();
 return watchData524({watchVersion:1,serverNow:r.serverNow,table:{...t,pool,capacity,sb,version:'',
    joinable:room.joinable!==false&&t.seats.length<capacity}},room);
}
"""
ENTRY = r"""
 function enterRoom525(t){
  if(paused||busy||watching524||window.fb.auth.currentUser?.uid!==uid)return;
  if(state.seat?.id&&state.seat.table===t.id)return send('table',{seatId:state.seat.id});
  if(typeof t.pool!=='string'||typeof t.id!=='string'||!t.id.startsWith(t.pool+'-')||
     !/^[1-9][0-9]{0,12}$/.test(t.id.slice(t.pool.length+1))||
     !['NLH','PLO4','PLO5','PLO6','PLO7','OFC','DURAK'].includes(t.game)||
     !Number.isSafeInteger(t.capacity)||t.capacity<1||t.capacity>10||
     !Number.isSafeInteger(t.count)||t.count<0||t.count>t.capacity||
     !Number.isSafeInteger(t.min)||!Number.isSafeInteger(t.max)||t.min<1||t.max<t.min){
   report(ptL518.t('This table is unavailable.'));return;
  }
  report('');expand(null);watch524(t);
 }
"""
STYLE = """
#root .w13 .x-list .pt-pool > .x-row[data-room525]{
  cursor:pointer;touch-action:manipulation;transition:border-color .14s,filter .14s
}
#root .w13 .x-list .pt-pool > .x-row[data-room525]:active{filter:brightness(1.2)}
#root .w13 .x-list .pt-pool > .x-row[data-room525]:focus-visible{
  outline:2px solid #98e8ff;outline-offset:-2px
}
#root .watch-room524 .watch-dock524 button.watch-sit524:enabled,
#root .watch-room524 .watch-sheet524 button.watch-confirm524:enabled{
  background:linear-gradient(#ffe59a,#e7a038);border-color:#ffdc8a;color:#30200a;font-weight:850
}
#root .watch-room524 .room-summary525{
 position:absolute;top:36%;left:50%;transform:translate(-50%,-50%);text-align:center;
 color:#d6eaf5;font:600 14px/1.4 system-ui,sans-serif;max-width:65%;z-index:35
}
"""

def apply(html):
    def change(a,b):
        nonlocal html
        if html.count(a)!=1:raise ValueError((a[:72],html.count(a)))
        html=html.replace(a,b,1)
    def span(start,end,replacement):
        pos=html.index(start)
        change(html[pos:html.index(end,pos)],replacement)
    span('#root .w13 .x-list .pt-pool:has(> .watch-enter524){','#root .watch-room524{',STYLE)
    change('  Object.assign(messages,{','''  Object.assign(messages,{
    "Live view unavailable":["Vista en directo no disponible","המשחק החי אינו זמין לצפייה כרגע","Прямая трансляция недоступна","المشاهدة المباشرة غير متاحة","Vue en direct indisponible"],''')
    # Keep private card-room tools and the separate tournament viewer.
    change(" if(!header&&cards&&grant.privileged)return h('div',{className:'pt-watch506'},panel(false),panel(true));",
           " if(!header&&cards)return grant.privileged?panel(true):null;")
    span("  !paused&&(mode==='mtt'&&!state.registered||mode==='lobby'&&(!hasWatch524", "    h(WorldGallery501,{key:uid+':'+mode",
         """  !paused&&(mode==='mtt'&&!state.registered||mode==='lobby'&&isGodUser(profile)&&['OFC','DURAK'].includes(filter)&&wallet.worldFeatures?.cards===1)&&
""")
    # A room can be viewed even when it has no free seats or the viewer
    # cannot buy in. The only entry that bypasses observation is a return
    # to an existing seat in this exact room.
    change(" const entries=(state.tables||[]).filter(t=>t.game===game);","")
    span(" const rail=React.useRef(null),[slot,moveSlot]=React.useState(0),[stack,changeStack]", " const [filter,setFilter]=React.useState('All'),[expanded,expand]", "")
    span(" const hasWatch524=state.worldFeatures?.watchSeat", " const [seatSort,sortSeats]",ENTRY)
    change("    h('button',{className:'x-row','data-kind':t.game,'aria-expanded':viewable524(t)?undefined:expanded===roomKey(t),'aria-haspopup':viewable524(t)?'dialog':undefined,style:",
           """    h('button',{type:'button',className:'x-row','data-kind':t.game,'data-room525':t.id,
     'aria-haspopup':state.seat?.table===t.id?undefined:'dialog',disabled:paused||busy,style:""")
    change("onClick:()=>{if(viewable524(t))return entry524(t);changeStack(null);expand(expanded===roomKey(t)?null:roomKey(t))}},","onClick:()=>enterRoom525(t)},")
    span("stars.includes(t.pool)?'★':'☆'),\n    viewable524(t)", "\n }\n if(atFloor)return h('iframe'", "stars.includes(t.pool)?'★':'☆'))))")
    if html.count('expand(null);changeStack(null)')!=3:raise ValueError('unexpected WORLD filter')
    html=html.replace('expand(null);changeStack(null)','expand(null)')
    marker="function WorldWatch524({uid,room,profile,wallet,state,busy,now,back,join}){"
    change(marker,PUBLIC+marker)
    change("    const r=await window.fb.fx('pkWorld',{op:'watch',pool:room.pool,roomId:room.id});",
           "    const view=await readRoom525(room,state.worldFeatures);")
    change("    const view=watchData524(r,room);\n","")
    change("    timer=setTimeout(read,view.phase==='idle'?3500:1800);",
           "    timer=setTimeout(read,view.occupancy525!=null?6500:view.phase==='idle'?3500:1800);")
    change(" },[uid,room.id,refresh]);"," },[uid,room.id,refresh,state.worldFeatures?.watchSeat]);")
    change("t?.blocked?'Seat unavailable':","t?.blocked||state.worldFeatures?.liveRooms!==1?'Seat unavailable':")
    change("L('Seats')+' · '+t.seats.length+'/'+room.capacity","L('Seats')+' · '+(t.occupancy525??t.seats.length)+'/'+room.capacity")
    change("canView524:true,spectator524:{back:leave,dock}","canView524:state.worldFeatures?.watchSeat===1,spectator524:{back:leave,dock}")
    change("watching524 && compactVacancy && (() => {","""watching524 && t.occupancy525!=null && h('div',{className:'room-summary525',dir:'auto',role:'status'},
     ptL518.t(t.occupancy525<2?'Waiting for players':'Live view unavailable')),
    watching524 && t.occupancy525==null && compactVacancy && (() => {""")
    change("!t.seats.length&&h('p',null,ptL518.t('Waiting for players'))","!t.seats.length&&h('p',null,ptL518.t(t.occupancy525>=2?'Live view unavailable':'Waiting for players'))")
    body=html.split("function WorldPlay({",1)[1].split("const clubArtFiles=",1)[0]
    if any(k in html for k in ('watch-enter524','watch-join524','viewable524','hasWatch524')):raise ValueError('duplicate table entry')
    if any(k in body for k in ('changeStack(', 'stakes(', "className:'wr-stakes'", "world-table-notice")):raise ValueError('inline buy-in')
    if body.count("send('join',")!=1 or "join:params=>send('join',params)" not in body:raise ValueError('join route')
    return html
