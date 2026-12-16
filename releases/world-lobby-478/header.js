 const [layout,changeLayout]=React.useState(()=>{try{if(localStorage.getItem('pt-world-mode')==='list')return 'list'}catch{}return 'carousel'});
 const [menu,toggle]=React.useState(false),bar=React.useRef(null);
 React.useEffect(()=>{
  if(!menu)return;
  const off=e=>{if(e.key==='Escape'||e.type==='pointerdown'&&!bar.current?.contains(e.target))toggle(false)};
  document.addEventListener('pointerdown',off);document.addEventListener('keydown',off);
  return ()=>{document.removeEventListener('pointerdown',off);document.removeEventListener('keydown',off)}
 },[menu]);
 const header=h('header',{className:'x-head'},
  h('div',{className:'x-bar',ref:bar},h('span',{role:'img','aria-label':'POKERTEN',className:'x-brand'}),
   h('button',{className:'x-menu','aria-label':'Lobby menu','aria-expanded':menu,onClick:()=>toggle(!menu)},h('i')),
   menu&&h('div',{className:'x-dropdown'},...['carousel','list'].map(k=>h('button',{className:'x-choice',key:k,'aria-pressed':layout===k,onClick:()=>{try{localStorage.setItem('pt-world-mode',k)}catch{}changeLayout(k);toggle(false)}},k==='list'?'Table list':'Table carousel',layout===k?'  ✓':'')),CLUB_ITEMS)),
  h('section',{className:'x-card'},
