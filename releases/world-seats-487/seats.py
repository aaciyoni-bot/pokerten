from pathlib import Path
import json,re
def patch(p,web):
 f=p/'index.html'
 s=f.read_text()
 def replace(a,b):
  nonlocal s
  assert s.count(a)==1,a
  s=s.replace(a,b)
 if web:
  replace('name="app-version" content="485"','name="app-version" content="487"')
  replace('app-update.js?v=485','app-update.js?v=487')
  r=p/'assets/release.json'
  r.write_text(json.dumps({**json.loads(r.read_text()),'version':487},indent=2)+'\n')
 replace(' function roomList(){',""" const [seatSort,sortSeats]=React.useState('default');
 const favKey='world-stars:'+uid;
 const [stars,setStars]=React.useState(()=>{try{const a=JSON.parse(localStorage.getItem(favKey));return Array.isArray(a)?a:[]}catch{return []}});
 function star(t){
  const a=stars.includes(t.pool)?stars.filter(k=>k!==t.pool):[...stars,t.pool];
  setStars(a);try{localStorage.setItem(favKey,JSON.stringify(a))}catch{}
 }
 function roomList(){
  function occupancy(t){
   const n=t.count,cap=t.capacity;
   if(!Number.isInteger(n)||!Number.isInteger(cap)||n<0||n>cap||cap>10||cap<1)return h('span',{className:'w18-max'},'Seats —');
   const live=t.live===true||['active','playing','preflop','flop','turn','river','showdown'].includes(t.phase);
   const label=live?'LIVE':n===cap?'Full':n<2||t.phase==='idle'||t.live===false?'Waiting':'Open';
   return h(React.Fragment,null,
    h('span',{className:'w18-max'},h('small',null,'Seats'),
     h('span',{className:'pt-occupancy'},
      h('svg',{viewBox:'0 0 24 24',width:'1em',height:'1em',fill:'none',stroke:'currentColor',strokeWidth:2,'aria-hidden':true},h('path',{d:'M5 12V6Q5 3 8 3H16Q19 3 19 6V12M3 10V16H21V10M6 16V21M18 16V21M4 12H20'})),
      n+'/'+cap,h('span',{className:'pt-lights','aria-hidden':true},Array.from({length:cap},(_,i)=>h('i',{key:i,'data-used':i<n}))))),
    h('span',{className:'pt-state','data-state':label},h('i'),label))
  }
""")
 replace("   rows.filter(t=>filter==='All'||t.game===filter).map(t=>h('article',{key:t.pool},","""   h('div',{className:'pt-sort'},h('b',null,'Play Money Tables'),
    h('select',{'aria-label':'Sort tables',value:seatSort,onChange:e=>sortSeats(e.target.value)},
     Object.entries({default:'Sort',star:'★ First',high:'High blinds',low:'Low blinds',busy:'Most seated',free:'Most open'}).map(([k,v])=>h('option',{key:k,value:k},v)))),
   rows.filter(t=>filter==='All'||t.game===filter).sort((a,b)=>seatSort==='star'?Number(stars.includes(b.pool))-Number(stars.includes(a.pool)):seatSort==='busy'?b.count-a.count:seatSort==='free'?(b.capacity-b.count)-(a.capacity-a.count):seatSort==='high'?b.sb-a.sb:a.sb-b.sb).map(t=>h('article',{key:t.pool,className:'pt-pool'},""")
 a=s.index("    h('b',null,t.game),h('span',{className:'w18-max'}")
 b=s.index('    expanded===t.pool&&stakes',a)
 s=s[:a]+"""    h('b',null,t.game+' '+fmt(t.sb)+'/'+fmt(t.bb)),occupancy(t),
    h('span',{className:'x-range'},h('small',null,'Buy-in (Chips)'),fmt(t.min)+' – '+fmt(t.max))),
    h('button',{type:'button',className:'pt-star','aria-label':'Favorite '+t.game+' '+t.sb+'/'+t.bb,'aria-pressed':stars.includes(t.pool),onClick:()=>star(t)},stars.includes(t.pool)?'★':'☆'),
"""+s[b:]
 replace('</head>','<style id="world-seats487">'+Path('seats.css').read_text()+'</style></head>')
 f.write_text(s)
