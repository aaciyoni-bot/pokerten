import hashlib,base64,subprocess
from pathlib import Path
root=Path(__file__).parent
def require(test,message):
 if not test:raise ValueError(message)
def replace(s,a,b):
 require(s.count(a)==1,'Unexpected template '+a[:60])
 return s.replace(a,b)
def patch(b,native=False):
 assert hashlib.sha256(b).hexdigest()==('9651c01cb903f56b8465b11a3ab0f2280f0062f1e382c76a34b8eb8a9a0e98b8' if native else '9b0957b0785408facce21b310d47ce764de4d1516b5525454bb1df477b62f26b')
 s=b.decode()
 def sub(a,b):
  nonlocal s
  s=replace(s,a,b)
 sub('function WorldPlay({uid,',(root/'try.part').read_text()+'\nfunction WorldPlay({uid,')
 sub(next(l for l in s.splitlines() if "className:'ww-filters'" in l),'   carousel(),')
 sub(" if(mode==='table'&&state.table)return room(state.table);","")
 sub(" if(mode==='mtt'&&e?.table&&!e.out&&!e.won)return room(e.table);","")
 sub(" const color={NLH:",(root/'carousel.part').read_text()+(root/'feed.part').read_text()+(root/'blinds.part').read_text()+" if(mode==='table'&&state.table)return room(state.table);\n if(mode==='mtt'&&e?.table&&!e.out&&!e.won)return room(e.table);\n const color={NLH:")
 sub(s[s.index("   !entries.length&&label('Loading tables"):s.index(" mode==='mtt'&&e&&panel")],"   ['OFC','DURAK'].includes(game)?h(WorldPractice,{game,key:game}):stakes(),activity()),\n")
 sub("   select(op==='join'?", "   if(op==='mission'){select('lobby');report('Daily challenge · +3,000 WORLD');return}\n   select(op==='join'?")
 sub(' function dealer(){',(root/'views.part').read_text()+' function dealer(){')
 sub("return panel(label('Single player · 10 per bet · 100 WORLD chips reserved until settlement'),","if(!c)return gallery();\n  return h('div',{className:'wc-dealer'},label(titles[c.game]+' · WORLD · '+(state.casinoBet??10)),")
 sub("style:{background:'#104e5a',padding:12,borderRadius:20,textAlign:'center'}","className:'wc-felt'")
 sub("h('b',null,c.game.toUpperCase()+' · '+c.phase)","h(WBrand),label(c.phase)")
 sub("p.stack-100","p.stack-(state.casinoReserve??100)")
 sub("(!c||c.phase==='settled')&&row(...['blackjack','ultimate','novo','russian'].map(g=>act('Deal '+g,'deal',{game:g})))","c.phase==='settled'&&gallery()")
 sub(next(l for l in s.splitlines() if "mode==='mtt'&&e&&panel" in l)," mode==='mtt'&&e&&tournament(e),")
 sub(next(l for l in s.splitlines() if "className:'blue-game-picker ww-tabs'" in l),"""  h('div',{className:'blue-game-picker ww-tabs'},...[['lobby','Cash games','poker','fa-spade'],['mtt','Tournaments','tours','fa-calendar'],['casino','Casino','casino','fa-dice']].map(([k,n,id,icon])=>h('button',{key:k,className:'game-seg'+(mode===k?' active':''),'data-club-game':id,'aria-label':n,'aria-pressed':mode===k,onClick:()=>send(k)},h('span',{className:'gs-ico'},k==='lobby'?h(SuitGlyph,{s:'♠',size:'1em',color:'currentColor'}):h('i',{className:'fa-solid '+icon})),h('span',{className:'gs-label'},n)))),""")
 sub("h('div',{className:'wg-mini'},h(WArt,{kind}))","h('div',{className:'wg-mini'},h('i',{className:'fa-solid '+({daily:'fa-gift',spin:'fa-dharmachakra',scratch:'fa-ticket'})[kind],'aria-hidden':true}))")
 sub("s>0&&h('small',null,'Preview')","null")
 sub("wallet?wFormat(wallet.balance)","wallet?wFormat(wallet.balance+(wallet.casinoFraction||0))")
 sub("balance:r.balance,claims:r.claims","balance:r.balance,casinoFraction:r.casinoFraction,hands:r.hands,claims:r.claims")
 sub("label('Free WORLD chips · Separate from clubs'),","")

 sub("className:'club-lobby scrollable-content aurora-bg ww-home'},h('div',{className:'max-w-6xl mx-auto relative z-10'},header,","className:'club-lobby scrollable-content aurora-bg ww-home'},h('div',{className:'max-w-6xl mx-auto relative z-10'},state.casino&&state.casino.phase!=='settled'&&mode==='casino'?null:header,")
 sub("h('details',{className:'ww-odds'}","h('footer',{className:'ww-footer'},h('details',{className:'ww-odds'}")
 sub("row(button('Sign out',()=>{window.PokerAuthUI.pauseResume();window.fb.signOut(window.fb.auth)}))))","h('button',{onClick:()=>{window.PokerAuthUI.pauseResume();window.fb.signOut(window.fb.auth)}},'Sign out'))))")
 import json
 import gzip
 flags=json.loads(gzip.decompress((root/'flags.json.gz').read_bytes()))
 assert 'IL' in flags
 sub('function WBrand(){',(root/'flags.part').read_text().replace('__FLAGS__',json.dumps(flags))+'\nfunction WBrand(){')
 line=next(l for l in s.splitlines() if l.startswith('function WBrand()'))
 sub(line,line[:line.index('<svg')]+line[line.index('</svg>')+6:])
 line=next(l for l in s.splitlines() if 'reference-lobby-masthead' in l and 'Refresh balance' in l)
 arrow=line[line.index("h('button'"):-2]
 sub(line, "  h('div',{className:'reference-lobby-masthead'},h(WBrand)),")
 sub("h('b',null,'WORLD'),h('strong',null,wallet?", "h('b',{className:'refresh-world'},'WORLD',"+arrow+"),h('strong',null,wallet?")
 sub("h('small',null,'WORLD · FREE PLAY')","wallet&&typeof wallet.country==='string'?h(WorldFlagChoice,{uid,wallet,set}):h('small',null,'WORLD · FREE PLAY')")
 sub("React.createElement('span', {className:'truncate'}, isMe ? (user.isGuest ? user.username : 'You') : p.name)","!p.isBot&&React.createElement(ClubFlag,{key:isMe?user.uid:p.uid,uid:isMe?user.uid:p.uid}),React.createElement('span', {className:'truncate'}, isMe ? (user.isGuest ? user.username : 'You') : p.name)")
 sub("const cap=tour?8:6,addr=desktop?", "const seven=!tour&&state.seat.pool.startsWith('PLO7-'),cap=tour?8:seven?5:6,addr=seven?[[50,85],[15,61],[22,23],[78,23],[85,61]]:desktop?")
 sub('n===cap/2?', 'n===Math.floor(cap/2)?')
 sub("const title=hero?'You':'Seat '+(p.index+1);","const title=hero?'You':p.automated?p.alias:'Seat '+(p.index+1);")
 sub("h('strong',null,title),h('b',null,fmt(p.stack))","h('strong',null,h(FlagIcon,{code:p.country||(hero?wallet.country:'')}),title),h('b',null,fmt(p.stack))")
 sub("active?timeLeft(t.deadline):p.ready?", "(p.automated?'BOT · ':'')+(active?timeLeft(t.deadline):p.ready?")
 sub("fmt(p.won):p.label),","fmt(p.won):p.label)),")
 sub("(hero?' ww-own':'')","(hero?seven?' ww-own ww-seven':' ww-own':'')")
 sub("]:five?[act('Play'","]:['three','holdem','caribbean'].includes(c.game)?[act('Play','play'),act('Fold','fold')]:five?[act('Play'")
 sub("label('Dealer'),cards(c.dealer)","label(c.game==='baccarat'?'Banker':'Dealer'),cards(c.dealer)")
 sub("label('You · '+p.stack)","label((c.game==='baccarat'?'Player':'You')+' · '+fmt(p.stack))")
 sub("(p.stack-(state.casinoReserve??100))","(Math.round((p.stack-(state.casinoReserve??100))*100)/100)")
 sub("wallet.balance+(wallet.casinoFraction||0)","wallet.balance+(wallet.casinoFraction||0)")
 art='data:image/webp;base64,'+base64.b64encode((root/'world-games.webp').read_bytes()).decode()
 sub('</head>','<style id="world4785">'+(root/'refine.css').read_text()+(root/'carousel.css').read_text().replace('__WORLD_ATLAS__',art).replace('__PANTHER__','data:image/webp;base64,'+base64.b64encode((root/'panther.webp').read_bytes()).decode())+'</style></head>')
 subprocess.run(['node','--check','-'],input=s.split('<script>')[-1].split('</script>')[0].encode(),check=True)
 return s.encode()
