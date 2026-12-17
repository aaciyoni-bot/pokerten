import base64,re
def update(s,p):
 (p/'genre.webp').write_bytes(base64.b64decode(s.split('.wx-photo{background-image:url(')[1].split('base64,')[1].split("'")[0]))
 def splice(a,b,v):
  nonlocal s
  i=s.index(a);s=s[:i]+v+s[s.index(b,i):]
 splice(' const [layout,changeLayout]', ' const [menu,toggle]'," const layout='list';\n")
 splice("...['carousel','list'].map", 'h(WorldTerms)','')
 splice("  h('div',{className:'x-nav'},...[['lobby'",'  notice&&label(notice)',"""  h('div',{className:'x-nav'},h('nav',{className:'pt-genres','aria-label':'Games'},
   ...[['lobby','Poker'],['DURAK','Durak'],['casino','Casino'],['OFC','Chinese Poker'],['mtt','Tournaments']].map(([k,n])=>
   h('button',{type:'button',key:k,'data-category':k,'aria-pressed':(mode==='lobby'&&['OFC','DURAK'].includes(filter)?filter:mode)===k,
    onClick:event=>{
     event.currentTarget.scrollIntoView({block:'nearest',inline:'center'});
     const practice=['DURAK','OFC'].includes(k);
     setFilter(practice?k:'All');expand(null);changeStack(null);
     const next=practice?'lobby':k;if(next!==mode)openTab(next);
    }},h('span',null,n))))),
""")
 splice("  mode==='lobby'&&(layout==='list'?roomList()", " mode==='mtt'&&e&&tournament(e)", "  mode==='lobby'&&roomList(),\n")
 splice("  const filters=['All',...new Set(rows.map", "   rows.filter(t=>filter", """  const filters=['All',...new Set(rows.map(t=>t.game))];
  if(['OFC','DURAK'].includes(filter))return h('section',{className:'x-list'},
   h('article',{className:'pt-practice'},h('button',{className:'pt-open','aria-expanded':expanded===filter,onClick:()=>expand(expanded===filter?null:filter)},
    h('b',null,filter==='OFC'?'Open Face Chinese':'Durak'),h('span',null,'Practice ',expanded===filter?'−':'›')),
    expanded===filter&&h(WorldPractice,{game:filter,key:filter})));
  return h('section',{className:'x-list'},
   h('div',{className:'x-filter'},filters.map(k=>h('button',{key:k,'aria-pressed':filter===k,onClick:()=>{setFilter(k);expand(null);changeStack(null)}},k))),
""")
 s=s.replace("'Max players'),fmt(t.capacity)","'Blinds'),fmt(t.sb)+' / '+fmt(t.bb)").replace("t.game+' '+fmt(t.sb)+'/'+fmt(t.bb)),h('span',{className:'w18-max'}","t.game),h('span',{className:'w18-max'}")
 s=s.replace("className: \"blue-game-picker flex items-center gap-1.5 mb-7\"","className: 'pt-genres pt-club-genres', 'aria-label':'Games'").replace("label: 'Cash games',\n    suit: '♠'","label: 'Poker',\n    suit: '♠'")
 splice('    onClick: () => setTab(g.id),\n    "aria-pressed": tab === g.id,','    className: "gs-label"',"""    onClick: e => {e.currentTarget.scrollIntoView({block:'nearest',inline:'center'});setTab(g.id)},
    "aria-pressed": tab === g.id,
    "data-category":({poker:'lobby',durak:'DURAK',ofc:'OFC',tours:'mtt'})[g.id],
  }, React.createElement("span", {
""")
 s=s.replace('function ReferenceLobbyHeader({club,','function ReferenceLobbyHeader({genreSlot,club,').replace('React.createElement(ReferenceLobbyHeader,{club:', 'React.createElement(ReferenceLobbyHeader,{genreSlot,club:').replace('  const bonusEnabled = !BONUS_GAMES_OFF && bwConf.enabled === true;', '  const [genreSlot,setGenreSlot]=React.useState(null);const bonusEnabled=false;')
 splice("      casinoVisible&&h('button',{type:'button',className:'pt-casino-open'",'      casinoVisible&&casinoAccess.setup',"""      casinoVisible&&genreSlot&&ReactDOM.createPortal(h('button',{type:'button','data-category':'casino',onClick:openCasino,disabled:casinoBusy},h('span',null,casinoBusy?'Enabling…':casinoAccess.setup?casinoLabel:'Casino')),genreSlot),
""")
 s=s.replace('  }, g.n)))), giftOpen','  }, g.n))), React.createElement("div",{ref:setGenreSlot,className:"pt-slot"})), giftOpen')
 s=s.replace('const [genreSlot,setGenreSlot]=React.useState(null);', '''const [genreSlot,setGenreSlot]=React.useState(null);
  React.useLayoutEffect(()=>{
   const rail=genreSlot?.parentElement, item=rail?.querySelector('button[aria-pressed=true]');
   if(item&&rail.scrollWidth>rail.clientWidth)rail.scrollLeft+=item.getBoundingClientRect().left-rail.getBoundingClientRect().left+(item.offsetWidth-rail.clientWidth)/2;
  },[tab,genreSlot]);''')
 return s
