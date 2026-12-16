from pathlib import Path
import hashlib,subprocess
here=Path(__file__).parent
def read(n):return (here/n).read_text()
def sub(s,a,b):
 assert s.count(a)==1,(a[:40],s.count(a))
 return s.replace(a,b)
def span(s,a,b,v):
 i=s.index(a);j=s.index(b,i);return s[:i]+v+s[j:]
def casino(raw,html):
 s=sub(raw,"import {currentUser,call,clubId} from './api.js';","")
 s=span(s,'async function send(ev,quiet){','const tableId=',read('bridge.js')+'\n')
 s=span(s,'function storeResume(', 'async function seatAction(','''function returnToLobby(){
  if(actionPending||editing){notify("Please wait");return}
  if(!lobbySeat&&room.phase!=='settled'){notify("Finish the current hand before leaving.");return}
  enabled=false;clearTimeout(revealTimer);clearTimeout(pollTimer);clearTimeout(nextTimer);stopTransfers();stopCues();host()?.back()
 }
 function seatBar(){return ''}
 ''')
 s=span(s,'async function init(){','let started=false;',"""async function init(){
 const api=host();if(!api)return;
 enabled=true;
 try{if(!api.snapshot.casino||api.snapshot.casino.phase==="settled")sitWorld(api.snapshot);else updateWorld(api.snapshot,false);setInterval(updateClock,150);schedule()}
 catch(e){$('#shared-app').innerHTML='<div class="shared-prompt">Could not open table. <button onclick="location.reload()">Retry</button></div>'}
 }
 """)
 s=sub(s,'return change+insurance(h)+','return change+')
 s=span(s,' const add=p&&betweenHands()', ' return \'<div role="contentinfo"', " const add='';\n")
 s=span(s,"  (p?btn('+ 500", "  '<button type=\"button\" id=\"menu-guide", "")
 s=span(s," const status='<div class=\"az-session", ' const tools=clockMarkup',""" const status='<div class="az-session">POKERTEN WORLD · '+esc(names[game])+' · #'+count+'</div>';
 """)
 s=s.replace(' Casino</button>',' WORLD</button>').replace('Casino balance','WORLD balance').replace('POKERTEN CASINO','POKERTEN WORLD').replace('pt-casino-sound','pt-world-sound')
 s=span(s,' const note=bet?(p.sitOut?', ' const spot=h?activeChips', " const note=lobbySeat?'Select a chip and tap Deal':'';\n")
 s=sub(s,'if(b.dataset.wager){editWager', '''if(lobbySeat&&b.dataset.wager){
  if(game==='baccarat'&&['playerBet','bankerBet','tieBet'].includes(b.dataset.wager)){side=b.dataset.wager;nextRound()}
  else notify('Select a chip below and tap Deal.');
  return
 }
 if(b.dataset.wager){editWager''')
 s=sub(s,"chipScene(p,b,receipt);afterResult()", "chipScene(p,b,receipt);afterResult();if(lobbySeat)nextRound()")
 s=sub(s,'function schedule(delay=nextPoll()){','function schedule(delay=nextPoll()){if(lobbySeat)return;')
 s=sub(s,'if(!started){started=true;init()}else','if(!started){started=true;init()}else if(lobbySeat){render()}else')
 assert 'pkCasino'  not in s and 'clubId' not in s
 html=sub(html,'src="table.js?v=477"','src="world11.js"')
 html=sub(html,'</head>',read('style16')+'</head>')
 return {'casino/world11.js':s.encode(),'casino/world11.html':html.encode()}
def patch(raw):
 s=raw.decode()
 s=sub(s," const refresh=(silent=false)=>send(mode,",read('client.js')+" const refresh=(silent=false)=>send(mode,")
 s=sub(s,"if(paused){if(gate.current==='quiet')","if(atFloor)return; if(paused){if(gate.current==='quiet')")
 s=sub(s,"},[mode,paused]);","},[mode,paused,!!atFloor]);")
 s=sub(s,"if(!quiet){choose([]);bet('')}","""
   if(!quiet){choose([]);bet('')}""")
 s=span(s,' function dealer(){\n  const c=state.casino',' const e=state.eventInfo;',""" if(atFloor)return h('iframe',{key:'world-'+floorGame,ref:frame,title:titles[floorGame]+' · WORLD',src:'casino/world11.html?game='+encodeURIComponent(floorGame),allow:'autoplay; fullscreen',style:{position:'fixed',inset:0,zIndex:500,width:'100%',height:'100%',border:0,background:'#07131d'}});
 """)
 s=sub(s,"mode==='casino'&&dealer(),","mode==='casino'&&gallery(),")
 s=span(s,"const [side,sidePick]"," const titles=","")
 s=span(s," const startDeal=","  return h('section',{className:'wc-games'", " function gallery(){\n")
 s=span(s,",\n   chosen&&h('div',{className:'wc-shade'"," function tournament(e)",")\n }\n")
 s=sub(s,"h('small',null,(t.capacity-t.count)+' seats open'+(t.bots?' · '+t.bots+' bots':'')),","")
 s=sub(s,"className:j<t.count?'taken':''","className:''")
 s=sub(s,"   const r=await window.fb.fx('pkWorld',{op,...extra});",'''   let r;
   try{r=await window.fb.fx('pkWorld',{op,...extra})}
   catch(err){
    if(op!=='table'||!extra.action||err.code!=='functions/failed-precondition'||window.fb.auth.currentUser?.uid!==uid)throw err;
    r=await window.fb.fx('pkWorld',{op,seatId:extra.seatId});
    if(seq===sequence.current&&r.table?.phase==='idle'&&!r.table.seats.find(p=>p.me)?.ready)report('Table updated. Tap Ready to confirm.')
   }''')
 return poker(reposition(s)).encode()
def reposition(s):
 a=s.index(" if(atFloor)return h(");b=s.index("\n",a);v=s[a:b];s=s[:a]+s[b:];return sub(s," if(mode==='table'&&state.table)",v+"\n if(mode==='table'&&state.table)")
def poker(s):
 i=s.index('  const SEAT_LAYOUTS = {',s.index('function PokerTable('))
 j=s.index('  const breakClock = tour',i)
 k=s.rindex('React.createElement("div", {',0,s.index('    className: "pt-stage flex-1 relative flex items-center justify-center px-0',j))
 l=s.index(', discFx && React.createElement(DiscardFly',k)
 f=s[i:j]+'\nreturn '+s[k:l]+'))'
 f=sub(f,'!p.isBot&&React.createElement(ClubFlag,{key:isMe?user.uid:p.uid,uid:isMe?user.uid:p.uid})',"React.createElement(FlagIcon,{code:p.country||(isMe?wallet.country:'')})")
 d=s[s.index('    const minRaiseTo = Math.min(round2(',l):s.index("  })()), gs.phase === 'discard'",l)]
 d=span(d,'const minRaiseTo =','const allInTo =','const minRaiseTo=o.min;\n    ')
 d=span(d,'const controlButton=', '    return React.createElement("div", {','const controlButton=null;\n')
 d=sub(d,'disabled: dockBusy || (!!actionBot && myMaxBet <= (gs.highestBet || 0))','disabled: dockBusy || !o.canRaise')
 d=sub(d,"step: Number(setts.blinds) || 0.5","step: 1")
 d=sub(d,'setRaiseAmt(preset.unit', 'setRaiseAmt(preset.unit')
 d=sub(d,'potTo(preset.value/100)','Math.round(potTo(preset.value/100))')
 component=read('felt.js').replace('/*CONTROLS*/',d).replace('/*FELT*/',f)
 s=span(s,'  const pos=t.seats.length===2;',' const titles={ultimate:',"""  const exit=()=>send('leave',{seatId:state.seat.id,requestId:crypto.randomUUID()});
  return h(WorldClubFelt,{key:id,t,uid,profile,wallet,variant,sb,cap,tour,move,exit,busy,notice,send,now,id});
 }
 """)
 return sub(sub(s,'function WorldPlay({',component+'\nfunction WorldPlay({'),'</head>',"""<style>
 .world-club .approved-poker-material:not(.poker-rail-light){filter:brightness(1.12) saturate(.95)!important}
 .world-club .ww-top strong{color:#f9d888;letter-spacing:2px}
 .world-between{display:flex;gap:8px;max-width:450px;margin:auto}
 .world-between button{flex:1;border-radius:14px;padding:12px 4px;font-weight:bold;background:#223d59;color:white;font-size:14px}
 .world-between button:nth-child(3){background:linear-gradient(#ffd888,#e7a941);color:#171000}
 .world-between button:disabled{opacity:.5}
 </style></head>""")
if __name__=='__main__':
 import shutil
 shutil.copytree('base','test',dirs_exist_ok=True)
 for n,d in casino(read('base/casino/table.js'),read('base/casino/table.html')).items():Path('test',n).write_bytes(d)
 for x,y in [('web','testweb'),('base/index.html','test/index.html')]:Path(y).write_bytes(patch(Path(x).read_bytes()))
