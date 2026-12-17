from pathlib import Path
import sys
HERE=Path(__file__).resolve().parent
def patch(s):
 def rep(a,b):
  nonlocal s
  assert s.count(a)==1,a
  s=s.replace(a,b)
 # Only modify the WORLD component. The same page contains all club games.
 a=s.index('function WorldPlay(');b=s.index('\n}',a)+2
 pre,post=s[:a],s[b:]
 s=s[a:b]
 rep("try{r=await window.fb.fx('pkWorld',{op,...extra})}","""try{
    const features=wallet.worldFeatures||{};
    const list=op==='mtt'&&features.tournaments===1&&!state.registered&&!extra.action;
    r=await window.fb.fx('pkWorld',{op:list?'mttList':op,...extra,...(op==='lobby'&&features.cards===1?{cardVersion:1}:{})})
   }""")
 rep("!r.table.seats.find(p=>p.me)?.ready","!(r.table.seats||r.table.players||[]).find(p=>p.me)?.ready")
 rep("[mode,paused,!!atFloor]","[mode,paused,!!atFloor,state.registered,wallet.worldFeatures?.cards,wallet.worldFeatures?.tournaments]")
 rep(" function room(t){",""" function room(t){
  if(t.kind==='card')return h(WorldCardRoom491,{t,send,seatId:state.seat.id,now,busy,notice});
""")
 rep("tour?['NLH',t.bb/2]","tour?[state.eventInfo?.game||'NLH',t.bb/2]")
 rep("'WORLD Freeroll'),h('div',{className:'xt-badges'},h('span',{className:'xt-game'},'NLH'))","e.title||'WORLD Freeroll'),h('div',{className:'xt-badges'},h('span',{className:'xt-game'},e.game||'NLH'))")
 rep("[['Entry','Free'],['Stack','30,000'],['Players',e.count+'/180'],['Format','MTT']]","[['Entry',e.buyIn?fmt(e.buyIn):'Free'],['Stack',fmt(e.startStack||30000)],['Players',e.count+'/'+(e.capacity||180)],['Format','MTT']]")
 rep("h('span',null,'8 per table'),h('span',null,'No prizes')","h('span',null,(e.seatsPerTable||8)+' per table'),h('span',null,e.buyIn?'WORLD prize pool '+fmt(e.prizePool):'No prizes')")
 rep("h('p',{className:'w18-notice'},worldDisclosure),h('button',{className:'wc-cta',disabled:busy||(e.registered?!reg&&!e.out&&!e.won:!!state.seat||!reg||e.count>=180),onClick:()=>send('mtt',{action:e.registered?'exit':'register'})},e.registered?(reg?'Unregister':'Exit'):reg?'Register free':'Registration closed')","""h('p',{className:'w18-notice'},worldDisclosure),e.prize>0&&h('p',null,'Prize '+fmt(e.prize)+' WORLD'+(e.prizeClaimed?' · credited':'')),e.prizes?.length>0&&h('p',null,'Prizes '+e.prizes.map((n,i)=>(i+1)+': '+fmt(n)).join(' · ')),h('button',{className:'wc-cta',disabled:busy||(e.registered?!reg&&!e.out&&!e.won:!!state.seat||state.registered||!reg||e.count>=(e.capacity||180)||wallet.balance<(e.buyIn||0)),onClick:()=>send('mtt',{action:e.registered?'exit':'register',...(e.eventKey?{eventKey:e.eventKey}:{})})},e.registered?(reg?'Unregister':'Exit'):reg?(e.buyIn?'Register · '+fmt(e.buyIn):'Register free'):'Registration closed')""")
 rep("['active','playing','preflop','flop','turn','river','showdown']","['active','playing','card','preflop','flop','turn','river','showdown']")
 rep("const filters=['All',...new Set(rows.map(t=>t.game))];","const filters=['All',...new Set(rows.filter(t=>t.family!=='card').map(t=>t.game))];")
 rep("if(['OFC','DURAK'].includes(filter))return","if(['OFC','DURAK'].includes(filter)&&wallet.worldFeatures?.cards!==1)return")
 rep("h('div',{className:'x-filter'},filters.map(k=>","!['OFC','DURAK'].includes(filter)&&h('div',{className:'x-filter'},filters.map(k=>")
 rep("rows.filter(t=>filter==='All'||t.game===filter)","rows.filter(t=>filter==='All'?t.family!=='card':t.game===filter)")
 rep("h('b',null,t.game+' '+fmt(t.sb)+'/'+fmt(t.bb)),occupancy(t)","h('b',null,t.game==='DURAK'?(t.variant==='perevodnoy'?'Transfer':'Classic')+' · '+t.deckSize+' cards · '+fmt(t.buyIn):t.game==='OFC'?'Chinese · '+fmt(t.point)+' / point':t.game+' '+fmt(t.sb)+'/'+fmt(t.bb)),occupancy(t)")
 rep("mode==='mtt'&&e&&tournament(e),","mode==='mtt'&&(e?tournament(e):(state.events||[]).map(tournament)),")
 s=pre+(HERE/'cards.js').read_text()+'\n'+s+post
 return s.replace('</head>','<style id="world-games491">'+(HERE/'cards.css').read_text()+'</style></head>',1)
if __name__=='__main__':
 f=Path(sys.argv[1]);f.write_text(patch(f.read_text()))
