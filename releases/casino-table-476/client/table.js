import {sharedGames,wagerKeys,openingTotal,EXTRA_GAMES,bjScore,insuranceLimits,emptyRoom} from './ui-values.js';
import {currentUser,call,clubId} from './api.js';
const names={ultimate:"Ultimate Texas Hold’em",novo:'Novo Poker',russian:'Russian Poker',...Object.fromEntries(Object.entries(EXTRA_GAMES).map(([k,g])=>[k,g.name]))};
const requested=new URL(location.href).searchParams.get('game'),game=sharedGames.includes(requested)?requested:'ultimate';
const $=s=>document.querySelector(s),fmt=n=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:2}),esc=s=>String(s).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[k]);
if(document.body)document.body.dataset.theme=game;
let room=emptyRoom(game),view='',denom=1,selected=[],lastToast,sound=localStorage.getItem('pt-casino-sound')!=='off',wallet=0,clockOffset=0,enabled=false,lastRenderKey='';
const labels={ante:'ANTE',trips:'TRIPS',express:game==='russian'?'BONUS':'EXPRESS',dealerBonus:'DEALER',pairPlus:'PAIR PLUS',aaBonus:'AA BONUS',wager:'WAGER',playerBet:'PLAYER',bankerBet:'BANKER',tieBet:'TIE'};
const serverTime=()=>Date.now()+clockOffset;
function me(){return room.players.find(p=>p.id===view)}
// Keep the Casino UI English without renaming the player's POKERTEN account.
function displayName(p,fallback='Player') {
 const name=String(p?.name||'').trim();
 return name&&!/\p{Script=Hebrew}/u.test(name)?name:(p?.seat?'Player '+p.seat:fallback);
}
const errors={'permission-denied':'Casino access is unavailable.','unauthenticated':'Please sign in to POKERTEN.','failed-precondition':'This action is not available right now.','resource-exhausted':'The table is full.','unavailable':'Connection unavailable. Please try again.','deadline-exceeded':'Connection timed out. Please try again.','invalid-argument':'Invalid action.','already-exists':'This request has already been processed.'};
function errorMessage(e){return errors[String(e?.code||'').replace(/^functions\//,'')]||'Action unavailable. Please try again.'}

function notify(t){$('#shared-toast').textContent=t;$('#shared-toast').classList.add('visible');clearTimeout(lastToast);lastToast=setTimeout(()=>$('#shared-toast')?.classList.remove('visible'),2500)}
// Reuse the two existing POKERTEN table banks; no lobby music or synthetic tones.
const soundMix={
 deal:[['sfx_Card_deal_single_01',.37],['sfx_Card_deal_single_03',.37],['sfx_Card_deal_single_04',.35]],
 flip:[['sfx_new_card_deal_flip_07',.92],['sfx_new_card_deal_flip_08',1.10],['sfx_new_card_deal_flip_10',1.30]],
 show:[['sfx_generic_card_flip_01',.65]],
 chip:[['sfx_bet_chip_04',.28],['sfx_chips_moving_onto_table_04',.31],['sfx_bet_chip_05',.34]],
 raise:[['sfx_chip_stacks_57',.28],['sfx_chip_stacks_60',.34]],
 check:[['sfx_check_01',.85]],fold:[['sfx_fold_r1',.92]],win:[['sfx_collect_chips',.46]]
};
let audioContext,warming,mixOutput,softChips,mutedEpoch=0,lastWarm=0;
const buffers=new Map(),sources=new Set(),soundTurn=new Map();
function stopCues(){
 mutedEpoch++;
 for(const node of sources){try{node.stop()}catch{}}
 sources.clear();
}
async function loadTableSounds(){
 const base='../assets/sounds/zynga-23-29-705/';
 const read=async(path,format)=>{
  const response=await fetch(base+path);
  if(!response.ok)throw Error('Sound unavailable');
  return response[format]();
 };
 const [catalog,...banks]=await Promise.all([read('catalog.json','json'),
  read('bank-00.bin','arrayBuffer'),read('bank-01.bin','arrayBuffer')]);
 const names=new Set(Object.values(soundMix).flat().map(([name])=>name));
 const clips=catalog.clips.filter(c=>names.has(c.name)&&c.bank<2);
 await Promise.all(clips.map(async c=>{
  const bank=banks[c.bank];
  if(!bank||bank.byteLength!==catalog.banks[c.bank].bytes||buffers.has(c.name))return;
  try{buffers.set(c.name,await audioContext.decodeAudioData(bank.slice(c.offset,c.offset+c.bytes)))}catch{}
 }));
 if(buffers.size!==names.size)throw Error('Incomplete audio');
}
function enableCues(){
 if(!sound||document.hidden)return;
 try{
  if(!audioContext){
   audioContext=new (window.AudioContext||window.webkitAudioContext)();
   mixOutput=audioContext.createGain();mixOutput.gain.value=.55;mixOutput.connect(audioContext.destination);
   softChips=audioContext.createBiquadFilter();softChips.type='highshelf';
   softChips.frequency.value=4500;softChips.gain.value=-3;softChips.connect(mixOutput);
  }
  if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});
  if(!warming&&(!lastWarm||Date.now()-lastWarm>30000)){
   lastWarm=Date.now();
   warming=loadTableSounds().catch(()=>{warming=null});
  }
 }catch{}
}
function playSound(type){
 if(!sound||document.hidden||!soundMix[type])return;
 enableCues();const ctx=audioContext,epoch=mutedEpoch,at=Date.now();
 if(!ctx)return;
 function emit(){
  if(!sound||document.hidden||epoch!==mutedEpoch||Date.now()-at>160||ctx.state!=='running')return;
  const clips=soundMix[type].filter(([name])=>buffers.has(name));
  if(!clips.length)return;
  const n=soundTurn.get(type)||0,[name,level]=clips[n%clips.length];soundTurn.set(type,n+1);
  try{
   const gain=ctx.createGain(),source=ctx.createBufferSource();
   gain.gain.value=level;source.buffer=buffers.get(name);
   source.connect(gain);gain.connect(['chip','raise','win'].includes(type)?softChips:mixOutput);
   source.onended=()=>sources.delete(source);sources.add(source);
   source.start(ctx.currentTime+(type==='win'?.22:0));
  }catch{}
 }
 if(soundMix[type].some(([name])=>buffers.has(name))&&ctx.state==='running')emit();
 else warming?.then(emit).catch(()=>{});
}
for(const ev of ['pointerdown','keydown'])document.addEventListener(ev,enableCues,{passive:true});
window.addEventListener('pagehide',stopCues);
let tripAllowance=0,pendingMove=false,pollTimer,inFlight=null,actionPending=false,retries=0,lastInput=Date.now();
const betweenHands=()=>room.phase==='betting'||room.phase==='settled';
function nextPoll(){
 if(retries)return Math.min(30000,2000*2**Math.min(retries-1,4));
 const p=me(),idle=Date.now()-lastInput;
 if(pendingMove)return idle<60000?6000:null;
 // The server advances a room only on a request. Keep following active hands
 // and ready players, but do not maintain an unattended spectator feed.
 if(!p)return idle<60000?15000:null;
 // A deadline, not an interval of writes. A single local timer draws the
 // sand; a visible seat wakes just after expiry to fetch the server's deal.
 if(room.phase==='settled')return null;
 if(hasReadyClock()){
  const left=Math.max(130,room.readyDeadline-serverTime()+65);
  return Math.min(left,p.ready?1800:3000)
 }
 if(room.phase==='betting'&&'readyDeadline' in room&&!p.sitOut&&idle<60000){
  return p.ready?1800:room.players.some(q=>q.id!==view&&!q.sitOut&&!q.virtual)?2800:5500;
 }
 if(betweenHands())return p.ready?1800:idle<60000?10000:null;
 if(room.readyAt){
  const left=Math.max(115,room.readyAt-serverTime()+45);
  // Local cards animate without waiting on or generating any extra requests.
  // Only showdown needs intermediate snapshots for protected dealer cards.
  if(room.phase!=='showdown')return left;
  if(room.dealer.every(Boolean))return left;
  return Math.min(left,Math.max(460,850-tripAllowance));
 }
 // A seat joining mid-hand can start a 30s timer on the server. Refresh the
 // visible, active solo turn sparingly instead of leaving its clock frozen.
 if(room.turn===view&&!room.deadline)return idle<60000?7500:null;
 if(room.turn===view)return Math.min(3500,Math.max(250,room.deadline-serverTime()+60));
 return 1300
}
function schedule(delay=nextPoll()){
 clearTimeout(pollTimer);
 if(!enabled||document.hidden||inFlight||actionPending||editing||delay==null)return;
 pollTimer=setTimeout(()=>transact({type:'tick'},true),delay);
}
// Preview only uncommitted chip placements. The server remains the only writer
// of wagers, balances and outcomes. Never replay a failed or ambiguous action.
let editing=null;
// Values and movements follow the acknowledged ledger. A small, bounded fan of
// physical chips represents a transfer; the exact total stays on the felt.

const earlyPaid=p=>game==='novo'&&p?.hand?.expressPaid>0?p.hand.expressPaid:0;
const hideBonus=p=>game==='novo'&&p===me()&&!p?.hand?.modified&&ownPending()&&confirmedDraft()?.express>0;
const stackText=p=>p.hand&&concealedResult()?'…':fmt(p.stack-(hideBonus(p)?earlyPaid(p):0));
function stakeFor(p,d=confirmedDraft()){
 const h=p?.hand;
 if(!h)return 0;
 if(room.phase==='settled'&&Number.isFinite(p.result?.stake))return p.result.stake;
 if(h.hands?.length)return h.hands.reduce((v,a)=>v+a.wager,0);
 if(!d)return 0;
 return openingTotal(game,d)+(h.bet||0)+(h.play||0)+(h.drawCost||0)+(h.dealerDrawCost||0)+(h.insurance||0);
}
// Presentation only. Gross returns in the closing ledger include any Express
// credit that reached the table before the decision. Never move it twice.
function receiptFor(g,h,x,draft,advance){
 const cents=n=>Math.round(100*n);
 const gross=cents(x.payout),prior=cents(advance),now=Math.max(0,gross-prior);
 const receipt={back:now/100,prior:prior/100,lost:0,earned:0,legs:[]};
 const parts=x.parts;
 if(!parts||!h||!Number.isSafeInteger(gross)||!Number.isSafeInteger(prior)||prior>gross)return receipt;
 const cost={...draft,ante:h.ante,blind:h.ante,play:h.play,bet:h.bet,insurance:h.insurance,
  drawCost:h.drawCost,dealerDrawCost:h.dealerDrawCost,wager:h.wager};
 const names={ante:'Ante',blind:'Blind',play:'Play',bet:g==='holdem'?'Call':'Play',
  insurance:'Insurance',drawCost:'Draw',dealerDrawCost:'Dealer draw',trips:'Trips',
  express:g==='novo'?'Express':'Bonus',dealerBonus:'Dealer bonus',pairPlus:'Pair Plus',aaBonus:'AA Bonus',
  playerBet:'Player',bankerBet:'Banker',tieBet:'Tie',wager:'Bet',split:'Hand 2'};
 let amounts=parts;
 if(g==='blackjack'){
  // The double amount in the ledger is pooled. Rejoin each extra stake
  // with its matching hand only if the pooled return reconciles exactly.
  const hands=h.hands;
  if(!hands?.length||hands.length>2||!(h.wager>0))return receipt;
  amounts={};
  for(const [i,hand] of hands.entries()){
   const key=i?'split':'wager',n=hand.wager/h.wager;
   if(n!==1&&n!==2)return receipt;
   cost[key]=hand.wager;
   amounts[key]=parts[key]*n;
  }
  if(hands.length===2)names.wager='Hand 1';
 }
 let risk=0,paid=0,lost=0,earned=0,prepaid=0;
 const legs=[];
 for(const key of Object.keys(names)){
  if(!Object.hasOwn(amounts,key))continue;
  const placed=cents(cost[key]??0),back=cents(amounts[key]);
  if(!Number.isSafeInteger(placed)||!Number.isSafeInteger(back)||placed<0||back<0)return receipt;
  if(!placed&&!back)continue;
  if(!placed)return receipt;
  const early=key==='express'&&prior>0;
  risk+=placed;paid+=back;
  if(early)prepaid=back;
  else if(placed>back)lost+=placed-back;
  else earned+=back-placed;
  legs.push({key,name:names[key],placed:placed/100,back:back/100,early});
 }
 // Older clients and partial snapshots can lack individual opening stakes.
 // In that case play only the known return, never guess the breakdown.
 if(risk!==cents(x.stake)||paid!==gross||prepaid!==prior||paid-risk!==cents(x.net))return receipt;
 return {...receipt,legs,lost:lost/100,earned:earned/100}
}
function receiptRow(r){
 if(!r.legs.length||r.legs.length===1&&!r.prior)return '';
 return '<div class="payout-row">'+r.legs.map(l=>{
  const delta=l.back-l.placed;
  const title=l.name+(l.early?' (already paid)':'');
  const info=title+': wagered '+fmt(l.placed)+', returned '+fmt(l.back);
  return '<span data-leg="'+l.key+'" class="'+(delta>0?'more':delta<0?'less':'same')+'" aria-label="'+info+'">'+
   '<strong>'+l.name+(l.early?' ✓':'')+'</strong><span>'+fmt(l.placed)+' <i aria-hidden="true">→</i> <b>'+fmt(l.back)+'</b></span></span>'
 }).join('')+'</div>'
}
// A bounded stack is visual shorthand; the total on its tag is authoritative,
// including half chips and hundredths. No denomination is rounded up.
function transferStack(amount){
 let n=Math.round(amount*100);
 const pieces=[];
 for(const denom of [25,10,5,1]){
  while(n>=denom*100&&pieces.length<4){pieces.push(chip(denom));n-=denom*100}
 }
 if(n%100&&pieces.length<4)pieces.push('<span class="casino-chip shared-chip fraction"><span class="casino-chip-inner">◆</span></span>');
 return '<span class="transfer-stack" aria-hidden="true">'+pieces.reverse().join('')+'</span>'
}
function receiptSpot(x,r){
 const n=r.back;
 const title=r.prior?'Paid now':n>0?'Returned':'Bet';
 const total=(n>0||r.prior)?n:x.stake;
 return '<div class="table-stake payout-spot" data-back="'+n+'" aria-label="'+title+' '+fmt(total)+' chips">'+
  (n>0?transferStack(n):'')+'<span>'+title+'</span><b>'+fmt(total)+'</b></div>'
}

function stakeMarkup(p,r){
 if(r)return receiptSpot(p.result,r);
 if(!p?.hand)return '';
 const stake=stakeFor(p);
 const n=stake||p.hand.ante||p.hand.wager;
 if(!n)return '';
 return '<div class="table-stake" aria-label="'+(stake?'Total wager ':'Base ')+fmt(n)+' chips">'+chip([25,10,5,1].find(a=>a<=n)||1)+'<b>'+(stake?'':'Base ')+fmt(n)+'</b></div>';
}
function fly(from,to,amount,route,delay=0){
 if(!(amount>=1)||!Number.isFinite(amount)||document.hidden||reduceMotion()||!document.body?.appendChild)return;
 const box=x=>(typeof x==='string'?$(x):x)?.getBoundingClientRect?.();
 const a=box(from),z=box(to);
 if(!a?.width||!z?.width)return;
 const x=a.left+a.width/2,y=a.top+a.height/2,dx=z.left+z.width/2-x,dy=z.top+z.height/2-y;
 let left=Math.floor(amount);
 for(let i=0;i<5&&left>=1;i++){
  const n=[25,10,5,1].find(d=>d<=left);left-=n;
  const el=document.createElement('span');
  if(!el.animate)return;
  el.className='chip-flight';el.dataset.route=route;el.setAttribute('aria-hidden','true');
  el.style.left=x+'px';el.style.top=y+'px';el.innerHTML=chip(n);document.body.appendChild(el);
  const side=(i%2?-1:1)*(i*7+8);
  const motion=el.animate([
   {transform:'translate(-50%,-50%) scale(.72)',opacity:0},
   {offset:.1,opacity:1},
   {offset:.5,transform:'translate(calc(-50% + '+(dx*.5+side)+'px),calc(-50% + '+(dy*.5-32)+'px)) rotate(95deg) scale(1.12)'},
   {offset:.9,opacity:1},
   {transform:'translate(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px)) rotate(205deg) scale(.68)',opacity:0}
  ],{duration:route==='place'?390:510,delay:delay+57*i,fill:'both',easing:'cubic-bezier(.25,.63,.3,1)'});
  motion.onfinish=motion.oncancel=()=>el.remove();
 }
}
function previewFlight(before,after,n){
 if(!document.querySelectorAll)return;
 for(const k of wagerKeys(game)){
  const diff=(after[k]||0)-(before[k]||0);
  if(diff>0)for(const el of document.querySelectorAll('[data-wager="'+k+'"] .ring'))fly('[data-denom="'+n+'"]',el,diff,'place');
 }
}
let paidKey='',expressKey='',initialKey='';
const fromPlayer='.shared-seat.you',pot='.table-stake',bank='.dealer-tray';
// All effects have a single round owner and are independent of deal timers,
// wallet accounting and network requests. No replays on a poll or menu render.
const motions=new Set();
let motionOwner='';
function stopTransfers(){
 for(const animation of motions)animation.cancel();
 motions.clear();
 for(const item of document.querySelectorAll?.('.chip-flight[data-amount]')||[])item.remove()
}
window.addEventListener('pagehide',stopTransfers);
window.addEventListener('resize',stopTransfers);
function sendStack(source,destination,amount,route,start,duration){
 if(!(amount>0)||!Number.isFinite(amount)||reduceMotion()||document.hidden||!document.body?.appendChild||drawer||openedGuide)return;
 const el=$(source),end=$(destination);
 const a=el?.getBoundingClientRect?.(),b=end?.getBoundingClientRect?.();
 if(!a?.width||!b?.width)return;
 const home=destination==='.hero-stack';
 // Aim at the bank's chip icon rather than the account balance or the seat.
 const originX=a.left+a.width/2,originY=a.top+a.height/2;
 const targetX=home?b.left+Math.min(b.height*.39,b.width/2):b.left+b.width/2,targetY=b.top+b.height/2;
 const token=document.createElement('span');
 if(!token.animate)return;
 token.className='chip-flight moving-pile';
 token.dataset.route=route;token.dataset.amount=amount;token.setAttribute('aria-hidden','true');
 token.style.left=originX+'px';token.style.top=originY+'px';
 token.innerHTML=transferStack(amount)+'<b>'+fmt(amount)+'</b>';
 document.body.appendChild(token);
 const dx=targetX-originX,dy=targetY-originY;
 // Keep the entire amount in frame, down to the last fraction of a chip.
 // Interpolating between safe waypoints also protects narrow phones.
 const half=token.offsetWidth/2;
 const pos=(x,y,s)=>{
  const edge=half*s+3;
  const center=Math.max(edge,Math.min(window.innerWidth-edge,originX+x));
  return 'translate(-50%,-50%) translate('+(center-originX)+'px,'+y+'px) scale('+s+')'
 };
 const across=home&&dx>0;
 // Separate the dealer's payment from forfeited chips even on a net loss.
 const midX=home?dx*.46:dx*.5+(route==='collect'?-1:1)*Math.min(64,Math.abs(dx)*.37);
 const midY=dy*.48-(home?(across?48:12):16);
 const playback=token.animate([
  {transform:pos(0,0,.55),opacity:0},
  {offset:.12,transform:pos(dx*.03,dy*.03,.9),opacity:1},
  {offset:.5,transform:pos(midX,midY,1),opacity:1},
  {offset:.8,transform:pos(dx*.91,dy*.87,.91),opacity:1},
  {transform:pos(dx,dy,.28),opacity:0}
 ],{duration,delay:start,fill:'both',easing:'cubic-bezier(.38,0,.39,1)'});
 const round=dealKey;
 motions.add(playback);
 function remove(){motions.delete(playback);token.remove()}
 playback.oncancel=remove;
 playback.onfinish=()=>{
  remove();
  if(!enabled||document.hidden||round!==dealKey||drawer||openedGuide||reduceMotion())return;
  if(home&&route==='return'&&room.phase==='settled')playSound('chip');
  if(!home&&route!=='payout')return;
  const anchor=home?$('.table-bank'):$(pot);
  if(!anchor?.animate)return;
  const pulse=anchor.animate([{filter:'brightness(1)'},{offset:.35,filter:'brightness(1.45)'},{filter:'brightness(1)'}],{duration:380});
  motions.add(pulse);pulse.oncancel=pulse.onfinish=()=>motions.delete(pulse)
 }
}
function chipScene(p,b,r){
 if(motionOwner!==dealKey||!p?.hand||drawer||openedGuide||document.hidden){stopTransfers();motionOwner=dealKey}
 if(!p?.hand||document.hidden)return;
 if(initialKey!==dealKey){
  initialKey=dealKey;
  if(room.phase==='dealing')fly(fromPlayer,pot,stakeFor(p),'opening');
 }
 if(earlyPaid(p)&&!hideBonus(p)&&b?.key==='express'&&expressKey!==dealKey){
  expressKey=dealKey;
  if(!p.hand.modified&&room.phase!=='settled'){
   sendStack(bank,pot,earlyPaid(p),'express',80,510);
   sendStack(pot,'.hero-stack',earlyPaid(p),'express-return',655,600);
  }
 }
 if(!r||room.phase!=='settled'||!p.result||pendingDealer()||paidKey===dealKey)return;
 paidKey=dealKey;
 stopTransfers();
 if(r.lost>0)sendStack(pot,bank,r.lost,'collect',35,530);
 if(r.earned>0)sendStack(bank,pot,r.earned,'payout',r.lost?420:90,610);
 if(r.back>0)sendStack(pot,'.hero-stack',r.back,'return',r.earned?(r.lost?1190:865):r.lost?740:440,760);
 if(!r.back&&r.lost>0)playSound('chip')
}

function nextDraft(d,ev){
 const draft={...d};
 if(ev.type==='clear')return Object.fromEntries(wagerKeys(game).map(k=>[k,0]));
 draft[ev.key]=(draft[ev.key]||0)+ev.value;
 if(game==='novo')for(const k of ['express','dealerBonus'])if(draft[k])draft[k]=Math.max(draft[k],draft.ante);
 return draft;
}
function matchesDraft(batch){
 const p=me();
 return enabled&&!pendingMove&&p&&room.phase==='betting'&&room.roundNo===batch.round&&view===batch.id&&
   !p.ready&&!p.sitOut&&wagerKeys(game).every(k=>(p.draft[k]||0)===(batch.confirmed[k]||0));
}
function editWager(ev){
 const p=me();
 if(!p||p.ready||p.sitOut||room.phase!=='betting'||editing?.locked||actionPending&&!editing)return;
 const batch=editing||{id:view,round:room.roundNo,confirmed:{...p.draft},preview:{...p.draft},queue:[],locked:false};
 if(batch.queue.length>=15){notify('Please wait for your chips to be placed.');return}
 if(ev.type==='ready'){
  if(!openingTotal(game,batch.preview)||!validBase(batch.preview)){notify(limitText());return}
  batch.locked=true;
 }else{
  const draft=nextDraft(batch.preview,ev),total=openingTotal(game,draft);
  if(Object.values(draft).some(v=>v>25)||game==='baccarat'&&total>25){notify('Opening limit: 25 chips.');return}
  if(baseOf(draft)>table.max){notify(limitText());return}
  if(total>p.stack){notify('Not enough table chips.');return}
  if(ev.type==='chip')previewFlight(batch.preview,draft,ev.value);
  batch.preview=draft;
  if(ev.type==='chip')playSound('chip');
 }
 // Only combine identical, adjacent, unsent increments into legal denominations.
 // Do not combine across side wagers: the Novo bonus depends on action order.
 if(ev.type==='chip'){
  let n=ev.value,cut=batch.queue.length;
  for(let i=batch.queue.length-1;i>0;i--){
   const prev=batch.queue[i];if(prev.type!=='chip'||prev.key!==ev.key)break;
   n+=prev.value;
   if([5,10,25].includes(n)){cut=i;ev={...ev,value:n}}
  }
  batch.queue.length=cut;
 }
 batch.queue.push(ev);
 if(editing){render();return}
 editing=batch;render();flushWagers(batch);
}
async function flushWagers(batch){
 try{
  while(batch.queue.length){
   const ev=batch.queue[0];
   if(!matchesDraft(batch)){notify('Table changed. Check your wager.');break}
   const expected=ev.type==='ready'?null:nextDraft(batch.confirmed,ev);
   if(!await transact(ev))break;
   batch.queue.shift();
   if(expected){
    batch.confirmed=expected;
    if(!matchesDraft(batch)){notify('Table changed. Check your wager.');break}
   }
  }
 }finally{
  editing=null;
  if(leavingView)returnToLobby();
  if(enabled&&!pendingMove&&room.phase==='betting')render();
  schedule();
 }
}
async function transact(ev,quiet=false){
 if(editing&&ev!==editing.queue[0])return false;
 const poll=ev.type==='tick';
 if(!enabled||poll&&(document.hidden||inFlight||actionPending))return false;
 if(!poll){
  if(actionPending){notify('Please wait for your previous action.');return false}
  lastInput=Date.now();actionPending=true;
 }
 clearTimeout(pollTimer);
 try{
  if(inFlight){
   const round=room.roundNo,phase=room.phase,seat=view;
   await inFlight;
   if(!enabled)return false;
   if(seat!==view||(ev.type!=='leave'&&(round!==room.roundNo||phase!==room.phase))){
    notify('Table updated. Please choose your action again.');return false
   }
  }
  if(editing&&!matchesDraft(editing)){notify('Table updated. Check your wager.');return false}
  if(ev.type==='leave'&&me()?.hand&&!betweenHands()){
   notify('Finish this hand before leaving the table.');return false
  }
  const request=send(ev,quiet);
  if(!poll&&!editing){
   const b=document.querySelector(ev.type==='join'?'[data-join="'+ev.seat+'"]':'[data-event="'+ev.type+'"]'+(ev.mult?'[data-mult="'+ev.mult+'"]':'')+(ev.amount!==undefined&&ev.type==='insurance'?'[data-amount="'+ev.amount+'"]':''));
   if(b){b.setAttribute('aria-busy','true');b.disabled=true}
  }
  inFlight=request;
  try{return await request}finally{if(inFlight===request)inFlight=null}
 }finally{
  if(!poll){
   actionPending=false;
   if(leavingView&&!editing)returnToLobby();
   const busy=document.querySelector('[aria-busy="true"]');
   if(busy){busy.removeAttribute('aria-busy');busy.disabled=false}
  }
  schedule()
 }
}
async function send(ev,quiet){
 try{
  let op=ev.type==='tick'?'poll':ev.type==='join'?'join':ev.type==='leave'?'leave':ev.type==='topup'?'topup':'action',data={clubId,game,op};
  if(ev.type==='seatPlan'){data.op=op='seatPlan';data.plan=ev.plan}
  if(op!=='poll')data.requestId=crypto.randomUUID();
  if(op==='join')data.seat=ev.seat;else if(op==='topup')data.amount=ev.amount;else if(op==='action')data.event=ev;
  if(op==='action'&&'readyDeadline' in room&&['chip','clear','ready','sit-out'].includes(ev.type)){
   data.event={...ev,roundNo:room.roundNo};
  }
  if(tableId!=='main'){data.command=op;data.op='table';data.tableId=tableId}
  const previous=openingSnapshot(),oldStake=stakeFor(me()),hadHand=!!me()?.hand;
  const start=Date.now();
  const response=await call('pkCasinoBetaGame',data);
  if(response.occupiedTableId&&validTable(response.occupiedTableId)){
   closeGuide();
   enabled=false;clearTimeout(revealTimer);
   $('#shared-app').innerHTML='<div class="shared-prompt">You already have a seat. <a href="table.html?club='+encodeURIComponent(clubId)+'&amp;game='+game+'&amp;tableId='+response.occupiedTableId+'">Return to your table</a> <button id="shared-back">Casino</button></div>';
   return false
  }
  table=response.table||defaultTable;
  if(!response.room||table.tableId!==tableId)throw {code:'failed-precondition'};
  departed=response.departed||null;
  // serverNow is sampled at transaction start. Do not add a full return trip
  // to each automatic phase, or move a live player's deadline.
  tripAllowance=Math.min(390,Math.max(0,Math.round((Date.now()-start)*.5)));
  const priorRoom=room;room=response.room;view=response.ownId||'';wallet=response.wallet;clockOffset=room.serverNow-Date.now()+(room.readyAt||room.readyDeadline?tripAllowance:0);
  pendingMove=response.pendingMove===true;
  rememberWager(ev,previous);rememberRepeat();captureMove(priorRoom);
  if(!pendingMove)storeResume(!!view);
  if(pendingMove){
   closeGuide();clearTimeout(revealTimer);lastRenderKey='';retries=0;
   $('#shared-app').innerHTML='<div class="shared-prompt">Your previous hand is finishing. Its chips will return to your original club.<br><button type="button" data-join="'+(Number(ev.seat)||1)+'" class="quiet">Retry join</button> <button type="button" id="shared-back" class="quiet">Back to Casino</button></div>';
   return false
  }
  if(ev.type==='exchange'||ev.type==='buy-sixth'||ev.type==='new-hand'||ev.type==='show')selected=[];
  const k=JSON.stringify([room.version,room.phase,room.readyDeadline,room.dealer,room.board,view,wallet,me()?.seatPlan,me()?.hand?.expressPaid,departed]);
  if(!quiet||k!==lastRenderKey){lastRenderKey=k;render()}else{updateClock();if(room.phase==='settled')afterResult()}
  if(!quiet&&hadHand&&me()?.hand&&['play','buy-sixth','exchange','buy-dealer','double','split'].includes(ev.type)){
   const diff=stakeFor(me())-oldStake;
   if(oldStake&&diff>0)fly(fromPlayer,game==='ultimate'&&$('.az-play .ring')?'.az-play .ring':pot,diff,'raise');
  }
  if(!quiet)playSound(({fold:'fold',check:'check',play:'raise',show:'show',double:'raise',
   split:'raise',exchange:'deal','buy-dealer':'flip','buy-sixth':'deal',hit:'deal',insurance:'chip'})[ev.type]);

  retries=0;
  return true
 }catch(e){
  if(ev.type==='tick'&&!lastRenderKey&&/failed-precondition/.test(e.code||'')){
   // The game endpoint already checks the account, membership and consent.
   // Only ask the gate separately if this may be a direct, first-time visit.
   try{
    const gate=await call('pkCasinoBetaGate',{clubId,op:'status'});
    if(!gate.accepted){enabled=false;location.replace('index.html?club='+encodeURIComponent(clubId));return false}
   }catch{}
  }
  retries++;
  if((!quiet||retries===1)&&!(ev.type==='new-hand'&&/failed-precondition/.test(e.code||'')))notify(errorMessage(e));
  if(/permission-denied|unauthenticated/.test(e.code||'')){closeGuide();enabled=false;$('#shared-app').innerHTML='<div class="shared-prompt">Casino access is unavailable. <a href="../">Back to POKERTEN</a></div>'}
  return false
 }
}
const tableId=new URL(location.href).searchParams.get('tableId')||'main';
const validTable=id=>id==='main'||/^[a-f0-9]{24}$/.test(id);
const defaultTable={tableId:'main',number:1,min:1,max:25};
let table=defaultTable,departed=null;
const baseOf=d=>game==='baccarat'?openingTotal(game,d):game==='blackjack'?d.wager:d.ante;
const limitText=()=>table.min===table.max?'Fixed base '+table.min:'Base limit '+table.min+'–'+table.max;
const validBase=d=>baseOf(d)>=table.min&&baseOf(d)<=table.max;
function storeResume(occupied){
 try{
  const k='pt-casino-resume:'+clubId;
  if(occupied){sessionStorage.setItem(k,JSON.stringify({game,tableId}));return}
  const entry=JSON.parse(sessionStorage.getItem(k));
  if(entry?.game===game&&entry?.tableId===tableId)sessionStorage.removeItem(k)
 }catch{}
}
let leavingView=false;
function returnToLobby(){
 if(actionPending||editing){leavingView=true;notify('Finishing your action…');return}
 leavingView=false;
 if(view)storeResume(true);
 stopTransfers();enabled=false;clearTimeout(pollTimer);clearTimeout(revealTimer);clearTimeout(nextTimer);
 location.assign('index.html?club='+encodeURIComponent(clubId))
}
function seatBar(p){
 if(!p)return '';
 const locked=editing||concealedResult();
 const button=(k,name)=>{
  const queued=p.seatPlan===k;
  return '<button type="button" data-seat-action="'+k+'" data-return="'+(k==='sit-out'&&p.sitOut)+'" aria-pressed="'+queued+'" '+(locked?'disabled':'')+'>'+(queued?'Cancel '+name.toLowerCase():name)+'</button>';
 };
 return '<div class="seat-bar">'+button('sit-out',p.sitOut?'Sit in':'Sit out')+button('stand-up','Stand up')+'</div>';
}
async function seatAction(k){
 const p=me();if(!p||editing||actionPending||concealedResult())return;
 if(p.hand&&!betweenHands()){
  if(!table.seatPlans){notify('Available after the hand on this server.');return}
  const plan=p.seatPlan===k?'cancel':k;
  if(await transact({type:'seatPlan',plan})&&me()?.hand&&!betweenHands()){
   notify(plan==='cancel'?'Seat request cancelled.':(plan==='stand-up'?'Standing up':'Sitting out')+' after this hand. Finish your turn.')
  }
  return;
 }
 if(k==='stand-up'){await transact({type:'leave'});return}
 if(!table.seatPlans&&room.phase!=='betting'){
  notify('Choose Sit out during betting.');return
 }
 await transact({type:'sit-out'});
}
function openSeats(){
 const r=departed?.result;
 const note=r?'<div class="shared-result"><div><strong>Hand #'+Number(departed.roundNo)+' · Stood up</strong><small>'+fmt(departed.stack)+' returned to Casino</small></div><b class="'+(r.net>=0?'win':'loss-text')+'">'+(r.net>0?'+':'')+fmt(r.net)+'</b></div>':'';
 const full=room.players.length>=6;
 const replaceable=full&&betweenHands()&&room.players.find(p=>p.virtual);
 if(replaceable)return note+'<button class="wide" data-join="'+replaceable.seat+'">Take a seat · 2,000 chips</button>';
 return note+'<div class="shared-prompt">'+(full?'All seats are taken':'Buy-in · 2,000 chips · '+limitText())+'</div>'+(full?'<button type="button" id="full-back" class="wide">Back to Casino</button>':'<button data-refresh="1" class="quiet refresh">Refresh seats</button>')
}

const cName=c=>({11:'J',12:'Q',13:'K',14:'A'}[c.r]||c.r)+' '+c.s;
function card(c,back=false){if(!c||back)return '<span class="card back" aria-label="Face-down card"></span>';const row=({'♠':0,'♥':1,'♦':2,'♣':3})[c.s];return '<span class="card printed" aria-label="'+esc(cName(c))+'" style="--face-x:'+((c.r-2)/12*100)+'%;--face-y:'+(row/5*100)+'%"></span>'}
function chip(n){return '<span class="casino-chip shared-chip" style="--chip-color:'+({1:'#8494a8',5:'#bf2626',10:'#2879bd',25:'#0e7a45'}[n]||'#76a9a8')+'"><span class="casino-chip-inner">'+fmt(n)+'</span></span>'}
// The server owns the cards, clock and settlement. These queues only control
// when the current viewer sees cards already present in their public view.
const modeKey='pt-casino-reveal';
let manual=localStorage.getItem(modeKey)==='manual',revealTimer=null,winKey='',dealKey='';
let heroCodes=[],faceUp=[],revealed=0,openBoard=0,shownDealer=[],nextHero=0,nextBoard=0,nextDealer=0;
let turnFX=null,manualTap=-1,discloseAt=0;
const codeOf=c=>c?String(c.r??c)+(c.s||''):'';
const boardCount=()=>Math.min(room.board.length,room.visibleBoard||0);
const ownPending=()=>faceUp.some(up=>!up);
const boardPending=()=>openBoard<boardCount();
const waitingCards=()=>ownPending()||boardPending();
const dealerVisible=i=>!!shownDealer[i]&&(!room.dealer[i]&&room.phase==='showdown'||codeOf(shownDealer[i])===codeOf(room.dealer[i]));
const dealerWaiting=()=>room.dealer.some((c,i)=>c&&!dealerVisible(i));
const mustFinish=()=>waitingCards()||dealerWaiting()||Date.now()<discloseAt;
const reduceMotion=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function syncReveal(){
 clearTimeout(revealTimer);turnFX=null;
 if(document.hidden)return;
 const p=me(),h=p?.hand,cards=h?.player||[],now=Date.now();
 const key=room.game+':'+room.roundNo+':'+view;
 const fresh=key!==dealKey;
 const reconnect=fresh&&!dealKey&&room.phase!=='dealing'&&room.phase!=='betting';
 const ending=['dealer-choice','dealer-reveal','showdown','settled'].includes(room.phase);
 if(fresh||room.phase==='betting'){
  selected=[];dealKey=key;shownDealer=[];faceUp=[];heroCodes=[];revealed=0;openBoard=0;
  nextHero=nextBoard=nextDealer=discloseAt=0;manualTap=-1;
 }
 const ids=cards.map(codeOf);
 if(ids.length!==heroCodes.length||ids.some((v,i)=>v!==heroCodes[i])){
  // Preserve only previously revealed cards, including moves between split hands.
  const known=heroCodes.filter((_,i)=>faceUp[i]);
  faceUp=ids.map(v=>{
   if(reconnect&&!manual)return true;
   const j=known.indexOf(v);
   if(j<0)return false;
   known.splice(j,1);return true;
  });
  heroCodes=ids;
  nextHero=now+(game==='blackjack'?590:560);
  selected=[];
 }
 let due=Infinity;
 const scheduleAt=t=>{due=Math.min(due,t)};
 function flip(section,index,sound){
  turnFX={section,index};playSound(sound);
 }
 if(ownPending()){
  const next=manualTap>=0&&!faceUp[manualTap]&&manualTap<cards.length?manualTap:faceUp.indexOf(false);
  if(manualTap>=0||!manual&&now>=nextHero){
   faceUp[next]=true;flip('own',next,manual?'flip':'deal');
   nextHero=now+(faceUp.filter(x=>!x).length===1?1020:850);
   nextBoard=now+750;nextDealer=now+830;
  }
  if(ownPending()&&!manual)scheduleAt(nextHero);
 }
 manualTap=-1;
 revealed=faceUp.filter(Boolean).length;
 if(reconnect&&!manual){openBoard=boardCount();if(!ending)shownDealer=room.dealer.slice()}
 if(!ownPending()&&boardPending()){
  if(!nextBoard)nextBoard=now+520;
  if(now>=nextBoard){
   flip('board',openBoard++,'flip');
   nextBoard=now+(openBoard>=3?1000:830);
   nextDealer=now+1010;
  }
  if(boardPending())scheduleAt(nextBoard);
 }
 if(!boardPending())nextBoard=0;
 // Never expose a changed dealer card in place of an already revealed one.
 for(let i=0;i<shownDealer.length;i++)if(!dealerVisible(i))shownDealer[i]=null;
 if(!waitingCards()&&dealerWaiting()){
  const i=room.dealer.findIndex((c,j)=>c&&!dealerVisible(j));
  if(!nextDealer)nextDealer=now+(ending?540:290);
  if(now>=nextDealer){
   shownDealer[i]=room.dealer[i];flip('dealer',i,'flip');
   nextDealer=now+(room.dealer.filter((c,j)=>!dealerVisible(j)).length===1?1070:895);
   if(ending)discloseAt=now+410;
  }
  if(dealerWaiting())scheduleAt(nextDealer);
 }
 // A previously exposed upcard stays face-up. Do not let a late snapshot
 // compress the remaining reveal into a single render.
 if(!ending&&!dealerWaiting()&&!waitingCards())nextDealer=0;
 if(now<discloseAt)scheduleAt(discloseAt);
 if(!mustFinish()&&room.phase==='settled'&&p?.result?.net>0&&p.result.payout>earlyPaid(p)&&winKey!==key){winKey=key;playSound('win')}
 if(Number.isFinite(due)){
  revealTimer=setTimeout(()=>{if(enabled&&!document.hidden)render()},Math.max(20,due-now));
 }
}
function flipScene(){
 if(!turnFX||reduceMotion()||!document.querySelectorAll)return;
 const {section,index}=turnFX;
 const sel=section==='own'?'.shared-own .card':section==='board'?'.shared-board .card':'.shared-dealer-cards .card';
 const node=document.querySelectorAll(sel)[index];
 if(!node?.animate||node.classList.contains('back'))return;
 const front=node.getBoundingClientRect();
 const back=document.createElement('span');
 back.className='card back face-turn';back.setAttribute('aria-hidden','true');
 back.style.cssText='position:fixed;left:'+front.x+'px;top:'+front.y+'px;width:'+front.width+'px;height:'+front.height+'px;pointer-events:none;z-index:4';
 const app=$('#shared-app');app.appendChild(back);
 const t=manual&&section==='own'?128:170;
 const a=back.animate([{transform:'perspective(500px) rotateY(0)'},{transform:'perspective(500px) rotateY(-89deg) scale(1.08)'}],{duration:t,easing:'ease-in',fill:'forwards'});
 a.onfinish=a.oncancel=()=>back.remove();
 node.animate([{transform:'perspective(500px) rotateY(90deg) scale(1.08)'},{transform:'perspective(500px) rotateY(-5deg) scale(1.035)',offset:.78},{transform:'none'}],{delay:t-6,duration:t+63,easing:'ease-out',fill:'backwards'});
}
function revealButton(){
 return '<button id="reveal-mode" type="button" aria-label="Card reveal: '+(manual?'Manual. Switch to Auto':'Auto. Switch to Manual')+'" aria-pressed="'+manual+'"><i aria-hidden="true"></i>'+(manual?'Manual':'Auto')+'</button>'
}
function revealBar(){
 const total=faceUp.length;
 const hand=ownPending();
 const progress=hand?(revealed+' / '+total):boardPending()?(openBoard+' / '+boardCount()):'';
 if(hand&&manual)return '<div class="reveal-strip"><span>Tap a card to turn it over</span><button type="button" id="reveal-next" class="primary wide">Reveal next <b>'+progress+'</b></button></div>';
 return '<div class="reveal-strip"><strong class="dealing-caption">'+(hand?'Your cards':boardPending()?'Board':'Dealer')+(progress?' &nbsp; '+progress:'')+'</strong><div class="reveal-progress" aria-hidden="true">'+Array.from({length:hand?total:boardPending()?boardCount():room.dealer.length},(_,i)=>'<i class="'+((hand?faceUp[i]:boardPending()?i<openBoard:dealerVisible(i))?'up':'')+'"></i>').join('')+'</div></div>';
}

// Display only. The server alone settles the hand. Pass *revealed* cards only.
function ptVisibleRank(game,player,board=[]){
 if(!Array.isArray(player)||!Array.isArray(board))return null;
 const community=game==='ultimate'||game==='holdem',three=game==='three';
 if(community){
  if(player.length!==2||board.length<3||board.length>5)return null;
 }else{
  if(board.length)return null;
  if(three){if(player.length!==3)return null}
  else if(game==='novo'||game==='russian'){if(player.length!==5&&player.length!==6)return null}
  else if(game!=='caribbean'||player.length!==5)return null;
 }
 const cards=player.concat(board),seen=new Set();
 for(const c of cards){
  if(!Number.isInteger(c?.r)||c.r<2||c.r>14||!['♠','♥','♦','♣'].includes(c.s))return null;
  const id=c.r+c.s;if(seen.has(id))return null;seen.add(id);
 }
 const names=three?['High card','Pair','Flush','Straight','Three of a kind','Straight flush']:
  ['High card','One pair','Two pair','Three of a kind','Straight','Flush','Full house','Four of a kind','Straight flush','Royal flush'];
 let best=null;
 function evaluate(ids){
  const counts=new Map();
  for(const i of ids){const r=cards[i].r;counts.set(r,1+(counts.get(r)||0))}
  const ranks=[...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a)||b-a);
  const high=ranks[0],n=counts.get(high),n2=counts.get(ranks[1]),len=ids.length;
  const flush=ids.every(i=>cards[i].s===cards[ids[0]].s);
  const straight=ranks.length!==len?0:high-ranks[len-1]===len-1?high:high===14&&ranks[1]===len?len:0;
  const rank=three?
   (flush&&straight?5:n===3?4:straight?3:flush?2:n===2?1:0):
   (flush&&straight?straight===14?9:8:n===4?7:n===3&&n2===2?6:flush?5:straight?4:n===3?3:n===2?n2===2?2:1:0);
  // Compare equal categories using groups first and kickers in descending order.
  let score=rank;
  for(let j=0;j<len;j++)score=score*15+(straight?(j===0?straight:0):(ranks[j]||0));
  if(best&&best.score>=score)return;
  const repeated=rank===1||(three?rank===4:rank===2||rank===3||rank===7);
  const indices=ids.filter(i=>i<player.length&&(!repeated||counts.get(cards[i].r)>1));
  const vector=[rank,...(straight?[straight]:ranks)];
  const groups=rank===0?0:!repeated?-1:!three&&rank===2?2:1;
  const core=ids.filter(i=>rank===0?cards[i].r===high:!repeated||counts.get(cards[i].r)>1);
  best={rank,high,score,indices,name:names[rank],vector,groups,core,used:ids};
 }
 if(three)evaluate([0,1,2]);
 else{
  const n=cards.length;
  for(let a=0;a<n-4;a++)for(let b=a+1;b<n-3;b++)for(let c=b+1;c<n-2;c++)
   for(let d=c+1;d<n-1;d++)for(let e=d+1;e<n;e++)evaluate([a,b,c,d,e]);
 }
 return best;
}
// Display only: match the server's settled comparison to the cards actually
// visible to this viewer. Neither side bets nor net determine the better hand.
const pip=r=>({11:'J',12:'Q',13:'K',14:'A'}[r]||String(r));
const rangeOf=cards=>cards.map((_,i)=>i);
const rankPlural=r=>({11:'Jacks',12:'Queens',13:'Kings',14:'Aces'}[r]||r+'s');
function describeRank(a,three){
 const [r,v,w]=a.vector,n=pip(v),plural=rankPlural(v);
 if(!r)return n+' high';
 if(r===1)return 'Pair of '+plural;
 if(three&&r===4||!three&&r===3)return 'Three '+plural;
 if(!three&&r===2)return plural+' & '+rankPlural(w);
 if(!three&&r===7)return 'Four '+plural;
 if(!three&&r===6)return plural+' full of '+rankPlural(w);
 if(r===9)return 'Royal flush';
 return n+'-high '+a.name.toLowerCase()
}
function explainResult(g,h,board,dealer,x){
 if(!x||!h||h.folded||x.outcome==='Folded'||!sharedGames.includes(g))return null;
 const hero=h.player;
 if(![hero,board,dealer].every(Array.isArray)||!hero.length||!dealer.length)return null;
 const all=[...hero,...board,...dealer];
 if(!all.every(c=>Number.isInteger(c?.r)&&c.r>=2&&c.r<=14&&['♠','♥','♦','♣'].includes(c.s)))return null;
 if(g!=='baccarat'&&new Set(all.map(codeOf)).size!==all.length)return null;
 const community=g==='holdem'||g==='ultimate',three=g==='three';
 if(board.length!==(community?5:0))return null;
 const out={own:[],dealer:[],board:[],text:'',side:'none'};
 const accurate=(u,v)=>!Array.isArray(v)||v.length===u.length&&v.every((k,i)=>k===u[i]);
 const agrees=cmp=>x.cmp==null||x.cmp===cmp;
 if(g==='baccarat'){
  if([hero,dealer].some(c=>c.length<2||c.length>3))return null;
  const value=cards=>cards.reduce((s,c)=>s+(c.r===14?1:c.r>=10?0:c.r),0)%10;
  const p=value(hero),d=value(dealer),cmp=Math.sign(p-d);
  if(!agrees(cmp)||!accurate([0,p],x.player)||!accurate([0,d],x.dealer))return null;
  if(cmp>=0)out.own=rangeOf(hero);
  if(cmp<=0)out.dealer=rangeOf(dealer);
  out.side=cmp===0?'tie':cmp>0?'player':'banker';
  out.text='Player '+p+' · Banker '+d;
  if(!cmp)out.info=x.parts?.tieBet>0?'Tie bet pays 8:1':'Wager returned';
  else if(cmp>0&&x.parts?.playerBet>0)out.info='Player bet pays 1:1';
  else if(cmp<0&&x.parts?.bankerBet>0)out.info='Banker bet pays 0.95:1';
  else out.info='Wager lost';
  return out
 }
 if(g==='blackjack'){
  const hands=h.hands?.length?h.hands:[{cards:hero}];
  if(!Array.isArray(hands)||hands.length>2||dealer.length<2||hands.some(a=>!Array.isArray(a?.cards)||a.cards.length<2))return null;
  const flat=hands.flatMap(a=>a.cards);
  if(flat.length!==hero.length||!flat.every((c,i)=>codeOf(c)===codeOf(hero[i])))return null;
  const d=bjScore(dealer),scores=hands.map(a=>bjScore(a.cards)),dn=d===21&&dealer.length===2;
  if(!accurate([0,scores[0]],x.player)||!accurate([0,d],x.dealer))return null;
  const labels=scores.map((p,i)=>{
   const natural=hands.length===1&&hands[i].cards.length===2&&p===21;
   return p>21?'Bust':dn?(natural?'Push':'Lose'):natural?'Blackjack':d>21||p>d?'Win':p===d?'Push':'Lose'
  });
  if(x.outcome&&x.outcome!==labels.join(' / '))return null;
  const winning=labels.map(k=>k==='Win'||k==='Blackjack'),loss=labels.map(k=>k==='Lose'||k==='Bust');
  let cursor=0;
  out.split=hands.map((a,i)=>{
   const mark=loss[i]?[]:rangeOf(a.cards);
   out.own.push(...mark.map(j=>cursor+j));cursor+=a.cards.length;return mark
  });
  if(!winning.some(Boolean)&&d<=21)out.dealer=rangeOf(dealer);
  out.labels=labels;
  out.pushCards=[];
  let offset=0;
  for(const [i,a] of hands.entries()){
   if(labels[i]==='Push')out.pushCards.push(...rangeOf(a.cards).map(k=>k+offset));
   offset+=a.cards.length;
  }
  if(hands.length===1)out.info=labels[0]==='Blackjack'?'Blackjack pays 3:2':labels[0]==='Push'?'Wager returned':
   labels[0]==='Bust'?'Over 21':dn?'Dealer has blackjack':d>21?'Dealer busts':
   scores[0]>d?'Closer to 21':'Dealer closer to 21';
  out.side=winning.every(Boolean)?'own':loss.every(Boolean)?'dealer':labels.every(k=>k==='Push')?'tie':'mixed';
  out.text='You '+scores.join(' / ')+' · Dealer '+d+(d>21&&!loss.every(Boolean)?' (bust)':dn?' (blackjack)':'');
  return out
 }
 const local=community?2:three?3:5;
 if(dealer.length!==local||hero.length!==local&&!(hero.length===6&&['novo','russian'].includes(g)))return null;
 const us=ptVisibleRank(g,hero,board),them=ptVisibleRank(g,dealer,board);
 if(!us||!them||!accurate(us.vector,x.player))return null;
 const splitIndices=(n,ids)=>ids.filter(i=>i>=n).map(i=>i-n);
 if(g==='novo'&&x.outcome==='Instant win'&&us.rank>=8){
  out.own=us.core;out.side='own';out.text=us.name;return out
 }
 // In Novo/Russian another player can replace the dealer's high card.
 // A non-buyer is settled against the original, sometimes no longer visible.
 if(g!=='ultimate'&&(x.qualifies===false||/does not qualify/.test(x.outcome||''))){
  out.text=describeRank(us,three)+' · '+(g==='holdem'?'Call':'Play')+' returned';
  return out
 }
 if(!accurate(them.vector,x.dealer))return null;
 const cmp=Math.sign(us.score-them.score);
 if(!agrees(cmp)||x.outcome==='Player wins'&&cmp!==1||x.outcome==='Dealer wins'&&cmp!==-1||x.outcome==='Push'&&cmp!==0)return null;
 out.side=cmp===0?'tie':cmp>0?'own':'dealer';
 const [top,low]=cmp<0?[them,us]:[us,them],v=top.vector,w=low.vector;
 const common=top.rank===low.rank;
 const diff=v.findIndex((k,i)=>k!==w[i]);
 const kicker=common&&diff>0&&diff>top.groups&&top.groups>=0;
 const first=describeRank(top,three),second=describeRank(low,three);
 const boardOnly=community&&cmp===0&&ptVisibleRank('caribbean',board)?.score===us.score;
 if(boardOnly){out.board=rangeOf(board);out.text='Board plays · '+first;return out}
 if(!cmp)out.text=first+' · Same best hand';
 else if(kicker){
  const decisive=pip(v[diff]),other=pip(w[diff]);
  out.text=(top.rank?first+' · ':diff>1?pip(v[1])+' high · ':'')+
    decisive+(diff>1?' kicker':' high')+' beats '+other;
 }else if(common&&first===second&&diff>0)out.text=top.name+' · '+pip(v[diff])+' beats '+pip(w[diff]);
 else if(top.rank===(!three?3:4)&&low.rank===1)out.text=first+' beat a pair of '+rankPlural(w[1]);
 else out.text=first+' vs '+second;
 if(g==='ultimate'&&x.qualifies===false)out.text+=' · Ante returned';
 if((g==='novo'||g==='russian')&&cmp>0&&x.combinations?.secondary===0)out.text+=' · A-K pays extra';
 function mark(rank,cards,key){
  const ids=rank.rank===0&&kicker?[]:rank.core.slice();
  if(kicker){
   const i=rank.used.find(i=>(cards[i]||board[i-cards.length])?.r===v[diff]);
   if(i!=null&&!ids.includes(i))ids.push(i);
  }
  out[key]=ids.filter(i=>i<cards.length).sort((a,b)=>a-b);
  out.board.push(...splitIndices(cards.length,ids))
 }
 if(cmp>=0)mark(us,hero,'own');
 if(cmp<=0)mark(them,dealer,'dealer');
 out.board=[...new Set(out.board)].sort((a,b)=>a-b);
 return out
}

function handLabel(game,player,board=[]){
 const rank=ptVisibleRank(game,player,board);
 if(game==='novo'&&rank&&player.some(c=>c.r===14)&&player.some(c=>c.r===13)){
  if(rank.rank===0)return 'Ace–King';
  if(rank.rank===1)return 'One pair + A-K';
 }
 return rank?.name||'';
}
// For Novo/Russian, supply the original five and the confirmed opening draft.
// Save the result across draws; never evaluate an exchanged hand as the original.
// AA Bonus is only secured after a confirmed call; pass the hand's bet and folded fields.
function bonusFor(game,player,board=[],draft={}){
 let key,label;
 switch(game){
  case 'novo':key='express';label='Express Bonus';break;
  case 'russian':key='express';label='Russian Bonus';break;
  case 'three':key='pairPlus';label='Pair Plus';break;
  case 'ultimate':key='trips';label='Trips';break;
  case 'holdem':key='aaBonus';label='AA Bonus';break;
  default:return null;
 }
 const stake=draft?.[key];
 if(!Number.isInteger(stake)||stake<1||stake>25)return null;
 if((game==='novo'||game==='russian')&&(player?.length!==5||draft.modified||draft.drawCost>0))return null;
 if(game==='ultimate'&&board?.length!==5)return null;
 if(game==='holdem'){
  if(!Number.isSafeInteger(draft.bet)||draft.bet<2||draft.folded!==false||!Array.isArray(board))return null;
  board=board.slice(0,3);
 }
 const hand=ptVisibleRank(game,player,board);
 if(!hand)return null;
 let {rank,name,indices}=hand,odds=0;
 if(game==='novo'){
  // Highest single applicable return: picture cards can outrank a full house.
  const akq=[14,13,12].map(r=>player.findIndex(c=>c.r===r));
  const red=c=>c.s==='♥'||c.s==='♦';
  if(rank>=7)odds=250;
  else if(player.every(c=>c.r>=11&&c.r<=13)){odds=120;name='Five picture cards';indices=[0,1,2,3,4]}
  else if(rank>=3)odds=[8,30,60,100][rank-3];
  else if(akq.every(i=>i>=0)){odds=5;name='A · K · Q';indices=akq.sort((a,b)=>a-b)}
  else if(player.every(c=>red(c)===red(player[0]))){odds=2;name='All one colour';indices=[0,1,2,3,4]}
 }else if(game==='russian')odds=[0,0,0,25,40,50,70,200,500,1000][rank];
 else if(game==='three')odds=[0,1,4,5,30,40][rank];
 else if(game==='ultimate')odds=[0,0,0,3,4,7,8,30,40,50][rank];
 else if(rank>=2||rank===1&&hand.high===14)odds=[0,7,7,7,7,20,30,40,50,100][rank];
 return odds?{name,label,odds,stake,profit:stake*odds,paid:stake*(odds+1),indices,key}:null;
}

// The table receives only the viewer's own private cards. Never count an
// unconfirmed local chip tap and never infer a side wager from the ante.
let opening=null,firstBonus=null,celebrated='',drawer='',dealerIndex=0,studioAt=0;
function rememberWager(ev,previous){
 const p=me();
 if(!p){opening=null;firstBonus=null;return}
 if(room.phase==='betting'){
  firstBonus=null;
  opening=null;
  return;
 }
 if(previous){
  firstBonus=null;
  opening=(ev.type==='ready'||previous.ready)?previous:null;
 }
 if(!opening)return;
 const h=p.hand,d=opening.draft;
 // Reject stale snapshots (e.g. a second device changed the opening bet).
 // The table balance already excludes the opening and subsequent wagers.
 const charged=h?.hands?.length?h.hands.reduce((v,a)=>v+a.wager,0):openingTotal(game,d)+(h?.bet||0)+(h?.play||0)+(h?.drawCost||0)+(h?.dealerDrawCost||0)+(h?.insurance||0);
 const actual=room.phase==='settled'?p.result?.stake:opening.stack-p.stack+earlyPaid(p);
 if(!h||opening.id!==view||opening.round!==room.roundNo||(h.ante||0)!==(d.ante||0)||
    !Number.isFinite(actual)||Math.round(actual*100)!==Math.round(charged*100)){
  opening=null;firstBonus=null;
 }
}
function openingSnapshot(){
 const p=me();
 if(!p||room.phase!=='betting'||!p.draft||!openingTotal(game,p.draft))return null;
 return {id:view,round:room.roundNo+1,draft:{...p.draft},ready:p.ready,stack:p.stack}
}
const sideName={express:game==='russian'?'Bonus':'Express Bonus',dealerBonus:'Dealer bonus',trips:'Trips',aaBonus:'AA Bonus',pairPlus:'Pair Plus'};
const pendingDealer=()=>mustFinish();
const concealedResult=()=>room.phase==='settled'&&pendingDealer();
const visibleParts=p=>room.phase==='settled'&&!pendingDealer()?p?.result?.parts:null;
const confirmedDraft=()=>me()?.hand?.opening||(opening?.id===view&&opening.round===room.roundNo?opening.draft:null);
function sideWagers(p,b){
 const h=p?.hand;
 if(!h||room.phase==='betting')return '';
 const locked=confirmedDraft(),parts=visibleParts(p);
 // Display stakes and gross returns separately; a returned insurance stake
 // is not profit. A reconnect may supply only the server's paid amounts.
 return Object.entries({...sideName,insurance:'Insurance'}).map(([key,label])=>{
  const stake=key==='insurance'?h.insurance:locked?.[key];
  const paid=key==='express'&&earlyPaid(p)&&!hideBonus(p)?earlyPaid(p):parts?.[key],won=b?.key===key?b.paid:null;
  if(!(stake>0)&&!(paid>0))return '';
  const amount=stake>0?' <b>'+fmt(stake)+'</b>':'';
  const outcome=Number.isFinite(paid)?' · Paid <b>'+fmt(paid)+'</b>':
    won>0&&stake>0?(b.odds?' · '+fmt(b.odds)+':1':'')+' · Returns <b>'+fmt(won)+'</b>':'';
  return '<span>'+label+amount+outcome+'</span>';
 }).join('');
}
function awardFor(p){
 const h=p?.hand;
 if(!h||h.player.length===0||room.phase==='betting'||boardPending())return null;
 if(earlyPaid(p)>0&&!hideBonus(p)){
  const stake=confirmedDraft()?.express||0,paid=earlyPaid(p);
  const preview=h.modified?null:bonusFor(game,h.player,[],confirmedDraft());
  const named=preview?.paid===paid?preview:null;
  return {key:'express',label:'Express Bonus',credited:true,paid,profit:paid-stake,stake,indices:named?.indices||[],name:named?.name||(h.expressMultiplier===5?'A · K · Q':''),odds:h.expressMultiplier}
 }
 if(ownPending())return h.modified?firstBonus:null;
 const final=room.phase==='settled',parts=visibleParts(p);
 const locked=confirmedDraft();
 const fixed=['novo','russian','three'].includes(game);
 if(locked&&(!h.modified||!fixed)&&(!fixed||!firstBonus)){
  const b=bonusFor(game,h.player,room.board.slice(0,room.visibleBoard),{...locked,bet:h.bet,folded:h.folded});
  if(b&&b.stake>0&&b.paid>0)firstBonus=b;
 }
 let bonus=firstBonus;
 if(bonus&&final&&p.result?.parts?.[bonus.key]!==bonus.paid)bonus=null;
 // On reconnect the final ledger can establish the gross return even if the
 // initial side-bet amount wasn't received on this device.
 if(final&&parts&&!bonus){
  const key=Object.keys(sideName).find(k=>parts[k]>0);
  if(key){
   bonus={key,label:sideName[key],paid:parts[key],profit:null,indices:[],name:''};
  }
 }
 return bonus
}
// Use one local snapshot for the outcome, the rings and their accessible names.
// Do not decorate opponent fans, selected cards, discarded hands or card backs.
let greetedRound='';
function visibleFinish(p){
 if(!p?.hand||!p.result||room.phase!=='settled'||pendingDealer()||revealed!==p.hand.player.length)return null;
 const x=p.result,h=p.hand;
 const detail=explainResult(game,h,room.board.slice(0,room.visibleBoard),room.dealer,x);
 const side=detail?.side||'none';
 const caption=x.outcome||(h.folded?'Folded':x.cmp>0?'Player wins':x.cmp<0?'Dealer wins':x.cmp===0?'Push':x.net>0?'Win':x.net<0?'Loss':'Push');
 const won=x.net>0&&side!=='dealer'&&side!=='tie'&&!h.folded;
 const ok=won&&('own'===side||game==='baccarat'||side==='mixed'||x.qualifies===false);
 const pulse=ok&&greetedRound!==dealKey;
 if(pulse)greetedRound=dealKey;
 const color=ok?'mint':side==='tie'||side==='none'?'even':'cool';
 let title=caption;
 if(game!=='baccarat'){
  if(caption==='Player wins'||caption==='Win')title=x.net>0?'You win':'You win the main hand';
  if(caption==='Lose'||caption==='Dealer wins')title=x.net>=0?'Dealer wins main hand':'Dealer wins';
  if(caption==='Bust')title='You bust';
 }
 return {detail,title,color,pulse}
}
function tableFace(c,back,area,i,finish,bonus){
 if(!c||back)return card(c,true);
 const detail=finish?.detail;
 const hit=!!detail?.[area]?.includes(i),mark=hit?' win-card':detail&&(detail.own.length||detail.dealer.length||detail.board.length)&&!bonus?' quiet-card':'';
 const badges=(bonus?' bonus-hit':'')+mark;
 if(!badges)return card(c);
 const html=card(c).replace('class="card printed"','class="card printed'+badges+'"');
 if(!hit)return html;
 const tied=detail.side==='tie'||area==='own'&&detail.pushCards?.includes(i)||area==='dealer'&&detail.labels?.includes('Push');
 const meaning=tied?'Tied hand':'Winning combination';
 return html.replace('aria-label=', 'role="img" aria-description="'+meaning+'" aria-label=')
}
function resultMarkup(p,finish){
 const x=p.result;
 if(!x||!finish)return '<div class="shared-prompt">Waiting for result</div>';
 const why=finish.detail?.info||finish.detail?.text;
 const text=why?'<span class="result-reason">'+esc(why)+'</span>':'';
 const accounting='Wagered '+fmt(x.stake)+' · Returned '+fmt(x.payout)+(earlyPaid(p)?' (incl. '+fmt(earlyPaid(p))+' already paid)':'');
 return '<div class="shared-result verdict '+finish.color+(finish.pulse?' landed':'')+'" role="status"><div><strong>'+esc(finish.title)+'</strong>'+text+
  '<small>'+accounting+'</small></div><b data-net="'+x.net+'" class="'+(x.net>0?'win':x.net<0?'loss-text':'even-text')+'"><span>Net</span>'+(x.net>0?'+':'')+fmt(x.net)+'</b></div>'+progressBar
}

function ribbon(b,p,finish){
 const h=p?.hand;
 if(b){
  const id=dealKey+':'+b.key;
  const first=celebrated!==id;celebrated=id;
  const gain=b.profit>0?'+'+fmt(b.profit):fmt(b.paid)+' paid';
  if(first&&room.phase!=='settled')playSound('win');
  return '<div role="status" class="bonus-ribbon '+(first?'burst':'')+'"><i>✦</i><span>'+(b.name?esc(b.name)+' · ':'')+esc(b.label)+(b.credited?' paid':'')+'</span><strong>'+gain+'</strong><i>✦</i></div>'
 }
 if(!h||revealed<h.player.length||game==='blackjack'&&h.hands?.length>1)return '';
 if(finish?.detail&&!room.visibleBoard&&!(game==='blackjack'&&h.hands?.length>1)){
  const {side}=finish.detail;
  const title=game==='baccarat'?finish.detail.text:
    game==='blackjack'?'You '+bjScore(h.player)+' · Dealer '+bjScore(room.dealer):
    side==='dealer'?'Dealer · '+handLabel(game,room.dealer):side==='tie'?'Push · '+handLabel(game,h.player):handLabel(game,h.player);
  return '<div class="rank-line finish-rank">'+esc(title)+'</div>'
 }
 const title=game==='blackjack'?'Your hand · '+bjScore(h.player):handLabel(game,h.player,room.board);
 return title&&!room.visibleBoard?'<div class="rank-line">'+esc(title)+'</div>':''
}
function myCards(p,b,finish){
 if(!p?.hand)return '';
 const h=p.hand,swap=!mustFinish()&&['novo','russian'].includes(game)&&room.turn===p.id&&room.phase==='decision'&&!h.modified&&!h.instant;
 function piece(c,i){
  if(!faceUp[i]){
   const back=card(null,true);
   if(!manual)return back;
   return '<button type="button" class="shared-select-card turn-card '+(faceUp.indexOf(false)===i?'next-card':'')+'" data-reveal="'+i+'" aria-label="Reveal card '+(i+1)+'">'+back+'</button>';
  }
  const hit=b&&!h.modified&&b.indices?.includes(i);
  const face=tableFace(c,false,'own',i,finish,hit);
  if(!swap)return face;
  return '<button class="shared-select-card '+(selected.includes(i)?'selected':'')+'" data-select="'+i+'" aria-pressed="'+selected.includes(i)+'" aria-label="Select '+esc(cName(c))+'">'+face+'</button>'
 }
 if(game==='blackjack'&&h.hands?.length>1){
  let index=0;
  return '<div class="shared-split">'+h.hands.map((a,i)=>'<div class="shared-split-hand '+(finish?'complete':h.handIndex===i?'active':'')+'"><small>Hand '+(i+1)+(ownPending()?'':' · '+bjScore(a.cards))+(finish?.detail?.labels?' · '+esc(finish.detail.labels[i]):'')+'</small><div class="shared-cards" style="--count:'+Math.max(2,a.cards.length)+'">'+a.cards.map(c=>piece(c,index++)).join('')+'</div></div>').join('')+'</div>';
 }
 return '<div class="shared-cards '+(h.folded?'shared-folded':'')+'" style="--count:'+Math.max(1,h.player.length)+'">'+h.player.map(piece).join('')+'</div>';
}

// A seat is never a source of private cards. Before Show, all we have is a
// count. The matching round's explicit, public selection is the only exception.
let enlarged=null;
const fanCount=p=>p&&p.id!==view&&game!=='baccarat'&&room.phase!=='betting'&&
 Number.isSafeInteger(p.hand?.cardCount)&&p.hand.cardCount>0&&p.hand.cardCount<=52?p.hand.cardCount:0;
function shownHand(p){
 const n=fanCount(p),cards=p?.shown?.cards;
 if(!n||p.shown?.round!==room.roundNo||!Array.isArray(cards)||cards.length!==n)return null;
 if(cards.some(c=>!Number.isInteger(c?.r)||c.r<2||c.r>14||!['♠','♥','♦','♣'].includes(c.s)))return null;
 return cards;
}
function spread(n,cards,large=false){
 const arc=large?14:12;
 const step=large?.68:.45;
 const half=(n-1)/2,extent=1+step*(n-1)+.32;
 let out='';
 for(let i=0;i<n;i++){
  const offset=i-half,pos=half?offset/half:0;
  const c=cards?.[i],html=card(c,!c);
  const placement='--offset:'+(offset*step).toFixed(3)+';--tilt:'+(pos*arc).toFixed(2)+'deg;--dip:'+(pos*pos*.125).toFixed(3);
  out+='<span class="fan-leaf" style="'+placement+'">'+html+'</span>';
 }
 return '<span class="fan-pack" style="--wide:'+extent.toFixed(2)+'">'+out+'</span>';
}
function opponentSeat(p,info){
 const n=fanCount(p),cards=shownHand(p);
 if(!n)return info;
 const fan='<span class="seat-fan'+(p.hand.folded?' mucked':'')+(cards?' face-up':'')+'" aria-hidden="true">'+spread(n,cards)+'</span>';
 const label=esc(displayName(p))+' · '+(cards?cards.map(c=>esc(cName(c))).join(', '):n+' face-down cards');
 if(!cards)return '<div class="seat-hand" aria-label="'+label+'">'+fan+info+'</div>';
 const expanded=enlarged?.id===p.id&&enlarged.round===room.roundNo;
 return '<button type="button" class="seat-hand shared-public" data-peek="'+p.seat+'" aria-expanded="'+expanded+'" aria-label="'+(expanded?'Close':'Enlarge')+' · '+label+'">'+fan+info+'</button>';
}
function fanPeek(){
 if(!enlarged)return '';
 const p=room.players.find(x=>x.id===enlarged.id),cards=shownHand(p);
 if(!cards||enlarged.round!==room.roundNo){enlarged=null;return ''}
 return '<button type="button" class="fan-peek" aria-label="Close shared hand" id="close-peek"><span class="peek-name">'+esc(displayName(p))+'</span>'+spread(cards.length,cards,true)+'<span class="peek-x" aria-hidden="true">×</span></button>'
}
function occupiedSeat(i){
 const p=room.players.find(p=>p.seat===i),active=p&&room.turn===p.id,own=p&&p.id===view;
 const free=view?'<span class="seat-free" aria-label="Open seat '+i+'">'+i+'</span>':'<button type="button" data-join="'+i+'" class="empty-seat" aria-label="Join seat '+i+'"><b>+</b>Seat '+i+'</button>';
 const info=p?'<span '+('data-position="'+i+'" ')+'class="seat-info'+(own&&stackText(p).length>6?' long':'')+'"><span>'+esc(own?'YOU':displayName(p))+'</span><b>'+stackText(p)+'</b>'+
   statusTag(p)+'</span>':free;
 return '<div class="shared-seat ss'+i+(active?' active':'')+(own?' you':'')+(fanCount(p)?' has-fan':'')+(p?.ready?' is-ready':'')+'">'+(fanCount(p)?opponentSeat(p,info):info)+'</div>';
}
// A settled round is held locally until the final dealer card and net result
// have actually been shown. No wager, Ready or private reveal is automated.
let nextTimer=null,resultRound='',resultUntil=0,repeatMemory=null;
function afterResult(){
 clearTimeout(nextTimer);
 const p=me();
 if(!p||room.phase!=='settled'){resultRound='';resultUntil=0;return}
 if(!enabled||document.hidden||pendingDealer())return;
 const tag=dealKey;
 if(resultRound!==tag){
  resultRound=tag;
  resultUntil=Date.now()+3000;
 }
 const delay=Math.max(0,resultUntil-Date.now(),(room.nextHandAt||0)-serverTime()+65);
 const bar=$('.result-progress');
 if(bar)bar.style.setProperty('--rest',Math.min(1,delay/3000));
 nextTimer=setTimeout(async()=>{
  if(!enabled||document.hidden||!me()||room.phase!=='settled'||dealKey!==tag)return;
  if(actionPending||inFlight||editing){nextTimer=setTimeout(afterResult,170);return}
  const action={type:'new-hand'};
  if('nextHandAt' in room)action.roundNo=room.roundNo;
  const ok=await transact(action,true);
  // A legacy peer may already have returned the room to betting. Fetch
  // state rather than blindly re-submitting a failed transaction.
  if(!ok&&enabled&&!document.hidden&&room.phase==='settled')schedule(Math.min(15000,500*2**Math.min(retries,5)));
 },Math.max(140,delay));
}
const progressBar='<div class="result-progress" aria-hidden="true"></div>';
function rememberRepeat(){
 const p=me();
 if(!p||repeatMemory?.id!==view)repeatMemory=null;
 const d=confirmedDraft();
 if(p?.hand&&d&&validBase(d))repeatMemory={id:view,draft:{...d}};
}
function priorWager(p){
 const d='lastOpening' in p?p.lastOpening:repeatMemory?.id===view?repeatMemory.draft:null;
 if(!d||!validBase(d)||!wagerKeys(game).every(k=>Number.isInteger(d[k])&&d[k]>=0&&d[k]<=25))return null;
 return d;
}
function repeatButton(p,d,locked){
 const last=priorWager(p),amount=last?openingTotal(game,last):0;
 const same=last&&wagerKeys(game).every(k=>d[k]===last[k]);
 const disabled=locked||p.sitOut||!last||amount>p.stack||same;
 return '<button class="repeat" type="button" data-event="repeat" '+(disabled?'disabled':'')+' aria-label="Repeat opening wager'+(amount?' '+fmt(amount):'')+'"><span>Repeat</span>'+(amount?'<b>'+fmt(amount)+'</b>':'')+'</button>';
}
async function repeatWager(p){
 const d=priorWager(p);
 if(!d||openingTotal(game,d)>p.stack||editing||actionPending||room.phase!=='betting'||p.ready||p.sitOut)return;
 if('lastOpening' in p){
  if(await transact({type:'repeat',roundNo:room.roundNo})&&room.phase==='betting'&&me()&&wagerKeys(game).every(k=>me().draft[k]===d[k])){
   previewFlight({},d,denom);playSound('chip');
  }
  return
 }
 // Before the service upgrade, use the existing serialized, validated chip
 // path only. No debit or automatic deal even if a placement is interrupted.
 const queue=[],keys=wagerKeys(game);
 let work={...p.draft};
 if(openingTotal(game,work)){const clear={type:'clear'};queue.push(clear);work=nextDraft(work,clear)}
 // Set optional wagers before Ante to avoid automatic side-bet rounding.
 for(const key of [...keys].sort((a,b)=>(a==='ante')-(b==='ante'))){
  for(const value of [25,10,5,1]){
   while(d[key]-work[key]>=value){
    const ev={type:'chip',key,value};queue.push(ev);work=nextDraft(work,ev);
   }
  }
 }
 if(!queue.length||keys.some(k=>work[k]!==d[k]))return;
 editing={id:view,round:room.roundNo,confirmed:{...p.draft},preview:work,queue,locked:true,repeating:true};
 render();previewFlight({},work,denom);playSound('chip');flushWagers(editing);
}
function moveLabel(p,short=false){
 const a=p?.lastAction;
 if(p.hand?.folded)return 'Fold';
 if(p.sitOut)return short?'Out':'Sit out';
 if(!a)return p.ready?'Ready':'';
 const amt=a.amount>0?' '+fmt(a.amount):'';
 const names={
  ready:'Ready'+amt,chip:(labels[a.key]||'Bet')+amt,repeat:'Repeat'+amt,
  'sit-in':'Sit in','sit-out':'Sit out',show:'Show cards',check:'Check',
  play:(game==='holdem'?'Call':'Play')+amt,fold:'Fold','buy-sixth':(short?'6th':'Buy 6th')+amt,
  exchange:(short?'Draw ':'Exchange ')+(a.count||'')+(!short&&amt?' ·'+amt:''),
  accept:'Accept', 'buy-dealer':(short?'Buy':'Dealer card')+amt,
  hit:'Hit',stand:'Stand',double:'Double'+amt,split:'Split'+amt
 };
 return names[a.type]||''
}
let liveMove=null;
function captureMove(before){
 if(!before||room.phase==='settled'||before.roundNo!==room.roundNo||before.phase==='settled'){
  liveMove=null;return
 }
 for(const p of room.players){
  if(p.id===view)continue;
  const was=before.players.find(q=>q.id===p.id);if(!was)continue;
  if(!p.lastAction&&liveMove?.id===p.id)liveMove=null;
  if(!p.lastAction)continue;
  if(JSON.stringify(p.lastAction)!==JSON.stringify(was.lastAction)||was.hand?.cardCount!==p.hand?.cardCount){
   liveMove={id:p.id,round:room.roundNo};
  }
 }
 if(liveMove&&!room.players.some(q=>q.id===liveMove.id))liveMove=null;
}
function activity(){
 if(room.phase==='settled'||enlarged||room.players.length<2)return '';
 const last=liveMove?.round===room.roundNo&&room.players.find(p=>p.id===liveMove.id&&p.id!==view);
 const turn=room.players.find(p=>p.id===room.turn&&p.id!==view);
 const p=last||turn;
 if(!p)return '';
 const label=last?moveLabel(last):'Deciding…';
 if(!label)return '';
 return '<div class="live-move" role="status"><span>'+esc(displayName(p))+'</span><strong>'+esc(label)+'</strong></div>'
}
function statusTag(p){
 if(p.hand?.folded)return '<small class="fold-tag">Fold</small>';
 if(p.sitOut)return '<small>Out</small>';
 if(p.id===view)return p.ready?'<small>Ready</small>':'';
 const label=moveLabel(p,true);
 if(!label||p.lastAction?.type==='show'||p.hand&&p.lastAction?.type==='ready')return '';
 return '<small class="move-tag">'+esc(label)+'</small>'
}

const hasReadyClock=()=>room.phase==='betting'&&Number.isSafeInteger(room.readyDeadline)&&room.readyDeadline>0;
function clockMarkup(){
 const ready=hasReadyClock();
 if(!ready&&(!room.turn||room.deadline==null))return '';
 const p=room.players.find(p=>p.id===room.turn);
 const what=ready?'Deal in':p?.id===view?'Your turn':displayName(p);
 return '<div id="'+(ready?'ready-clock':'turn-clock')+'" class="turn-clock" role="timer"><span class="hourglass" aria-hidden="true"><i></i><b></b><em></em></span><div><strong id="clock-name">'+esc(what)+'</strong><span id="clock-value"></span></div></div>'
}
function updateClock(){
 if(openedGuide)guideTick();
 const ready=hasReadyClock();
 const timer=$(ready?'#ready-clock':'#turn-clock'),n=$('#clock-value');
 if(!timer||!n)return;
 const limit=ready?10000:30000;
 const remaining=Math.max(0,Math.min(limit,(ready?room.readyDeadline:room.deadline)-serverTime()));
 const sec=Math.ceil(remaining/1000);
 timer.style.setProperty('--sand',remaining/limit);
 if(n.textContent!==sec+'s'){
  n.textContent=sec+'s';
  timer.classList.toggle('urgent',sec<=(ready?3:5));
  timer.setAttribute('aria-label',(ready?'Dealing in ':'Turn time remaining: ')+sec+' seconds');
 }
}

function draftOf(p){return editing&&editing.id===p.id&&editing.round===room.roundNo&&!p.ready?editing.preview:p.draft}
const chipIcon='<i class="gold-chip" aria-hidden="true"></i>';

// Novo: the player's own station. The lower field is printed on the cloth;
// the wager can only be committed by the existing Play action, after the deal.
function novoStation(d,locked,outline=false){
 const spot=(key,title,mark)=>{
  const n=d[key]||0,tag=outline?'span':'button';
  const attrs=outline?'role="img" ':'type="button" data-wager="'+key+'" '+(locked?'disabled ':'');
  const icon=mark==null?'':'<i aria-hidden="true" class="nv-icon">'+mark+'</i>';
  const ring='<span class="ring">'+(n?chip(n):icon)+'</span>',label='<b>'+title+'</b>';
  return '<'+tag+' '+attrs+'aria-label="'+title+' '+fmt(n)+'" class="nv-stake nv-'+key+(n?' placed':'')+'">'+
   (key==='ante'?label+ring:ring+label)+'</'+tag+'>';
 };
 return '<div class="nv-station" role="group" aria-label="Novo wagers">'+
  spot('dealerBonus','Dealer Bonus','D')+
  '<div class="nv-core">'+spot('ante','Ante')+
   '<div class="nv-bet" aria-label="Bet: twice the Ante if you play after the deal"><b>Bet</b><span>2× Ante</span></div>'+
  '</div>'+spot('express','Express Bonus','')+'</div>';
}

// A single Ante action posts the matching Blind. PLAY is a landing spot,
// not a fourth opening bet. The action controls still own the multiplier.
function ultimateStation(d,locked,live=false,outline=false){
 const place=(key,name,description)=>{
  const matched=key==='blind'?'ante':key,n=d[matched]||0;
  const tap=!live&&!outline&&key!=='play',tag=tap?'button':'span';
  const attrs=tap?'type="button" data-wager="'+matched+'" '+(locked?'disabled ':''):'role="img" ';
  return '<'+tag+' '+attrs+'aria-label="'+description+' · '+fmt(n)+' chips" class="ut-spot ut-'+key+' az-'+key+(n?' placed':'')+'">'+
   '<span class="ring">'+(n?chip(n):'')+'</span><b>'+name+'</b></'+tag+'>';
 };
 return '<div class="ut-station '+(live?'table-stake ut-live':'ut-open')+'" role="group" aria-label="Ultimate wagers">'+
  place('trips','Trips','Optional Trips')+
  place('ante','Ante','Ante with matching Blind')+'<span class="ut-eq" aria-hidden="true">=</span>'+
  place('blind','Blind','Blind matches Ante')+
  place('play','Play',live?'Play':'Play after the deal')+'</div>';
}

// One open spot per seat. Show only the viewer's own draft or a publicly
// confirmed Ready amount, never estimates from another player's stack.
function twentyOneStation(viewer,d,locked){
 return '<div class="bj-arc" role="group" aria-label="Blackjack wagers">'+
  Array.from({length:6},(_,i)=>{
   const seat=i+1,player=room.players.find(x=>x.seat===seat),own=viewer?.seat===seat;
   const ready=player?.ready&&player.lastAction?.type==='ready'?player.lastAction.amount:0;
   const n=own?d.wager:ready;
   const content='<span class="ring">'+(n?chip(n):'<i aria-hidden="true">'+(own?'Bet':'')+'</i>')+'</span>';
   if(own)return '<button type="button" class="bj-spot bj-own" data-wager="wager" '+(locked?'disabled ':'')+
    'aria-label="Wager '+fmt(n)+' chips at seat '+seat+'">'+content+'</button>';
   return '<span class="bj-spot'+(n?' bj-posted':'')+'" aria-hidden="true">'+content+'</span>';
  }).join('')+'</div>';
}
function twentyOneLive(h){
 const hands=h.hands?.length?h.hands:[{wager:h.wager}];
 return '<div class="table-stake bj-live'+(hands.length>1?' bj-two':'')+'">'+hands.map((a,i)=>
  '<span class="bj-counter'+(hands.length===1||i===h.handIndex?' bj-current':'')+'" role="img" aria-label="Hand '+(i+1)+' wager '+fmt(a.wager)+'">'+chip(a.wager)+'</span>'
 ).join('')+'</div>';
}
function twentyOnePrint(){
 const payout=tableGuides.blackjack.pays[0].rows[0][1].replace(':',' TO ');
 // Native curved text follows the printed arc of this table at every zoom.
 return '<div class="bj-print" role="heading" aria-level="1" aria-label="Blackjack pays '+esc(payout)+' · Dealer stands on all 17s">'+
  '<svg aria-hidden="true" viewBox="0 0 660 180" xmlns="http://www.w3.org/2000/svg">'+
  '<defs><path id="bj-pays" d="M 14 23 Q330 174 646 23"/><path id="bj-rule" d="M 20 85 Q330 220 640 85"/></defs>'+
  '<path class="bj-scroll" d="M 4 26 Q330 213 656 26 L644 51 L657 63 Q330 276 3 63 L16 51 Z"/>'+
  '<path class="bj-pin" d="M 24 68 Q330 256 636 68"/>'+
  '<text class="bj-paytext"><textPath href="#bj-pays" startOffset="50%" text-anchor="middle">BLACKJACK PAYS '+esc(payout)+'</textPath></text>'+
  '<text class="bj-ruletext"><textPath href="#bj-rule" startOffset="50%" text-anchor="middle">DEALER STANDS ON ALL 17s</textPath></text></svg></div>';
}

// Caribbean Stud and Casino Hold'em have a second-stage 2× wager. Its
// outlined field is a printed landing area, never a pre-deal control.
function studStation(d,locked,live=false,outline=false){
 const hold=game==='holdem';
 const field=(key,title,description)=>{
  const n=d[key]||0,tap=!outline&&!live&&key!=='play',tag=tap?'button':'span';
  const attrs=tap?'type="button" data-wager="'+key+'" '+(locked?'disabled ':''):'role="img" ';
  const caption='<b>'+title+(key==='play'&&!n?'<small>2× Ante</small>':'')+'</b>';
  const mark=key==='aaBonus'?'AA':key==='ante'?'♠':'';
  return '<'+tag+' '+attrs+'aria-label="'+description+' · '+fmt(n)+' chips" class="pt-isle-field pt-isle-'+key+' az-'+key+(n?' placed':'')+'">'+caption+
   '<span class="ring">'+(n?chip(n):'<i aria-hidden="true">'+mark+'</i>')+'</span></'+tag+'>';
 };
 const stage=hold?'Call':'Play';
 return '<div class="pt-isle '+(live?'table-stake pt-isle-live':'pt-isle-open')+'" role="group" aria-label="'+(hold?'Casino Hold’em':'Caribbean Stud')+' wagers">'+
  field('ante','Ante','Ante')+
  field('play',stage,stage+(live&&d.play?'':' after the deal, twice the Ante'))+
  (hold?field('aaBonus','AA Bonus','Optional AA Bonus'):'')+'</div>';
}

// The oversized player station keeps the cloth markings while spreading
// the targets for touch. Play and Insurance stay in the decision controls.
function drawStation(d,locked,outline=false){
 const rus=game==='russian';
 const spot=(key,title,mark,printed='')=>{
  const n=d[key]||0,interactive=!outline&&!printed,tag=interactive?'button':'span';
  const attrs=interactive?'type="button" data-wager="'+key+'" '+(locked?'disabled ':''):'role="img" ';
  return '<'+tag+' '+attrs+'aria-label="'+(printed||title+' · '+fmt(n)+' chips')+'" class="draw-box dr-'+key+(n?' placed':'')+'">'+
   '<span class="ring">'+(n?chip(n):'<i aria-hidden="true">'+mark+'</i>')+'</span><b>'+title+'</b></'+tag+'>';
 };
 const core=spot('ante','Ante','A')+spot('play','Play',rus?'2×':'1×',rus?'Play costs twice the Ante after the deal':'Play matches Ante after the deal');
 return '<div class="draw-station" role="group" aria-label="'+(rus?'Russian Poker':'Three Card Poker')+' wagers">'+
  (rus?spot('express','Bonus','★'):spot('pairPlus','Pair Plus','<span>Q</span><span>Q</span>'))+
  '<div class="dr-main">'+core+'</div>'+
  (rus?spot('insurance','Insurance','<span></span>','Insurance after the deal with three of a kind or better'):'')+'</div>';
}

// Baccarat: a single three-way betting strip. The table limit is shared.
// Only the opening fields accept taps; a live chip always shows the posted amount.
function baccaratStation(d,locked,live=false,outline=false){
 const rows=tableGuides.baccarat.pays[0].rows;
 const tap=!live&&!outline,tag=tap?'button':'span';
 const field=key=>{
  const n=d[key]||0,name=labels[key];
  const odds=rows.find(([title])=>title.toUpperCase()===name)?.[1]||'';
  const props=tap?'type="button" data-wager="'+key+'" '+(locked?'disabled ':''):'role="img" ';
  return '<'+tag+' '+props+'aria-label="'+name+' · '+fmt(n)+' chips · pays '+esc(odds)+'" class="bc-field bc-'+key+(n?' posted':'')+'">'+
   '<b>'+name+'</b><span class="ring">'+(n?chip(n):'')+'</span><small>'+esc(odds)+'</small></'+tag+'>';
 };
 return '<div class="bc-station '+(live?'bc-live table-stake':'bc-open')+'" role="group" aria-label="Baccarat wagers">'+
  field('playerBet')+field('tieBet')+field('bankerBet')+'</div>';
}

// The print belongs to the felt. Only a seated player's opening draft
// enables buttons; spectators never receive a draft or data-wager controls.
function wagerSpots(p){
 const outline=!p,d=outline?{}:draftOf(p),locked=outline||p.ready||editing?.locked||p.sitOut;
 switch(game){
  case 'caribbean':case 'holdem':return studStation(d,locked,false,outline);
  case 'russian':case 'three':return drawStation(d,locked,outline);
  case 'baccarat':return baccaratStation(d,locked,false,outline);
  case 'novo':return novoStation(d,locked,outline);
  case 'ultimate':return ultimateStation(d,locked,false,outline);
  case 'blackjack':return twentyOneStation(p,d,locked);
  default:return '';
 }
}
function drawWagers(p){
 const d=draftOf(p),locked=p.ready||editing?.locked;
 const incomplete=!validBase(d);
 return '<div class="shared-total"><span>Opening wager · '+limitText()+'</span><strong>'+fmt(openingTotal(game,d))+'</strong></div><div class="shared-denoms">'+[1,5,10,25].map(n=>'<button class="'+(denom===n?'selected':'')+'" data-denom="'+n+'" aria-pressed="'+(denom===n)+'" aria-label="'+n+' chips">'+chip(n)+'</button>').join('')+'</div><div class="shared-actions deal-actions"><button data-event="clear" '+(locked?'disabled':'')+'>Clear</button>'+repeatButton(p,d,locked||!!editing)+'<button class="primary" data-event="ready" '+(locked||p.sitOut||incomplete||openingTotal(game,d)===0?'disabled':'')+'>'+(p.ready?'Ready':editing?.repeating?'Placing…':editing?.locked?'Confirming…':'Ready to deal')+'</button></div>'
}
function actBtn(text,type,cls='',attr=''){return '<button class="'+cls+'" data-event="'+type+'" '+attr+'>'+text+'</button>'}
function price(amount){return '<span class="action-price">'+chipIcon+fmt(amount)+'</span>'}
function insurance(h){
 const lim=insuranceLimits(h),ins=h.insuranceDraft||0;
 const shield='<span class="shield" aria-hidden="true"></span>';
 if(!lim.eligible)return '<div class="ins-locked">'+shield+'<b>Insurance</b><span>'+(lim.max<lim.min?'Insufficient chips':'Three of a kind or better')+'</span></div>';
 function adjust(text,v,label){return actBtn(text,'insurance','','data-amount="'+v+'" aria-label="'+label+'" '+(v===ins?'disabled':''))}
 const step=lim.min||h.ante;
 return '<div class="shared-ins">'+shield+'<div><strong>Insurance <b>'+fmt(ins)+'</b></strong><small>Min '+fmt(lim.min)+' · Max '+fmt(lim.max)+'</small></div>'+
  '<div class="ins-steps">'+adjust('−',Math.max(0,ins-step),'Decrease insurance')+adjust('+',Math.min(lim.max,ins+step),'Add '+step+' insurance')+adjust('Max',lim.max,'Maximum insurance')+'</div></div>';
}
function controls(p,finish){
 if(!p)return openSeats();
 if(room.phase==='betting')return drawWagers(p);
 if(waitingCards())return revealBar();
 if(!betweenHands()&&p.hand&&p.id===room.turn&&dealerWaiting())return revealBar();
 if(['settled','dealer-choice'].includes(room.phase)&&pendingDealer())return '<div class="shared-prompt">Dealer is revealing the hand…</div>';
 if(p.skipped&&!p.hand){
  const message='<div class="shared-prompt skipped" role="status"><strong>Hand skipped</strong><span>Ready timed out. No chips deducted.</span></div>';
  return message+(room.phase==='settled'?progressBar:'')
 }
 if(room.phase==='settled'&&!p.hand)return '<div class="shared-prompt">Waiting for bets</div>'+progressBar;
 if(!p.hand&&p.sitOut)return '<div class="shared-prompt resting">Sitting out</div>';
 if(!p.hand)return '<div class="shared-prompt">You joined during a hand. Your seat starts on the next hand.</div>';
 const h=p.hand;
 if(room.phase==='settled')return resultMarkup(p,finish);
 if(room.turn!==p.id||room.readyAt)return '<div class="shared-prompt">'+(room.readyAt?'Dealer is '+(room.phase==='dealing'?'dealing':room.phase==='draw'?(game==='blackjack'?'dealing':'exchanging cards'):'revealing the hand')+'…':esc(displayName(room.players.find(q=>q.id===room.turn),'Dealer'))+' is deciding…')+'</div>';
 if(room.phase==='dealer-choice')return '<div class="shared-prompt">Dealer does not qualify.</div><div class="shared-actions">'+actBtn('Accept payout','accept','primary')+actBtn('Buy dealer card '+price(h.ante),'buy-dealer','',''+(p.stack<h.ante?'disabled':''))+'</div>';
 if(game==='ultimate')return azureChoices(p);
 if(['novo','russian'].includes(game)){
  const ins=h.insuranceDraft||0,min=game==='russian'?1:2;
  const change=!h.modified&&!h.instant?'<div class="shared-actions draw-actions">'+
    actBtn('<i class="buy-icon" aria-hidden="true">+</i>Buy 6th '+price(h.ante),'buy-sixth','',p.stack<h.ante?'disabled':'')+
    actBtn('<i class="swap-icon" aria-hidden="true">⇄</i>Exchange'+(selected.length?' ('+selected.length+')':'')+' '+price(h.ante),'exchange','',selected.length<min||p.stack<h.ante?'disabled':'')+'</div>':'';
  return change+insurance(h)+'<div class="shared-actions final-actions">'+actBtn('Fold','fold','loss')+actBtn('Play '+price(2*h.ante+ins),'play','primary',p.stack<2*h.ante+ins?'disabled':'')+'</div>'
 }
 if(game==='blackjack'){
  const hand=h.hands[h.handIndex],canSplit=h.hands.length===1&&hand.cards.length===2&&Math.min(10,hand.cards[0].r===14?1:hand.cards[0].r)===Math.min(10,hand.cards[1].r===14?1:hand.cards[1].r)&&p.stack>=h.wager;
  return '<div class="shared-actions draw-actions">'+actBtn('Double '+price(h.wager),'double','',hand.cards.length!==2||p.stack<h.wager?'disabled':'')+actBtn('Split '+price(h.wager),'split','',canSplit?'':'disabled')+'</div><div class="shared-actions">'+actBtn('Stand','stand')+actBtn('Hit','hit','primary')+'</div>'
 }
 const n=EXTRA_GAMES[game].mult*h.ante;
 return '<div class="shared-actions final-actions">'+actBtn('Fold','fold','loss')+actBtn((game==='holdem'?'Call':'Play')+' '+price(n),'play','primary',p.stack<n?'disabled':'')+'</div>'
}

const tableGuides={
 "ultimate": {
  "goal": "Make a better five-card hand than the dealer using your two cards and the five community cards.",
  "rule": [
   "Dealer qualifies for Ante",
   "One pair or better"
  ],
  "steps": [
   [
    "Place the Ante",
    "The Blind matches it automatically. Trips is optional. You make only one Play bet per hand."
   ],
   [
    "With your two cards",
    "Play 3× or 4× the Ante, or Check to see the flop."
   ],
   [
    "After the first three community cards",
    "If you checked, Play 2× or Check again."
   ],
   [
    "After all five community cards",
    "If you still haven’t bet, Play 1× or Fold. Folding loses the Ante and Blind but keeps Trips in play."
   ]
  ],
  "pays": [
   {
    "id": "main",
    "title": "Ante & Play",
    "note": "On a win, Play pays regardless of dealer qualification.",
    "rows": [
     [
      "Ante · dealer qualifies",
      "1:1"
     ],
     [
      "Play",
      "1:1"
     ]
    ],
    "after": "If the dealer has less than a pair, the Ante is returned. Play and Blind still depend on who wins.",
    "bonus": false
   },
   {
    "id": "blind",
    "title": "Blind",
    "note": "Win the comparison with a straight or better.",
    "rows": [
     [
      "Royal flush",
      "500:1"
     ],
     [
      "Straight flush",
      "50:1"
     ],
     [
      "Four of a kind",
      "10:1"
     ],
     [
      "Full house",
      "3:1"
     ],
     [
      "Flush",
      "3:2"
     ],
     [
      "Straight",
      "1:1"
     ]
    ],
    "after": "If you win with a lower hand, you get your Blind back.",
    "bonus": false
   },
   {
    "id": "trips",
    "title": "Trips",
    "note": "Optional. Your best five cards pay independently of the dealer, even if you fold or lose.",
    "rows": [
     [
      "Royal flush",
      "50:1"
     ],
     [
      "Straight flush",
      "40:1"
     ],
     [
      "Four of a kind",
      "30:1"
     ],
     [
      "Full house",
      "8:1"
     ],
     [
      "Flush",
      "7:1"
     ],
     [
      "Straight",
      "4:1"
     ],
     [
      "Three of a kind",
      "3:1"
     ]
    ],
    "after": "Anything below three of a kind loses the Trips bet.",
    "bonus": true
   }
  ],
  "notes": [
   "A tie returns Ante, Blind and Play. A loss costs Play and Blind, plus the Ante if the dealer qualifies."
  ]
 },
 "novo": {
  "goal": "Beat the dealer with your best five cards. You can change your hand once.",
  "rule": [
   "Dealer qualifies",
   "A-K high or better"
  ],
  "steps": [
   [
    "Place the Ante",
    "Express and Dealer Bonus are optional. You see your five cards and one dealer card. An opening straight flush or royal flush wins instantly."
   ],
   [
    "Keep or change your cards",
    "Keep all five for free. Or pay one Ante to exchange 2–5 selected cards or buy a sixth card. You can’t do both."
   ],
   [
    "Play or Fold",
    "Play costs twice the Ante. Fold gives up your Ante. A draw fee is never returned."
   ],
   [
    "If the dealer doesn’t qualify",
    "Accept the Ante win or, with three of a kind or better, pay one Ante to replace the dealer’s highest card."
   ]
  ],
  "info": [
   [
    "Insurance",
    "With three of a kind or better, set Insurance before Play. Use whole Ante amounts, from one Ante up to half your potential Play profit. Keep two Antes for Play. Changing cards resets your selection. It pays 1:1 if the original dealer hand doesn’t qualify. If the dealer qualifies, Insurance loses when you win the comparison and is returned if you tie or lose."
   ],
   [
    "How A-K and two combinations pay",
    "Only your best five cards decide the winner. A second combination can add to a winning Play if each combination uses a card the other doesn’t. A-K adds 1:1 but is weaker than any pair. With 7-7-A-K-3, you beat a pair of 6s and Play pays 2:1. A pair of 8s beats you."
   ]
  ],
  "payIntro": "Beat a qualifying dealer and you get your Ante back. Your profit comes from Play.",
  "pays": [
   {
    "id": "play",
    "title": "Play",
    "note": "Ratios apply to your Play bet, not your Ante.",
    "rows": [
     [
      "Royal flush",
      "100:1"
     ],
     [
      "Straight flush",
      "50:1"
     ],
     [
      "Four of a kind",
      "20:1"
     ],
     [
      "Full house",
      "7:1"
     ],
     [
      "Flush",
      "5:1"
     ],
     [
      "Straight",
      "4:1"
     ],
     [
      "Three of a kind",
      "3:1"
     ],
     [
      "Two pair",
      "2:1"
     ],
     [
      "One pair",
      "1:1"
     ],
     [
      "A-K high",
      "1:1"
     ]
    ],
    "after": "Only your best five cards decide the winner. A second combination can add to a winning Play if each combination uses a card the other doesn’t. A-K adds 1:1 but is weaker than any pair. With 7-7-A-K-3, you beat a pair of 6s and Play pays 2:1. A pair of 8s beats you.",
    "bonus": false
   },
   {
    "id": "insurance",
    "title": "Insurance",
    "note": "Based on the dealer’s original five cards.",
    "rows": [
     [
      "Dealer doesn’t qualify",
      "1:1"
     ]
    ],
    "after": "With three of a kind or better, set Insurance before Play. Use whole Ante amounts, from one Ante up to half your potential Play profit. Keep two Antes for Play. Changing cards resets your selection. Against a qualifying dealer, you lose Insurance on a win and get it back on a tie or loss.",
    "bonus": false
   },
   {
    "id": "instant",
    "title": "Instant win",
    "note": "An opening straight flush or royal flush wins automatically on the Ante. No Play bet is needed.",
    "rows": [
     [
      "Royal flush",
      "1000:1"
     ],
     [
      "Straight flush",
      "500:1"
     ]
    ],
    "after": "After a draw, use the regular Play table instead.",
    "bonus": false
   },
   {
    "id": "express",
    "title": "Express Bonus",
    "note": "Bet on your first five cards. A win is paid before you decide to Play, exchange or Fold.",
    "rows": [
     [
      "Four of a kind or better",
      "250:1"
     ],
     [
      "Five face cards (J, Q, K)",
      "120:1"
     ],
     [
      "Full house",
      "100:1"
     ],
     [
      "Flush",
      "60:1"
     ],
     [
      "Straight",
      "30:1"
     ],
     [
      "Three of a kind",
      "8:1"
     ],
     [
      "A, K and Q",
      "5:1"
     ],
     [
      "All red or all black",
      "2:1"
     ]
    ],
    "after": "Only the highest matching payout applies. A, K and Q can be in any order and any suits. A draw or Fold won’t take back a win.",
    "bonus": true
   }
  ],
  "notes": [
   "A tie returns both main bets. If the dealer qualifies and beats you, you lose both.",
   "If the dealer doesn’t qualify, Accept pays 1:1 on the Ante and returns Play.",
   "If you buy a dealer card and the new hand still doesn’t qualify, the Ante and Play are returned without profit. The purchase fee is spent."
  ],
  "bonusNotes": [
   [
    "Dealer Bonus",
    "Uses the same table for the dealer’s original five cards. Paid at settlement, even if you fold. Buying a replacement doesn’t change it."
   ],
   [
    "Optional bet limits",
    "Each active bonus bet is at least your Ante and at most 25 chips."
   ]
  ]
 },
 "russian": {
  "goal": "Beat the dealer with your best five cards. You can change your hand once.",
  "rule": [
   "Dealer qualifies",
   "A-K high or better"
  ],
  "steps": [
   [
    "Place the Ante",
    "Bonus is optional. You get five cards and see one dealer card."
   ],
   [
    "Keep or change your cards",
    "Keep all five for free. Or pay one Ante to exchange 1–5 selected cards or buy a sixth card. You can’t do both."
   ],
   [
    "Play or Fold",
    "Play costs twice the Ante. Fold gives up your Ante. A draw fee is never returned."
   ],
   [
    "If the dealer doesn’t qualify",
    "Accept the Ante win or, with three of a kind or better, pay one Ante to replace the dealer’s highest card. You can’t buy a dealer card if you took Insurance."
   ]
  ],
  "info": [
   [
    "Insurance",
    "With three of a kind or better, set Insurance before Play. Use whole Ante amounts, from one Ante up to half your potential Play profit. Keep two Antes for Play. Changing cards resets your selection. It pays 1:1 if the original dealer hand doesn’t qualify. If the dealer qualifies, Insurance loses."
   ],
   [
    "How A-K and two combinations pay",
    "Only your best five cards decide the winner. A second combination can add to a winning Play if each combination uses a card the other doesn’t. A-K adds 1:1 but is weaker than any pair. With 7-7-A-K-3, you beat a pair of 6s and Play pays 2:1. A pair of 8s beats you."
   ]
  ],
  "payIntro": "Beat a qualifying dealer and your Ante pays 1:1 if you kept the original five. After a change, the Ante is returned instead.",
  "pays": [
   {
    "id": "play",
    "title": "Play",
    "note": "Ratios apply to your Play bet, not your Ante.",
    "rows": [
     [
      "Royal flush",
      "100:1"
     ],
     [
      "Straight flush",
      "50:1"
     ],
     [
      "Four of a kind",
      "20:1"
     ],
     [
      "Full house",
      "7:1"
     ],
     [
      "Flush",
      "5:1"
     ],
     [
      "Straight",
      "4:1"
     ],
     [
      "Three of a kind",
      "3:1"
     ],
     [
      "Two pair",
      "2:1"
     ],
     [
      "One pair",
      "1:1"
     ],
     [
      "A-K high",
      "1:1"
     ]
    ],
    "after": "Only your best five cards decide the winner. A second combination can add to a winning Play if each combination uses a card the other doesn’t. A-K adds 1:1 but is weaker than any pair. With 7-7-A-K-3, you beat a pair of 6s and Play pays 2:1. A pair of 8s beats you.",
    "bonus": false
   },
   {
    "id": "insurance",
    "title": "Insurance",
    "note": "Based on the dealer’s original five cards.",
    "rows": [
     [
      "Dealer doesn’t qualify",
      "1:1"
     ]
    ],
    "after": "With three of a kind or better, set Insurance before Play. Use whole Ante amounts, from one Ante up to half your potential Play profit. Keep two Antes for Play. Changing cards resets your selection. Insurance loses if the dealer qualifies.",
    "bonus": false
   },
   {
    "id": "bonus",
    "title": "Russian Bonus",
    "note": "Optional. Only your original five cards count, even if you draw or fold.",
    "rows": [
     [
      "Royal flush",
      "1000:1"
     ],
     [
      "Straight flush",
      "500:1"
     ],
     [
      "Four of a kind",
      "200:1"
     ],
     [
      "Full house",
      "70:1"
     ],
     [
      "Flush",
      "50:1"
     ],
     [
      "Straight",
      "40:1"
     ],
     [
      "Three of a kind",
      "25:1"
     ]
    ],
    "after": "Three of a kind is the minimum. The dealer’s hand doesn’t affect this bet.",
    "bonus": true
   }
  ],
  "notes": [
   "A tie returns both main bets. If the dealer qualifies and beats you, you lose both.",
   "If the dealer doesn’t qualify, Accept pays 1:1 on the Ante and returns Play.",
   "After a dealer card purchase, another non-qualifying hand still pays the Ante 1:1 and returns Play. The purchase fee is spent."
  ]
 },
 "three": {
  "goal": "Beat the dealer with three cards. In this game, a straight beats a flush.",
  "rule": [
   "Dealer qualifies",
   "Queen high or better"
  ],
  "steps": [
   [
    "Place the Ante",
    "Add Pair Plus if you want a separate bet on your own hand. You and the dealer each get three cards."
   ],
   [
    "Play or Fold",
    "Play matches your Ante. Folding loses the Ante and any chance at the Ante Bonus. Pair Plus still counts."
   ],
   [
    "Compare hands",
    "If the dealer doesn’t qualify, the Ante pays 1:1 and Play is returned. Otherwise the stronger hand wins."
   ]
  ],
  "pays": [
   {
    "id": "main",
    "title": "Ante & Play",
    "note": "Win against a qualifying dealer.",
    "rows": [
     [
      "Ante",
      "1:1"
     ],
     [
      "Play",
      "1:1"
     ]
    ],
    "after": "If the dealer doesn’t qualify, the Ante pays 1:1 and Play is returned. A tie returns both main bets. If the dealer qualifies and beats you, you lose both.",
    "bonus": false
   },
   {
    "id": "pairPlus",
    "title": "Pair Plus",
    "note": "Optional. A pair or better pays even if you fold or the dealer wins.",
    "rows": [
     [
      "Straight flush",
      "40:1"
     ],
     [
      "Three of a kind",
      "30:1"
     ],
     [
      "Straight",
      "5:1"
     ],
     [
      "Flush",
      "4:1"
     ],
     [
      "Pair",
      "1:1"
     ]
    ],
    "after": "High card loses this bet.",
    "bonus": true
   },
   {
    "id": "anteBonus",
    "title": "Ante Bonus",
    "note": "Automatic extra profit on the Ante if you Play a straight or better. No separate bet.",
    "rows": [
     [
      "Straight flush",
      "5:1"
     ],
     [
      "Three of a kind",
      "4:1"
     ],
     [
      "Straight",
      "1:1"
     ]
    ],
    "after": "Added even if the dealer wins, ties or doesn’t qualify. Fold cancels this bonus.",
    "bonus": true
   }
  ],
  "notes": [
   "A qualifying straight or better also earns the Ante Bonus if you Play."
  ]
 },
 "caribbean": {
  "goal": "Beat the dealer with your five cards. There is no draw or exchange.",
  "rule": [
   "Dealer qualifies",
   "A-K high or better"
  ],
  "steps": [
   [
    "Place the Ante",
    "You and the dealer each get five cards. You can see one of the dealer’s cards."
   ],
   [
    "Play or Fold",
    "Play costs twice your Ante. Fold ends your hand and loses the Ante."
   ],
   [
    "Compare hands",
    "Without A-K high or better, the dealer pays 1:1 on the Ante and returns Play. Otherwise the better hand wins."
   ]
  ],
  "pays": [
   {
    "id": "main",
    "title": "Ante",
    "note": "A win or a dealer who doesn’t qualify pays the same on the Ante.",
    "rows": [
     [
      "Ante",
      "1:1"
     ]
    ],
    "after": "",
    "bonus": false
   },
   {
    "id": "play",
    "title": "Play",
    "note": "Beat a qualifying dealer. A stronger winning hand can pay more on Play.",
    "rows": [
     [
      "Royal flush",
      "100:1"
     ],
     [
      "Straight flush",
      "50:1"
     ],
     [
      "Four of a kind",
      "20:1"
     ],
     [
      "Full house",
      "7:1"
     ],
     [
      "Flush",
      "5:1"
     ],
     [
      "Straight",
      "4:1"
     ],
     [
      "Three of a kind",
      "3:1"
     ],
     [
      "Two pair",
      "2:1"
     ],
     [
      "One pair",
      "1:1"
     ],
     [
      "A-K high",
      "1:1"
     ]
    ],
    "after": "If the dealer doesn’t qualify, Play is returned. A tie returns both main bets. If the dealer qualifies and beats you, you lose both.",
    "bonus": false
   }
  ],
  "notes": [
   "There is no separate bonus bet at this table."
  ]
 },
 "holdem": {
  "goal": "Use any five of your two cards and the five community cards to beat the dealer.",
  "rule": [
   "Dealer qualifies",
   "Pair of 4s or better"
  ],
  "steps": [
   [
    "Place the Ante",
    "AA Bonus is optional. You see your two cards and the first three community cards (the flop)."
   ],
   [
    "Call or Fold",
    "Call costs twice the Ante. Fold loses the Ante and any AA Bonus bet."
   ],
   [
    "Compare the best five",
    "After a Call, the last two community cards and the dealer’s cards are revealed. If the dealer doesn’t qualify, the Ante pays by hand strength and Call is returned."
   ]
  ],
  "pays": [
   {
    "id": "main",
    "title": "Call",
    "note": "Beat a qualifying dealer.",
    "rows": [
     [
      "Call",
      "1:1"
     ]
    ],
    "after": "Call is returned if the dealer doesn’t qualify.",
    "bonus": false
   },
   {
    "id": "ante",
    "title": "Ante",
    "note": "Paid when you win or when the dealer doesn’t qualify.",
    "rows": [
     [
      "Royal flush",
      "100:1"
     ],
     [
      "Straight flush",
      "20:1"
     ],
     [
      "Four of a kind",
      "10:1"
     ],
     [
      "Full house",
      "3:1"
     ],
     [
      "Flush",
      "2:1"
     ],
     [
      "Straight or lower",
      "1:1"
     ]
    ],
    "after": "A tie returns both main bets. If the dealer qualifies and beats you, you lose both.",
    "bonus": false
   },
   {
    "id": "aaBonus",
    "title": "AA Bonus",
    "note": "Optional. You must Call. Only your two cards and the first three community cards count.",
    "rows": [
     [
      "Royal flush",
      "100:1"
     ],
     [
      "Straight flush",
      "50:1"
     ],
     [
      "Four of a kind",
      "40:1"
     ],
     [
      "Full house",
      "30:1"
     ],
     [
      "Flush",
      "20:1"
     ],
     [
      "Pair of Aces through straight",
      "7:1"
     ]
    ],
    "after": "The 7:1 group includes two pair and three of a kind. A lower pair or high card loses. The last two cards and dealer result don’t affect this bet.",
    "bonus": true
   }
  ]
 },
 "blackjack": {
  "goal": "Get closer to 21 than the dealer without going over. Going over 21 is a bust.",
  "rule": [
   "Dealer stands",
   "All 17s, including soft 17"
  ],
  "steps": [
   [
    "Place a wager",
    "You get two cards and see one dealer card. Aces count as 1 or 11, face cards as 10 and all other cards at face value."
   ],
   [
    "Hit or Stand",
    "Hit draws one card. Stand keeps your total. If you bust, you lose even if the dealer later busts."
   ],
   [
    "Double",
    "On two cards, add the same wager, take exactly one card and stand."
   ],
   [
    "Split",
    "Two cards of equal value can split once. Match your wager and play each hand separately. Split Aces get only one more card each."
   ]
  ],
  "info": [
   [
    "Blackjack vs. 21",
    "An Ace and a 10-value card on the original deal make a natural blackjack. It beats any other 21. Two naturals tie. A 21 after splitting is an ordinary hand."
   ],
   [
    "Dealer rules",
    "The dealer draws below 17 unless everyone has a natural blackjack. A soft 17 counts an Ace as 11. You can double on two cards after splitting, except split Aces."
   ]
  ],
  "pays": [
   {
    "id": "main",
    "title": "Winning hands",
    "note": "Each split hand is settled separately.",
    "rows": [
     [
      "Natural blackjack",
      "3:2"
     ],
     [
      "Regular win",
      "1:1"
     ]
    ],
    "after": "Blackjack requires an Ace and a 10-value card on the original deal. Split hands pay the regular rate, even at 21.",
    "bonus": false
   }
  ],
  "notes": [
   "Equal totals return the wager unless just one hand has a natural blackjack. A dealer bust pays every hand that has not busted.",
   "No insurance or side bets at this table."
  ]
 },
 "baccarat": {
  "goal": "Back Player, Banker or Tie. Player and Banker are the two hands on the table, not the people seated.",
  "rule": [
   "Winning hand",
   "Closest to 9"
  ],
  "steps": [
   [
    "Choose your bets",
    "You may bet on more than one outcome. The table limit applies to the total of all your bets."
   ],
   [
    "Count the last digit",
    "Aces count as 1. Tens and face cards count as 0. Other cards keep their value. A 7 and a 6 total 13, so the score is 3."
   ],
   [
    "Watch the deal",
    "Each side gets two cards. A starting 8 or 9 ends the draw. Otherwise third cards are dealt automatically. No decision is needed."
   ]
  ],
  "info": [
   [
    "When is a third card drawn?",
    "After checking for an opening 8 or 9, Player draws on 0–5 and stands on 6–7. If Player stands, Banker draws on 0–5. If Player draws, Banker draws on 0–2; on 3 unless Player’s third card is 8; on 4 for 2–7; on 5 for 4–7; and on 6 for 6–7. Banker stands on 7."
   ]
  ],
  "pays": [
   {
    "id": "main",
    "title": "Winning bets",
    "note": "Only the last digit of each hand counts.",
    "rows": [
     [
      "Player",
      "1:1"
     ],
     [
      "Banker",
      "0.95:1"
     ],
     [
      "Tie",
      "8:1"
     ]
    ],
    "after": "A Banker win pays 95% of the bet as profit. On a tie, Player and Banker bets are returned and a Tie bet pays 8:1.",
    "bonus": false
   }
  ],
  "notes": [
   "A Tie bet loses if either side wins. No separate bonus bet is offered."
  ]
 }
};
// Local table guide. Nothing in the dialog submits a game action or requests a hand.
// Keep it outside the table mount: a card flip or poll must not reset reading position.
const guideButton='<button type="button" id="table-help" aria-haspopup="dialog" aria-controls="game-guide" aria-label="How to play '+esc(names[game])+' and payouts" title="Game guide"><span aria-hidden="true">?</span></button>';
let openedGuide=null;
function guideHands(){
 if(game==='blackjack'||game==='baccarat')return '';
 const rows=game==='three'?[
  ['Straight flush','Q♥ J♥ 10♥'],['Three of a kind','8♥ 8♣ 8♦'],['Straight','6♠ 5♣ 4♥'],
  ['Flush','Q♦ 8♦ 2♦'],['Pair','K♣ K♥ 6♠'],['High card','A♣ 7♥ 2♠']
 ]:[
  ['Royal flush','A♠ K♠ Q♠ J♠ 10♠'],['Straight flush','8♦ 7♦ 6♦ 5♦ 4♦'],['Four of a kind','9♥ 9♣ 9♦ 9♠ 3♥'],
  ['Full house','K♠ K♥ K♦ 4♠ 4♦'],['Flush','A♣ J♣ 9♣ 5♣ 2♣'],['Straight','9♥ 8♣ 7♠ 6♣ 5♥'],
  ['Three of a kind','7♥ 7♦ 7♣ J♠ 4♣'],['Two pair','J♣ J♥ 5♣ 5♥ 3♦'],['Pair','Q♣ Q♠ 7♠ 5♥ 3♦'],['High card','A♣ 10♥ 7♦ 5♥ 2♣']
 ];
 const strip=rows.map(([title,example])=>'<li><span>'+title+'</span><span class="rank-cards" aria-label="'+example+'">'+example.split(' ').map(face=>
  '<i aria-hidden="true" class="ink-'+['♠','♥','♦','♣'].indexOf(face.slice(-1))+'">'+face.slice(0,-1)+'<b>'+face.slice(-1)+'</b></i>').join('')+'</span></li>').join('');
 return '<details class="guide-more"><summary>Hand rankings</summary><p>Strongest first. If the combinations match, the next highest card (kicker) can decide the winner. Suits never break a tie.</p><ul class="guide-ranks">'+strip+'</ul><p>An Ace can be high or low in a straight: '+(game==='three'?'A-K-Q or 3-2-A.':'A-K-Q-J-10 or 5-4-3-2-A.')+'</p></details>'
}
function guideMore([title,body]){
 return '<details class="guide-more"><summary>'+esc(title)+'</summary><p>'+esc(body)+'</p></details>';
}
function tableGuideControls(){
 const base=game==='baccarat'?'the total across all bets':game==='blackjack'?'the original wager':'the Ante only';
 const times='readyDeadline' in room?' When more than one player is in, the first Ready starts a 10-second window. Everyone ready means an immediate deal. Unready seats skip that hand without paying.':'';
 const timeout=game==='blackjack'?'Stand':game==='ultimate'?'Check if available, otherwise Fold':game==='novo'||game==='russian'?'Accept for a dealer redraw offer, otherwise Fold':'Fold';
 const clock=game==='baccarat'?'':' When a 30-second turn clock runs out, the table chooses '+timeout+'.';
 return '<details class="guide-more"><summary>Table controls & timing</summary>'+
  '<p>Choose a 1, 5, 10 or 25 chip and tap a betting spot. The table limit applies to '+base+'. '+(wagerKeys(game).length>1&&game!=='baccarat'?'Optional side bets are capped at 25 chips each.':'')+'</p>'+
  '<p><b>Repeat</b> restores your last opening bets. <b>Ready</b> confirms them.'+times+'</p>'+
  '<p><b>Manual</b> lets you turn over your own cards one at a time.'+(game==='baccarat'?'':' <b>Show cards</b> reveals your cards to the table. If your hand changes, show it again to share the new cards.')+clock+'</p>'+
  '<p><b>Wagered</b> includes all bets and fees. <b>Paid</b> includes returned bets and bonuses. The signed result is Paid minus Wagered. After about three seconds the table returns to betting.</p></details>'
}
function guidePlay(g){
 return '<p class="guide-goal">'+esc(g.goal)+'</p><div class="guide-rule"><span>'+esc(g.rule[0])+'</span><strong>'+esc(g.rule[1])+'</strong></div>'+
  '<ol class="guide-steps">'+g.steps.map(([title,body])=>'<li><h3>'+esc(title)+'</h3><p>'+esc(body)+'</p></li>').join('')+'</ol>'+
  (g.info||[]).map(guideMore).join('')+guideHands()+tableGuideControls()
}
// A worked example for ONE wager only, not a new bet or a balance estimate.
function guideExample(block,row){
 const [up,down]=row[1].split(':').map(Number);
 const low=table.min||1,high=table.max||25;
 const unit=Math.max(low,Math.min(high,['blackjack','baccarat'].includes(game)?10:5));
 const stake=unit*((block.id==='play'||(game==='holdem'&&block.id==='main'))?2:1);
 const profit=Math.round(stake*up/down*100)/100;
 if(block.id==='anteBonus')return 'Ante '+fmt(stake)+' · Extra profit <b>+'+fmt(profit)+'</b>. The main bet settles separately.';
 return 'Bet '+fmt(stake)+' · Profit <b>+'+fmt(profit)+'</b> · Paid <b>'+fmt(stake+profit)+'</b>'
}
function guideSchedule(g,bonus){
 const intro='<p class="guide-odds-hint">Ratios show profit. Tap a row for a payout example.</p>';
 const charts=g.pays.filter(b=>!!b.bonus===bonus).map(b=>{
  const list=b.rows.map(row=>'<details class="guide-odd"><summary><span>'+esc(row[0])+'</span><strong>'+esc(row[1])+'</strong></summary>'+
    '<p>'+guideExample(b,row)+'</p></details>').join('');
  return '<section class="guide-chart" data-payout="'+esc(b.id)+'"><h3>'+esc(b.title)+'</h3><p>'+esc(b.note)+'</p><div class="guide-odds">'+list+'</div>'+
   (b.after?'<p class="guide-after">'+esc(b.after)+'</p>':'')+'</section>'
 }).join('');
 const notes=bonus?(g.bonusNotes||[]).map(([title,body])=>'<section class="guide-chart"><h3>'+esc(title)+'</h3><p>'+esc(body)+'</p></section>').join(''):
   (g.notes||[]).map(note=>'<p class="guide-note">'+esc(note)+'</p>').join('');
 return intro+(!bonus&&g.payIntro?'<p class="guide-note">'+esc(g.payIntro)+'</p>':'')+charts+notes;
}
function guideTab(id,focus=true){
 const box=openedGuide;if(!box)return;
 const tabs=[...box.querySelectorAll('[data-guide-tab]')],current=tabs.find(t=>t.dataset.guideTab===id);
 if(!current)return;
 for(const el of tabs){
  const on=el===current;
  el.setAttribute('aria-selected',String(on));el.tabIndex=on?0:-1;
  const sheet=box.querySelector('#guide-panel-'+el.dataset.guideTab);
  sheet.hidden=!on;
  if(on)sheet.scrollTop=0;
 }
 if(focus)current.focus({preventScroll:true});
}
function guideTick(){
 if(!openedGuide)return;
 const ready=hasReadyClock(),self=room.turn&&view===room.turn,limit=ready?room.readyDeadline:room.deadline;
 const clock=openedGuide.querySelector('#guide-clock');
 if(!clock)return;
 const seconds=limit?Math.max(0,Math.min(ready?10:30,Math.ceil((limit-serverTime())/1000))):0;
 const status=ready?'Deal in '+seconds+'s':self?(limit?'Your turn · '+seconds+'s left':'Your turn'):'';
 if(clock.textContent!==status)clock.textContent=status;
 clock.hidden=!status;
 clock.classList.toggle('urgent',!!limit&&seconds<=5)
}
function closeGuide(){
 const box=openedGuide;if(!box)return;
 openedGuide=null;
 if(box.open)box.close();
 box.replaceChildren();
 document.querySelector('#table-help')?.focus({preventScroll:true})
}
function openGuide(){
 const box=document.querySelector('#game-guide'),data=tableGuides[game];
 if(!box||!data||openedGuide)return;
 stopTransfers();
 const tabs=[['play','How to play'],['pay','Payouts']];
 if(data.pays.some(b=>b.bonus))tabs.push(['bonus','Bonuses']);
 const type=game==='blackjack'?'Wager':game==='baccarat'?'Total bet':'Ante';
 const limit=table.min===table.max?fmt(table.min):fmt(table.min)+'–'+fmt(table.max);
 const nav=tabs.map(([id,label])=>'<button type="button" role="tab" id="guide-tab-'+id+'" data-guide-tab="'+id+'" aria-controls="guide-panel-'+id+'">'+label+'</button>').join('');
 const body=tabs.map(([id])=>'<div role="tabpanel" id="guide-panel-'+id+'" tabindex="0" aria-labelledby="guide-tab-'+id+'" hidden>'+(id==='play'?guidePlay(data):guideSchedule(data,id==='bonus'))+'</div>').join('');
 box.innerHTML='<div class="guide-head"><img class="guide-art" alt="" src="art/'+game+'.webp"><div><h2 id="guide-game">'+esc(names[game])+'</h2>'+
  '<span class="guide-limit">'+chipIcon+type+' '+limit+' chips</span></div><button type="button" id="guide-close" aria-label="Close guide" autofocus>×</button></div>'+
  '<div class="guide-nav" role="tablist" aria-label="Game guide">'+nav+'</div><div id="guide-clock" role="timer" hidden></div>'+body;
 openedGuide=box;
 guideTab('play',false);guideTick();
 box.querySelectorAll('.guide-odd').forEach(el=>el.ontoggle=()=>{
  if(el.open&&el.isConnected&&el.getClientRects().length)el.scrollIntoView({block:'nearest'});
 });
 box.oncancel=e=>{e.preventDefault();closeGuide()};
 box.onclose=()=>{if(openedGuide===box&&!box.open)closeGuide()};
 box.showModal();
}
function guideKeys(e){
 if(e.key==='Escape'){e.preventDefault();closeGuide();return}
 if(!e.target.closest?.('[data-guide-tab]'))return;
 const tabs=[...openedGuide.querySelectorAll('[data-guide-tab]')];
 const delta={ArrowLeft:-1,ArrowRight:1}[e.key];
 if(!delta&&e.key!=='Home'&&e.key!=='End')return;
 e.preventDefault();
 const index=e.key==='Home'?0:e.key==='End'?tabs.length-1:(tabs.indexOf(e.target)+delta+tabs.length)%tabs.length;
 guideTab(tabs[index].dataset.guideTab)
}
function guideClick(e){
 if(e.target.closest('#guide-close')){closeGuide();return}
 if(e.target===openedGuide){
  const r=openedGuide.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeGuide();
  return
 }
 const tab=e.target.closest('[data-guide-tab]');
 if(tab)guideTab(tab.dataset.guideTab)
}

function tableTools(p){
 if(drawer!=='menu')return '';
 const between=betweenHands(),btn=(label,type,disabled)=>actBtn(label,type,'quiet',disabled?'disabled':'');
 return '<div class="scrim" data-dismiss="1"></div><section class="table-menu" role="dialog" aria-modal="true" aria-label="Table options"><div class="menu-hero"><div><strong>Table options</strong><span>'+esc(names[game])+' · Table '+table.number+'</span></div><button id="close-menu" aria-label="Close">×</button></div>'+
  (p?btn('+ 500 table chips','topup',!between||wallet<500)+(!between?'<small>Available between hands</small>':''):'')+
  '<button type="button" id="menu-guide">How to play &amp; payouts</button><button id="menu-back">Back to Casino</button></section>';
}
// A cosmetic face-down transfer only. The same server responses still
// determine card identity, dealer visibility and action deadlines.
let shoeView=null;
function dealFromShoe(h){
 if(game!=='blackjack')return;
 if(!h||room.phase==='betting'){shoeView=null;return}
 const before=shoeView?.key===dealKey?shoeView:null;
 const visible=room.dealer.map((c,i)=>!!c&&dealerVisible(i));
 const hands=h.hands?.length?h.hands.map(x=>x.cards.length):[h.player.length];
 shoeView={key:dealKey,visible,hands,opening:before?.opening||0};
 if(document.hidden||typeof window.matchMedia!=='function'||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const shoe=$('.dealing-shoe');
 if(!shoe||typeof shoe.animate!=='function')return;
 const box=shoe.getBoundingClientRect(),frame=shoe.parentElement.getBoundingClientRect();
 const hero=[...document.querySelectorAll('.shared-own .shared-cards')];
 const bank=[...document.querySelectorAll('.shared-dealer-cards .card')];
 function slide(node,delay=0,duration=230){
  if(!node)return;
  const target=node.getBoundingClientRect();
  const x=box.left+box.width*.21-target.left-target.width/2;
  const y=box.top+box.height*.84-target.top-target.height/2;
  const layer=document.createElement('span');
  layer.className='card back shoe-flight';layer.setAttribute('aria-hidden','true');
  layer.style.cssText='position:absolute;pointer-events:none;left:'+(target.left-frame.left)+'px;top:'+(target.top-frame.top)+'px;width:'+target.width+'px;height:'+target.height+'px;z-index:2';
  shoe.parentElement.appendChild(layer);
  const opts={duration,delay,fill:'backwards',easing:'cubic-bezier(.25,.66,.31,1)'};
  const motion=layer.animate([
   {transform:'translate('+x+'px,'+y+'px) scale(.48) rotate(55deg)',opacity:0},
   {offset:.12,opacity:1},
   {offset:.87,opacity:1},
   {transform:'translate(0,0) scale(1) rotate(0)',opacity:0}
  ],opts);
  node.animate([{opacity:0},{opacity:0,offset:.78},{opacity:1}],opts);
  motion.onfinish=motion.oncancel=()=>layer.remove();
 }
 if(room.phase==='dealing'){
  if(!before)for(const i of [0,1]){slide(hero[0]?.children[i],i*270,150);slide(bank[i],130+i*270,132)}
  return;
 }
 if(!before)return;
 for(let i=0;i<hands.length;i++){
  const split=hands.length>before.hands.length;
  const from=split?1:before.hands[i]??hands[i];
  for(let j=from;j<hands[i];j++)slide(hero[i]?.children[j],split?i*135:0);
 }
 for(let i=2;i<visible.length;i++)if(visible[i]&&!before.visible[i])slide(bank[i]);
}

function azureChoices(p){
 const stage=room.phase,ms=stage==='pre'?[4,3]:stage==='flop'?[2]:[1];
 const calls=ms.map(m=>{
  const price=m*p.hand.ante;
  return actBtn('<b>'+m+'×</b><span>'+fmt(price)+'</span>','play','az-coin','aria-label="Play '+m+'× · '+fmt(price)+' chips" data-mult="'+m+'" '+(p.stack<price?'disabled':''));
 }).join('');
 const end=stage==='river'?actBtn('Fold','fold','az-coin'):actBtn('<span>Check</span>','check','az-coin');
 return '<div class="shared-actions az-choices">'+calls+end+'</div>';
}
// Payout text comes from the same per-game guide as the help dialog.
const oddsPanels={
 ultimate:['trips','blind'],novo:['play','express'],russian:['play','bonus'],
 three:['pairPlus','anteBonus'],caribbean:['play','main'],holdem:['ante','aaBonus'],
 blackjack:['main'],baccarat:['main']
};
function azureOdds(){
 return oddsPanels[game].map((id,i)=>{
  const pay=tableGuides[game].pays.find(x=>x.id===id);
  const short={'Pair of Aces through straight':'AA–Straight','Five face cards (J, Q, K)':'5 face cards'};
  return '<section class="az-odds '+(i?'az-blind-pay':'az-trips-pay')+'" aria-label="'+esc(pay.title)+' payouts"><h2>'+esc(pay.title)+'</h2>'+
   pay.rows.map(([name,odds])=>'<div><span>'+esc(short[name]||name)+'</span><b>'+esc(odds)+'</b></div>').join('')+'</section>'
 }).join('');
}
function activeChips(p,b,receipt){
 if(!p?.hand)return '';
 if(receipt)return receiptSpot(p.result,receipt);
 const h=p.hand,d=confirmedDraft();
 // Keep a visual target for the chips even if a reconnect omitted the draft.
 if(game==='blackjack')return twentyOneLive(h);
 if(!d)return stakeMarkup(p,null);
 if(game==='baccarat')return baccaratStation(d,true,true);
 if((game==='holdem'||game==='caribbean')&&!b&&!p.result)return studStation({ante:h.ante,aaBonus:d.aaBonus,play:h.play||h.bet},true,true);
 if(game==='ultimate')return ultimateStation({ante:h.ante,trips:d.trips,play:h.play||h.bet},true,true);
 const spot=(key,name,n)=>n>0?'<span class="live-spot az-'+key+'"><b>'+esc(name)+'</b><span class="ring">'+chip(n)+'</span></span>':'';
 const stakes=spot('ante','Ante',h.ante)+
  spot('play',game==='holdem'?'Call':'Play',h.play||h.bet)+spot('draw','Draw',(h.drawCost||0)+(h.dealerDrawCost||0));
 const pair=b&&game==="novo"&&revealed===h.player.length&&!ownPending()&&handLabel(game,h.player)==="One pair + A-K";
 const details=sideWagers(p,b)+(pair?"<span>One pair + A-K</span>":"");
 return '<div class="table-stake live-row">'+stakes+(details?'<div class="stake-line">'+details+'</div>':'')+'</div>';
}
function azureBank(p,bet,receipt){
 const hand=p?.hand,stack=p?stackText(p):'';
 const amount=bet?openingTotal(game,draftOf(p)):hand?stakeFor(p):0;
 const total=hand&&!receipt&&!confirmedDraft()&&!hand.hands?.length?'…':fmt(amount);
 const add=p&&betweenHands()&&!concealedResult()&&wallet>=500?'<button data-event="topup" aria-label="Add 500 table chips">+500</button>':'';
 return '<div role="contentinfo" class="az-bank cash-line">'+
 (p?'<div class="table-bank"><span>Table chips</span><strong class="hero-stack'+(stack.length>9?' az-long':'')+'">'+stack+'</strong></div><div class="cash-item"><span>Total bet</span><strong>'+total+'</strong></div>':
 '<div class="cash-item"><span>Table '+table.number+'</span><strong>'+room.players.length+'/6 seats</strong></div>')+
 '<div class="cash-item"><span>Casino balance</span><strong'+(fmt(wallet).length>9?' class="az-long"':'')+'>'+fmt(wallet)+'</strong></div>'+add+'</div>';
}
function azureScreen({p,h,bet,own,face,boardRun,hasBoard,b,finish,receipt,canShow,soundLabel,swapHint,shoe}){
 const active=!!h||room.dealer.length>0,group=room.players.length>1;
 const printed='<div class="az-mark" role="img" aria-label="POKERTEN Casino"></div>';
 const rule=tableGuides[game].rule;
 const topic=game==="blackjack"&&!active?twentyOnePrint():'<div class="az-title"><h1>'+esc(names[game])+'</h1><b>POKERTEN CASINO</b><span>'+esc(rule[0])+' · '+esc(rule[1])+'</span></div>';
 const menu='<header class="shared-top az-top"><button id="shared-back" aria-label="Back to Casino"><i aria-hidden="true"></i> Casino</button>'+
  '<div class="tool-group">'+guideButton+'<button id="shared-sound" aria-label="'+soundLabel+'" title="'+soundLabel+'" aria-pressed="'+sound+'"><span class="speaker"></span><span class="sr-only">'+soundLabel+'</span></button>'+
  '<button id="table-more" aria-expanded="'+(drawer==='menu')+'" aria-label="Table options">•••</button></div></header>';
 const status='<div class="az-session">Table '+table.number+' · Hand #'+(room.roundNo||'—')+' · '+room.players.length+'/6 seats</div>';
 const tools=clockMarkup()+fanPeek()+activity()+revealButton()+
  (canShow?'<button class="show-cards" data-event="show">'+(p.shown?'Show again':'Show cards')+'</button>':'')+seatBar(p);
 const note=bet?(p.sitOut?'Sitting out':p.ready?'Ready · Waiting for players':hasReadyClock()?'Tap Ready to join this hand':game==='caribbean'?'Tap Ante to bet':game==='holdem'?'Ante required · AA Bonus optional':game==='blackjack'?'Tap your gold circle to bet':game==='ultimate'?'Ante = Blind · Trips optional':'Select a chip, then tap a bet'):!active&&!p&&room.players.length<6?'Choose an open seat':'';
 const spot=h?activeChips(p,b,receipt):wagerSpots(bet?p:null);
 const banner=h?ribbon(b,p,finish):'';
 const caption=swapHint&&!ownPending()?'<div class="card-hint">'+swapHint+'</div>':'';
 const body=controls(p,finish);
 const dock='<aside class="az-dock shared-panel'+(!p?' az-watch':'')+(receipt?' az-finish':'')+(bet?' az-betbar':'')+'">'+
  (receipt?.legs.length?receiptRow(receipt):'')+caption+body+'</aside>';
 const seats=Array.from({length:6},(_,i)=>occupiedSeat(i+1)).join('');
 const state=(group?' az-group':'')+(hasBoard?' with-board':'')+(active?' in-play':' open-felt')+(room.phase==='betting'?' az-betting':'')+(!h&&!bet?' az-viewing':'')+(view?' seated':'')+(b?' award':'')+(finish?' finish '+finish.color+(finish.pulse?' landed':''):'');
 return menu+'<div class="shared-layout azure-layout"><section class="shared-scene"><div class="shared-stage game-'+game+' azure studio-'+dealerIndex+'">'+
  '<div class="az-corner" aria-hidden="true"></div><div class="az-tint" aria-hidden="true"></div><div class="shared-dealer">'+status+tools+'</div>'+
  '<div class="shared-felt az-felt'+state+'"><div class="dealer-tray" aria-hidden="true"></div>'+printed+(game==="blackjack"&&!active?"":azureOdds())+topic+shoe+
  (note?'<div class="az-note">'+note+'<small>'+esc(limitText())+'</small></div>':'')+face+boardRun+
  banner+own+spot+seats+'</div></div></section>'+dock+
  azureBank(p,bet,receipt)+'</div>'+tableTools(p)
}

function render(){
 syncReveal();
 const p=me(),h=p?.hand,bet=room.phase==='betting'&&p,hasBoard=room.visibleBoard>0;
 const canShow=!!h&&!mustFinish()&&room.players.length>1&&!['dealing','draw'].includes(room.phase)&&game!=='baccarat';
 const canExchange=!!h&&!mustFinish()&&['novo','russian'].includes(game)&&room.phase==='decision'&&room.turn===p.id&&!h.modified&&!h.instant;
 const b=awardFor(p),finish=visibleFinish(p);
 const receipt=finish?receiptFor(game,h,p.result,confirmedDraft(),earlyPaid(p)):null;
 const bonusBoard=b&&hasBoard&&h&&!ownPending()&&!boardPending()&&['aaBonus','trips'].includes(b.key)?
   ptVisibleRank(game,h.player,room.board.slice(0,b.key==='aaBonus'?3:5))?.core.map(i=>i-h.player.length):null;
 const dealer=room.dealer.length?room.dealer.map((c,i)=>tableFace(c||shownDealer[i],!dealerVisible(i),'dealer',i,finish,false)).join(''):'';
 const board=room.board.length?room.board.slice(0,room.visibleBoard).map((c,i)=>tableFace(c,i>=openBoard,'board',i,finish,bonusBoard?.includes(i))).join(''):'';
 if(!studioAt||room.phase==='betting'){studioAt=Math.floor(serverTime()/1200000);dealerIndex=studioAt%2}
 const soundLabel=sound?'Sound on':'Sound off';
 const own=h?'<div class="shared-own">'+myCards(p,b,finish)+'</div>':'';
 const swapHint=canExchange?(h.insuranceDraft?'A new draw resets insurance':selected.length?selected.length+' selected':'Tap '+(game==='novo'?'2':'1')+'–5 cards to exchange'):'';
 const boardRun=board?'<div class="shared-board">'+board+'</div>':'';
 const face=dealer?'<div class="shared-dealer-cards '+(room.dealer.length>2?'extended':'')+'" style="--count:'+room.dealer.length+'">'+dealer+'</div>':'';
 const shoe=game==='blackjack'?'<img class="dealing-shoe" src="shoe.webp" alt="Blackjack dealing shoe" width="490" height="327">':'';
 const lastMenuFocus=document.activeElement?.closest?.('.table-menu')?.querySelector(':focus')?.id;
 const restoreMenuFocus=!drawer&&!!document.querySelector('.table-menu');
 $('#shared-app').innerHTML=azureScreen({p,h,bet,own,face,boardRun,hasBoard,b,finish,receipt,canShow,soundLabel,swapHint,shoe});
 if(drawer==='menu'){
  document.querySelector('.shared-top').inert=true;
  document.querySelector('.shared-layout').inert=true;
  const focusTarget=lastMenuFocus&&document.getElementById(lastMenuFocus);
  (focusTarget||$('#close-menu')).focus?.({preventScroll:true});
 }else if(restoreMenuFocus)$('#table-more').focus?.({preventScroll:true});
 updateClock();
 dealFromShoe(h);flipScene();chipScene(p,b,receipt);afterResult()
}


document.addEventListener('keydown',e=>{if(openedGuide){guideKeys(e);return}if(e.key==='Escape'&&(drawer||enlarged)){drawer='';enlarged=null;render()}});
document.addEventListener('click',e=>{
 if(openedGuide){guideClick(e);return}
 if(e.target.closest('#menu-guide')){drawer='';render();openGuide();return}
 if(e.target.closest('#table-help')){openGuide();return}
 if(e.target.closest('[data-dismiss]')){drawer='';render();return}
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.peek||b.id==='close-peek'){
  const other=room.players.find(p=>p.seat===Number(b.dataset.peek));
  enlarged=other&&shownHand(other)&&enlarged?.id!==other.id?{id:other.id,round:room.roundNo}:null;
  lastInput=Date.now();render();return
 }
 if(b.id==='table-more'||b.id==='close-menu'){drawer=drawer?'':'menu';render();return}
 if(b.id==='menu-back'||b.id==='full-back'){drawer='';render();returnToLobby();return}
 if(drawer){drawer='';render()}
 lastInput=Date.now();enableCues();
 if(b.id==='reveal-mode'){
  manual=!manual;try{localStorage.setItem(modeKey,manual?'manual':'auto')}catch{}
  nextHero=Date.now()+400;render();return
 }
 if(b.dataset.reveal!==undefined||b.id==='reveal-next'){
  if(manual&&ownPending()){
   manualTap=b.id==='reveal-next'?faceUp.indexOf(false):Number(b.dataset.reveal);
   if(manualTap>=0&&!faceUp[manualTap])render();else manualTap=-1;
  }
  return;
 }
 if(b.dataset.seatAction){seatAction(b.dataset.seatAction);return}
 if(b.id==='shared-back'){returnToLobby();return}
 if(b.dataset.refresh){transact({type:'tick'},true);return}
 if(b.id==='shared-sound'){sound=!sound;if(!sound)stopCues();localStorage.setItem('pt-casino-sound',sound?'on':'off');render();if(sound)playSound('chip');return}
 if(b.dataset.join){if(!view)transact({type:'join',seat:Number(b.dataset.join)});return}
 if(b.dataset.denom){denom=Number(b.dataset.denom);render();return}
 if(b.dataset.select!==undefined){const i=Number(b.dataset.select);selected=selected.includes(i)?selected.filter(j=>j!==i):[...selected,i];render();return}
 const p=me();if(!p)return;
 if(b.dataset.event==='repeat'){repeatWager(p);return}
 if(b.dataset.wager){editWager({type:'chip',key:b.dataset.wager,value:denom});return}
 if(b.dataset.event==='ready'||b.dataset.event==='clear'){editWager({type:b.dataset.event});return}
 if(editing){notify('Wait for your wager to be confirmed.');return}
 if(b.dataset.event==='show'&&'readyDeadline' in room){
  if(p.hand&&!mustFinish())transact({type:'show',roundNo:room.roundNo,cardCount:p.hand.player.length,modified:!!p.hand.modified});
  return;
 }
 if(b.dataset.event){const ev={type:b.dataset.event};if(b.dataset.mult)ev.mult=Number(b.dataset.mult);if(b.dataset.amount!==undefined)ev.amount=Number(b.dataset.amount);if(ev.type==='exchange')ev.indices=selected.slice().sort((a,b)=>a-b);if(ev.type==='topup')ev.amount=500;transact(ev)}
});
async function init(){
 $('#shared-app').innerHTML='<div class="shared-prompt">Connecting to POKERTEN…</div>';
 try{
  if(!validTable(tableId)){location.replace('index.html?club='+encodeURIComponent(clubId));return}
  if(!await currentUser()||!clubId){location.replace('index.html');return}
  enabled=true;await transact({type:'tick'},true);setInterval(updateClock,150);
 }catch(e){$('#shared-app').innerHTML='<div class="shared-prompt">Casino access is not available. <a href="../">Return to POKERTEN</a></div>'}
}
let started=false;
function resume(){
 clearTimeout(pollTimer);clearTimeout(revealTimer);
 if(document.hidden){stopTransfers();clearTimeout(nextTimer);stopCues();return}
 lastInput=Date.now();
 if(!started){started=true;init()}else{lastRenderKey='';schedule(0)}
}
document.addEventListener('visibilitychange',resume);
window.addEventListener('online',resume);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
resume();
