 const [filter,setFilter]=React.useState('All'),[expanded,expand]=React.useState(null);
 function roomList(){
  const pools=new Map();
  for(const t of state.tables||[]){
   const p=pools.get(t.pool);
   if(!p||p.count>=p.capacity||t.count<t.capacity&&t.count>p.count)pools.set(t.pool,t)
  }
  const rows=[...pools.values()].sort((a,b)=>a.sb-b.sb||a.game.localeCompare(b.game));
  const filters=['All',...new Set(rows.map(t=>t.game)),'OFC','DURAK'];
  return h('section',{className:'x-list'},
   h('div',{className:'x-filter'},filters.map(k=>h('button',{key:k,'aria-pressed':filter===k,onClick:()=>{setFilter(k);expand(null);changeStack(null)}},k==='DURAK'?'Durak':k))),
   ['OFC','DURAK'].includes(filter)?h(WorldPractice,{game:filter,key:filter}):
   rows.filter(t=>filter==='All'||t.game===filter).map(t=>h('article',{key:t.pool},
    h('button',{className:'x-row','aria-expanded':expanded===t.pool,style:{'--accent':({PLO6:'#fa3867',PLO5:'#ac77ec',PLO4:'#52d6b9'})[t.game]||'#52cdff'},onClick:()=>{changeStack(null);expand(expanded===t.pool?null:t.pool)}},
    h('span',{className:'x-cards','aria-hidden':true},t.game==='NLH'?h(SuitGlyph,{s:'♠',size:'1em',color:'#101419'}):t.game.slice(-1)),
    h('b',null,t.game+' '+fmt(t.sb)+'/'+fmt(t.bb)),h('small',null,t.game==='NLH'?'No limit':'Pot limit'),
    h('span',{className:'x-range'},h('small',null,'Buy-in'),fmt(t.min)+' – '+fmt(t.max)),h('span',{className:'x-chevron'},'›')),
    expanded===t.pool&&stakes(t,true))))
 }
