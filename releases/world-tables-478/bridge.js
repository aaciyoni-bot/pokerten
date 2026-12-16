let leavingView=false,lobbySeat=false;
function sitWorld(s){
 lobbySeat=true;count=0;view='hero';wallet=s.balance+(s.casinoFraction||0);
 token=s.token||'';choices=s.casinoBets?.length?s.casinoBets:[10];
 nextBet=choices.includes(10)?10:choices[0];
 table={...defaultTable,min:Math.min(...choices),max:Math.max(...choices)};
 room=emptyRoom(game);
 room.players=[{id:view,name:'You',seat:1,stack:0,ready:false,sitOut:false,hand:null,draft:Object.fromEntries(wagerKeys(game).map(k=>[k,0]))}];
 render()
}
let lastBet=10,choices=[10],side='playerBet',token='',nextBet=10,count=1,initial=true;
const host=()=>window.frameElement?.world;
function updateWorld(s,newRound){
 if(!s.casino||s.casino.game!==game)throw Error('Check your active game.');
 lobbySeat=false;const old=room;
 if(newRound)count++;
 room={...s.casino,roundNo:count}; view=room.players[0].id;
 clockOffset=(s.serverNow||room.serverNow)-Date.now();
 wallet=s.balance+(s.casinoFraction||0);
 token=s.token||'';
 choices=s.casinoBets?.length?s.casinoBets:[10];
 lastBet=s.casinoBet??10;nextBet=lastBet;
 table={...defaultTable,min:Math.min(...choices),max:Math.max(...choices)};
 const p=me();
 const d=Object.fromEntries(wagerKeys(game).map(k=>[k,0]));
 const key=game==='blackjack'?'wager':game==='baccarat'?side:'ante';
 d[key]=lastBet;
 if(p.hand)p.hand.opening=d;
 p.draft=p.draft||d;
 if(newRound||initial)selected=[];
 initial=false;
 const k=JSON.stringify([token,room.phase,room.dealer,room.board,wallet]);
 if(k!==lastRenderKey){lastRenderKey=k;captureMove(old);render()}else{updateClock();if(room.phase==='settled'&&!document.querySelector('.world-deal'))afterResult()}
 retries=0;
}
function nextRound(){
 const p=me();
 if(!p||!lobbySeat&&room.phase!=='settled')return;
 const dock=document.querySelector('.az-dock');
 if(!dock)return;
 const bets=choices.map(n=>'<button data-wager-world="'+n+'" aria-pressed="'+(nextBet===n)+'" '+(wallet<n*10?'disabled':'')+'>'+fmt(n)+'</button>').join('');
 const sides=game==='baccarat'?'<div>'+['playerBet','bankerBet','tieBet'].map((v,i)=>'<button data-side-world="'+v+'" aria-pressed="'+(side===v)+'">'+['Player','Banker','Tie'][i]+'</button>').join('')+'</div>':'';
 dock.className='az-dock shared-panel world-next';
 const net=Math.round((p.stack-10*lastBet)*100)/100;
 dock.innerHTML='<div class="world-net">'+(lobbySeat?'POKERTEN':net>0?'Won +'+fmt(net):net===0?'Push':'Net '+fmt(net))+' WORLD · '+fmt(nextBet*10)+' held on Deal</div>'+sides+'<div>'+bets+'</div><div><button class="world-deal" data-event="deal" '+(wallet<10*nextBet?'disabled':'')+'>'+(wallet<10*nextBet?'Not enough WORLD chips':(!lobbySeat&&nextBet===lastBet?'REPEAT':'DEAL')+' · '+fmt(nextBet))+'</button></div>';
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-wager-world],[data-side-world]');
 if(!b)return;
 e.stopImmediatePropagation();
 if(actionPending||inFlight)return;
 if(b.dataset.sideWorld)side=b.dataset.sideWorld;
 else nextBet=Number(b.dataset.wagerWorld);
 nextRound();
},true);
async function send(ev,quiet){
 const type=ev.type;
 if(type==='new-hand'){nextRound();return true}
 try{
  const api=host();if(!api)return false;
  let payload={};
  if(type==='deal'){
   if(!lobbySeat&&room.phase!=='settled'||wallet<nextBet*10||!choices.includes(nextBet))return false;
   payload={action:type,game,version:token,...(game==='baccarat'?{side}:{}),...(choices.length>1?{amount:nextBet}:{})};
  }else if(type!=='tick'){
   if(!['fold','play','hit','double','stand','buy-sixth','buy-dealer','accept','check','exchange','split'].includes(type)||!room.turn||room.readyAt)return false;
   payload={action:type,version:token,...(ev.mult?{amount:ev.mult}:{}),...(ev.indices?{indices:ev.indices}:{})}
  }
  const r=await api.request(payload);
  if(!enabled||!host())return false;
  if(type==='exchange'||type==='buy-sixth')selected=[];
  updateWorld(r,type==='deal');
  if(!quiet)playSound(({fold:'fold',check:'check',play:'raise',double:'raise',split:'raise',exchange:'deal','buy-dealer':'flip','buy-sixth':'deal',hit:'deal',deal:'chip'})[type]);
  return true
 }catch(e){
  retries++;notify(e?.code==='functions/failed-precondition'?e.message:'Checking the last hand. Please wait.');
  if(lobbySeat){notify('Please check your balance or return to Casino to refresh.');return false}if(type!=='tick')setTimeout(()=>{if(enabled)transact({type:'tick'},true)},900);
  return false
 }
}
