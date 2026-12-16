let placed=false,previousSide='playerBet';
function clearWorldHand(){
 if(!enabled||lobbySeat||room.phase!=='settled')return false;
 clearTimeout(pollTimer);clearTimeout(revealTimer);clearTimeout(nextTimer);
 stopTransfers();
 selected=[];enlarged=null;placed=false;
 const round=count,amount=lastBet;
 sitWorld({balance:wallet,token,casinoBets:choices});
 count=round;nextBet=amount;lastRenderKey='';
 render();
 return true
}
function paintPlacement(){
 if(!lobbySeat)return;
 const active=game==='baccarat'?side:game==='blackjack'?'wager':'ante';
 for(const button of document.querySelectorAll('.az-felt button[data-wager]')){
  const key=button.dataset.wager;
  if(key!==active&&game!=='baccarat'){
   button.disabled=true;button.classList.add('world-unavailable');continue
  }
  const ring=button.querySelector('.ring');
  if(!ring)continue;
  if(!('emptyFace' in ring.dataset))ring.dataset.emptyFace=ring.innerHTML;
  const show=placed&&key===active;
  button.disabled=wallet<10*nextBet;
  button.classList.toggle('placed',show);
  button.classList.toggle('posted',show);
  button.setAttribute('aria-pressed',String(show));
  button.setAttribute('aria-label',(button.querySelector('b')?.textContent||'Bet')+' · '+fmt(show?nextBet:0)+' chips');
  ring.innerHTML=show?chip(nextBet):ring.dataset.emptyFace
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('.az-felt button[data-wager]');
 if(!b||!lobbySeat)return;
 e.stopImmediatePropagation();
 if(!enabled||actionPending||inFlight||b.disabled||!choices.includes(nextBet)||wallet<10*nextBet)return;
 const key=b.dataset.wager;
 if(game==='baccarat'&&['playerBet','tieBet','bankerBet'].includes(key))side=key;
 else if(key!==(game==='blackjack'?'wager':'ante'))return;
 placed=true;enableCues();playSound('chip');nextRound()
},true);
