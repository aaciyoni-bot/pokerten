 const [chosen,chooseGame]=React.useState('');
 const floorGame=state.casino&&state.casino.phase!=='settled'?state.casino.game:chosen;
 const atFloor=mode==='casino'&&!!floorGame;
 const frame=React.useRef(null);
 React.useLayoutEffect(()=>{
  if(!atFloor||!frame.current)return;
  const el=frame.current;
  el.world={snapshot:state,back:()=>{report('');chooseGame('')},
   request:async data=>{
    if(!el.isConnected||window.fb.auth.currentUser?.uid!==uid)throw Error();
    const r=await window.fb.fx('pkWorld',{op:'casino',...data});
    if(window.fb.auth.currentUser?.uid!==uid||r.playVersion!==1||!el.isConnected)throw Error();
    set(r);onBalance(w=>({...w,balance:r.balance,casinoFraction:r.casinoFraction}));
    return r;
   }};
  return ()=>{delete el.world}
 },[!!atFloor,uid,floorGame,state]);
