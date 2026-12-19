// WORLD staff control, rendered only with an active grant and server capability.
function WorldBotTables510({uid,profile,tables,filter,refresh}){
 const h=React.createElement,[open,show]=React.useState(false),[state,set]=React.useState(null);
 const [info,tell]=React.useState(''),[busy,lock]=React.useState(false),gate=React.useRef(false);
 const [active,enable]=React.useState(false),[chosen,choose]=React.useState([]),[count,target]=React.useState(2);
 const modal=React.useRef(null),[game,pick]=React.useState('ALL');
 const allowed=()=>uid===window.fb?.auth?.currentUser?.uid&&isGodUser(profile);
 const all=new Map(tables.map(t=>[t.pool,t]));
 all.set('FIVE-O',{game:'FIVE-O',pool:'FIVE-O',sb:100});
 const names={ALL:'All games',NLH:'Hold’em',OFC:'Chinese poker',DURAK:'Durak','FIVE-O':'FIVE-O'};
 const label=t=>t.game==='OFC'?(t.variant==='classic'?'Classic':'Joker')+' · '+t.point+' / point':t.game==='DURAK'?(t.variant==='perevodnoy'?'Transfer':'Classic')+' '+t.deckSize+' · '+t.buyIn:t.game==='FIVE-O'?'Classic · no chips':t.sb+' / '+t.bb;
 const included=chosen.filter(k=>k!=='FIVE-O').length,limit=state?.maxPools||12;
 const dirty=!!state&&(count!==state.target||active!==state.enabled||[...chosen].sort().join()!==[...state.keys].sort().join());
 React.useEffect(()=>{if(allowed())request(false)},[uid]);
 React.useLayoutEffect(()=>{
  if(!open)return;
  const el=modal.current;
  if(el?.showModal)el.showModal();else el?.setAttribute('open','');
  return ()=>{if(el?.open)el.close?.()};
 },[open]);
 async function request(save){
  if(gate.current||!allowed()||(save&&(!state||!dirty||(active&&!chosen.length))))return;
  gate.current=true;lock(true);tell('');
  try{
   const next=await window.fb.fx('fiveOAdmin',save?{scope:'world',action:'warm',version:state.version,enabled:active,target:count,keys:chosen}:{scope:'world',action:'warm'});
   if(!allowed())return;
   if(!Array.isArray(next?.keys)||!Array.isArray(next?.supported)||typeof next.enabled!=='boolean'||!next.version||![2,3,4].includes(next.target)||!next.keys.every(k=>next.supported.includes(k)))throw Error();
   set(next);enable(next.enabled);choose(next.keys);target(next.target);
   if(save){tell('Saved. Tables update on the next server cycle, usually within a minute.');refresh()}
  }catch(e){
   if(allowed())tell(save?'Save not confirmed. Reload settings before retrying.':'Cannot load table settings. Check access and try again.')
  }finally{lock(false);gate.current=false}
 }
 function toggle(key){
  const add=!chosen.includes(key);
  if(add&&key!=='FIVE-O'&&included>=limit)return;
  choose(add?[...chosen,key]:chosen.filter(k=>k!==key));
  if(add)enable(true);
  tell('');
 }
 const supported=state?.supported.map(k=>all.get(k)).filter(Boolean)||[];
 const known=!state||state.keys.every(k=>all.has(k));
 const groups=[...new Set(supported.map(t=>t.game))];
 const btn=(text,fn,props={})=>h('button',{type:'button',disabled:busy,onClick:fn,...props},text);
 const close=()=>{if(!gate.current){show(false);tell('')}};
 if(!allowed()||!state)return null;
 return h('div',{className:'pt510-admin',dir:'ltr'},
  btn(h(React.Fragment,null,h('i',{className:'fa-solid fa-robot','aria-hidden':true}),' Add bots'),()=>{
   pick(filter==='FIVEO'?'FIVE-O':filter==='All'?'ALL':filter);show(true);request(false)
  },{className:'pt510-manage','aria-haspopup':'dialog'}),
  open&&ReactDOM.createPortal(h('dialog',{ref:modal,className:'pt510-bots',dir:'ltr','aria-label':'WORLD bot tables',onCancel:e=>{e.preventDefault();close()}},
   h('header',null,h('div',null,h('small',null,'WORLD'),h('h2',null,'Bot tables')),btn('×',close,{'aria-label':'Close settings'})),
   state&&known&&h(React.Fragment,null,
    h('div',{className:'pt510-master'},h('strong',null,'Rotating bots'),btn(active?'On':'Off',()=>{enable(!active);tell('')},{role:'switch','aria-label':'Rotating bots','aria-checked':active})),
    h('p',null,'One table per selection. Bots rotate between hands. Human seats stay in play.'),
    h('div',{className:'pt510-controls'},h('label',null,'Game',h('select',{'aria-label':'Game',value:game,onChange:e=>pick(e.target.value)},['ALL',...groups].map(k=>h('option',{key:k,value:k},names[k]||k)))),
      h('label',null,'Bots per table',h('select',{'aria-label':'Bots per table',value:count,disabled:busy,onChange:e=>{target(+e.target.value);tell('')}},[2,3,4].map(n=>h('option',{key:n,value:n},'Up to '+n))))),
    h('small',null,included,' / ',limit,' selected · FIVE-O ',chosen.includes('FIVE-O')?'included':'off'),
    h('div',{className:'pt510-choices'},...groups.filter(k=>game==='ALL'||k===game).map(k=>h('section',{key:k},
      h('h3',null,names[k]||k),
      ...supported.filter(t=>t.game===k).sort((a,b)=>a.sb-b.sb).map(t=>{
       const on=chosen.includes(t.pool);
       return btn(h(React.Fragment,null,h('span',null,label(t)),h('b',null,on?'✓':'+')),()=>toggle(t.pool),{key:t.pool,'aria-pressed':on,disabled:busy||(!on&&t.pool!=='FIVE-O'&&included>=limit)})
      })))),
    active&&!chosen.length&&h('p',null,'Choose a table or switch off rotating bots.')),
   !known&&h('p',null,'Refresh the lobby to load the complete table list.'),
   info&&h('p',{role:'status'},info),!state&&busy&&h('p',null,'Loading tables…'),
   h('footer',null,btn('Reload',()=>request(false)),btn(busy?'Working…':active?'Save tables':'Turn off',()=>request(true),{className:'pt510-apply',disabled:busy||!known||!dirty||(active&&!chosen.length)}))
  ),document.body));
}

