from pathlib import Path
import json
def patch(p,web):
 f=p/'index.html'
 s=f.read_text()
 def replace(a,b):
  nonlocal s
  assert s.count(a)==1,a
  s=s.replace(a,b)
 if web:
  replace('name="app-version" content="488"','name="app-version" content="489"')
  replace('app-update.js?v=488','app-update.js?v=489')
  r=p/'assets/release.json'
  r.write_text(json.dumps({**json.loads(r.read_text()),'version':489},indent=2)+'\n')
 replace('function CardLobbyRow({table,user,',"""function clubRoster489(t){
 return Object.keys(t.players||{}).filter(k=>{const a=t.players[k];return a&&typeof a==='object'&&a.left!==true&&a.status!=='left'}).sort()
}
function ClubSeats489({table,user,cap,counts,stars,toggleStar}){
 const h=React.createElement,id=table.docId||table.id, roster=clubRoster489(table), n=roster.length;
 const row=isGodUser(user)&&counts?.byTable?.[id];
 const valid=row&&row.occupancyKey===JSON.stringify(roster)&&row.seated===n&&row.humans+row.bots+row.unknown===n;
 const fav=stars.includes(id);
 return h(React.Fragment,null,
  h('div',{className:'tbl-seats c489',dir:'ltr'},
   h('small',null,'Seats'),
   h('div',{className:'c489-line'},
    h('svg',{viewBox:'0 0 24 24',width:15,height:15,fill:'none',stroke:'currentColor',strokeWidth:2,'aria-hidden':true},h('path',{d:'M5 12V6Q5 3 8 3H16Q19 3 19 6V12M3 10V16H21V10M6 16V21M4 12H20'})),
    h('b',null,n+'/'+cap),
    h('div',{className:'c489-dots','aria-hidden':true},Array.from({length:Math.min(12,Number(cap))},(_,i)=>h('i',{key:i,'data-seat':i>=n?'free':valid&&i>=row.humans&&i<row.humans+row.bots?'auto':'used'}))))),
  h('button',{type:'button',className:'c489-star','aria-pressed':fav,'aria-label':'Favorite '+(table.settings?.tableName||table.settings?.gameType||table.type)+' '+id,onClick:e=>{e.stopPropagation();toggleStar(id)}},fav?'★':'☆'))
}
function CardLobbyRow({table,user,stars,toggleStar,""")
 replace("h('div',{className:'tbl-seats'},h('small',null,'Players'),h('span',null,seats.length,'/',s.maxPlayers||(table.type==='ofc'?2:4)))","h(ClubSeats489,{table,user,counts,stars,toggleStar,cap:s.maxPlayers||(table.type==='ofc'?2:4)})")
 replace("  const [tableSort,setTableSort]=useState('default');","""  const [tableSort,setTableSort]=useState('default');
  const starKey='club-stars:'+JSON.stringify([user.uid,CLUB_ID]);
  const [saved489,save489]=useState({});
  const stars=React.useMemo(()=>{if(saved489[starKey])return saved489[starKey];try{const a=JSON.parse(localStorage.getItem(starKey));if(Array.isArray(a))return a}catch{}return []},[saved489,starKey]);
  const toggleStar=id=>{if(!id)return;const a=stars.includes(id)?stars.filter(k=>k!==id):[...stars,id];save489(old=>({...old,[starKey]:a}));try{localStorage.setItem(starKey,JSON.stringify(a))}catch{}};
  const starFirst=(a,b)=>Number(stars.includes(b.docId||b.id))-Number(stars.includes(a.docId||a.id));""")
 replace("  const shownPoker = [...filteredPoker","  const shownPoker = tableSort==='stars'?[...filteredPoker].sort(starFirst):[...filteredPoker")
 replace("Object.keys(b.players||{}).length-Object.keys(a.players||{}).length:0);","clubRoster489(b).length-clubRoster489(a).length:0);")
 replace("React.createElement('option',{value:'players'},'Players')","React.createElement('option',{value:'players'},'Players'),React.createElement('option',{value:'stars'},'★ First')")
 replace('ofcTables.map(t => React.createElement(CardLobbyRow, {','ofcTables.slice().sort(starFirst).map(t => React.createElement(CardLobbyRow, {stars,toggleStar,')
 replace('durakTables.map(t=>{','durakTables.slice().sort(starFirst).map(t=>{')
 replace('React.createElement(CardLobbyRow,{key:t.docId,','React.createElement(CardLobbyRow,{stars,toggleStar,key:t.docId,')
 replace('spinTables.map(t => {','spinTables.slice().sort(starFirst).map(t => {')
 for marker in ['shownPoker.map((t,index)', 'spinTables.slice().sort(starFirst).map(t => {']:
  x=s.index(marker)
  a=s.index('React.createElement("div", {\n      className: "tbl-seats"',x)
  b=s.index('React.createElement("div", {\n      className: "tbl-main"',a)
  s=s[:x]+s[x:a].replace('Object.keys(t.players || {}).length','clubRoster489(t).length')+'React.createElement(ClubSeats489,{user,table:t,counts:godLobbyCounts,stars,toggleStar,cap}), '+s[b:]
 replace("const inHand = t.gameState && !['waiting', 'showdown'].includes(t.gameState.phase);","const inHand = liveRingTables.includes(t);")
 replace('}), "Running", h10 > 0 ?', '}), "LIVE", h10 > 0 ?')
 replace("table.status==='playing'?'Playing':table.status==='showdown'?'Results':'Waiting';","table.status==='playing'?'LIVE':table.status==='showdown'?'Results':'Waiting';")
 replace('</head>','<style>'+Path('clubs.css').read_text()+'</style></head>')
 f.write_text(s)
