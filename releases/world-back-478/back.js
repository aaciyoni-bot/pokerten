 const routeRef=React.useRef({origin:'lobby',destination:null,popping:false});
 function markCasino(place){
  try{
   if(history.state?.ptWorld===place)return;
   history.pushState({view:'world',ptWorld:place},'');
  }catch{}
 }
 function leaveFloor(){
  const nav=routeRef.current;
  report('');
  if(!nav.popping&&history.state?.ptWorld==='floor'){
   nav.destination='gallery';
   history.back();
  }else chooseGame('');
 }
 function openTab(k){
  const nav=routeRef.current;
  if(k==='casino'&&mode!=='casino')nav.origin=mode==='mtt'?'mtt':'lobby';
  if(k!=='casino'&&mode==='casino'&&history.state?.ptWorld==='gallery'){
   nav.destination=k;
   history.back();return;
  }
  send(k);
 }
 React.useLayoutEffect(()=>{
  if(mode!=='casino')return;
  const nav=routeRef.current;
  if(history.state?.ptWorld!=='floor')markCasino('gallery');
  if(atFloor)markCasino('floor');
  const onHistory=event=>{
   event.stopImmediatePropagation();
   const dest=nav.destination;nav.destination=null;
   if(atFloor){
    if(dest==='gallery'){chooseGame('');return}
    const request=frame.current?.contentWindow?.ptWorldBack;
    nav.popping=true;
    let handled=false;
    try{handled=typeof request==='function'&&request()}finally{nav.popping=false;if(!handled)markCasino('floor')}
    return
   }
   if(event.state?.ptWorld==='floor'){
    history.back();return
   }
   const target=dest||nav.origin;
   select(target);send(target)
  };
  window.ptWorldCasinoHistory=onHistory;
  return ()=>{if(window.ptWorldCasinoHistory===onHistory)delete window.ptWorldCasinoHistory}
 },[mode,!!atFloor,floorGame]);
