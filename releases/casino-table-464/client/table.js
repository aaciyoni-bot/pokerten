import {sharedGames,wagerKeys,openingTotal,EXTRA_GAMES,bjScore,insuranceLimits,emptyRoom} from './ui-values.js';
import {currentUser,call,clubId} from './api.js';
const names={ultimate:"Ultimate Texas Hold’em",novo:'Novo Poker',russian:'Russian Poker',...Object.fromEntries(Object.entries(EXTRA_GAMES).map(([k,g])=>[k,g.name]))};
const requested=new URL(location.href).searchParams.get('game'),game=sharedGames.includes(requested)?requested:'ultimate';
const $=s=>document.querySelector(s),fmt=n=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:2}),esc=s=>String(s).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[k]);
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
  if(!openingTotal(game,batch.preview))return;
  batch.locked=true;
 }else{
  const draft=nextDraft(batch.preview,ev),total=openingTotal(game,draft);
  if(Object.values(draft).some(v=>v>25)||game==='baccarat'&&total>25){notify('Opening limit: 25 chips.');return}
  if(total>p.stack){notify('Not enough table chips.');return}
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
   const busy=document.querySelector('[aria-busy="true"]');
   if(busy){busy.removeAttribute('aria-busy');busy.disabled=false}
  }
  schedule()
 }
}
async function send(ev,quiet){
 try{
  let op=ev.type==='tick'?'poll':ev.type==='join'?'join':ev.type==='leave'?'leave':ev.type==='topup'?'topup':'action',data={clubId,game,op};
  if(op!=='poll')data.requestId=crypto.randomUUID();
  if(op==='join')data.seat=ev.seat;else if(op==='topup')data.amount=ev.amount;else if(op==='action')data.event=ev;
  const previous=openingSnapshot();
  const start=Date.now();
  const response=await call('pkCasinoBetaGame',data);
  // serverNow is sampled at transaction start. Do not add a full return trip
  // to each automatic phase, or move a live player's deadline.
  tripAllowance=Math.min(390,Math.max(0,Math.round((Date.now()-start)*.5)));
  room=response.room;view=response.ownId||'';wallet=response.wallet;clockOffset=room.serverNow-Date.now()+(room.readyAt?tripAllowance:0);
  pendingMove=response.pendingMove===true;
  rememberWager(ev,previous);
  if(pendingMove){
   clearTimeout(revealTimer);lastRenderKey='';retries=0;
   $('#shared-app').innerHTML='<div class="shared-prompt">Your previous hand is finishing. Its chips will return to your original club.<br><button type="button" data-refresh="1" class="quiet">Check status</button> <button type="button" id="shared-back" class="quiet">Back to Casino</button></div>';
   return false
  }
  if(ev.type==='exchange'||ev.type==='buy-sixth'||ev.type==='new-hand'||ev.type==='show')selected=[];
  const k=JSON.stringify([room.version,room.phase,room.dealer,room.board,view,wallet]);
  if(!quiet||k!==lastRenderKey){lastRenderKey=k;render()}else updateClock();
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
  if(!quiet||retries===1)notify(errorMessage(e));
  if(/permission-denied|unauthenticated/.test(e.code||'')){enabled=false;$('#shared-app').innerHTML='<div class="shared-prompt">Casino access is unavailable. <a href="../">Back to POKERTEN</a></div>'}
  return false
 }
}
async function returnToLobby(){
 if(actionPending||editing){notify('Please wait for your previous action.');return}
 if(view&&(!await transact({type:'leave'})||view))return;
 enabled=false;clearTimeout(pollTimer);
 location.assign('index.html?club='+encodeURIComponent(clubId))
}
const cName=c=>({11:'J',12:'Q',13:'K',14:'A'}[c.r]||c.r)+' '+c.s;
function card(c,back=false){if(!c||back)return '<span class="card back" aria-label="Face-down card"></span>';const row=({'♠':0,'♥':1,'♦':2,'♣':3})[c.s];return '<span class="card printed" aria-label="'+esc(cName(c))+'" style="--face-x:'+((c.r-2)/12*100)+'%;--face-y:'+(row/5*100)+'%"></span>'}
function chip(n){return '<span class="casino-chip shared-chip" style="--chip-color:'+({1:'#8494a8',5:'#bf2626',10:'#2879bd',25:'#0e7a45'}[n]||'#76a9a8')+'"><span class="casino-chip-inner">'+fmt(n)+'</span></span>'}
// Reveal locally rather than polling the server for each visual frame.
let revealTimer=null,winKey='',dealKey='',revealed=0,shownDealer=[],dealerStepAt=0;
function syncReveal(){
 clearTimeout(revealTimer);
 if(document.hidden)return;
 const key=room.game+':'+room.roundNo+':'+view;
 if(key!==dealKey){selected=[];dealKey=key;shownDealer=[];revealed=0;dealerStepAt=0}
 const cards=me()?.hand?.player||[],now=serverTime();
 if(room.phase==='dealing'){
  if(revealed<cards.length&&playerVisible(revealed)){
   revealed++;playSound('deal');
  }
 }else revealed=cards.length;
 if(!['showdown','settled','dealer-choice'].includes(room.phase)){
  shownDealer=room.dealer.slice();
 }else{
  const i=room.dealer.findIndex((c,j)=>c&&!shownDealer[j]);
  if(i>=0&&now>=dealerStepAt){
   shownDealer[i]=room.dealer[i];dealerStepAt=now+340;playSound('flip')
  }
 }
 const pending=room.dealer.some((c,i)=>c&&!shownDealer[i]);
 if(!pending&&room.phase==='settled'&&me()?.result?.net>0&&winKey!==key){winKey=key;playSound('win')}
 if(pending||room.phase==='dealing'&&revealed<cards.length){
  const wait=pending?Math.max(65,dealerStepAt-now):Math.max(100,Math.min(430,revealAt(revealed)-now));
  revealTimer=setTimeout(()=>{if(!document.hidden&&enabled)render()},wait);
 }
}
function dealerVisible(i){return !!shownDealer[i]}
function revealAt(i){return room.readyAt-Math.max(1400,(game==='ultimate'?2:game==='novo'||game==='russian'?5:EXTRA_GAMES[game].hero)*570)+(i+1)*430}
function playerVisible(i){return room.phase!=='dealing'||serverTime()>=revealAt(i)}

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
  best={rank,high,score,indices,name:names[rank]};
 }
 if(three)evaluate([0,1,2]);
 else{
  const n=cards.length;
  for(let a=0;a<n-4;a++)for(let b=a+1;b<n-3;b++)for(let c=b+1;c<n-2;c++)
   for(let d=c+1;d<n-1;d++)for(let e=d+1;e<n;e++)evaluate([a,b,c,d,e]);
 }
 return best;
}
function handLabel(game,player,board=[]){
 return ptVisibleRank(game,player,board)?.name||'';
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
 const charged=openingTotal(game,d)+(h?.bet||0)+(h?.play||0)+(h?.drawCost||0)+(h?.dealerDrawCost||0)+(h?.insurance||0);
 const actual=room.phase==='settled'?p.result?.stake:opening.stack-p.stack;
 if(!h||opening.id!==view||opening.round!==room.roundNo||h.ante!==d.ante||
    !Number.isFinite(actual)||Math.round(actual*100)!==Math.round(charged*100)){
  opening=null;firstBonus=null;
 }
}
function openingSnapshot(){
 const p=me();
 if(!p||room.phase!=='betting'||!p.draft||!p.draft.ante)return null;
 return {id:view,round:room.roundNo+1,draft:{...p.draft},ready:p.ready,stack:p.stack}
}
const sideName={express:game==='russian'?'Bonus':'Express Bonus',dealerBonus:'Dealer bonus',trips:'Trips',aaBonus:'AA Bonus',pairPlus:'Pair Plus'};
const pendingDealer=()=>room.dealer.some((c,i)=>c&&!dealerVisible(i));
const concealedResult=()=>room.phase==='settled'&&pendingDealer();
const visibleParts=p=>room.phase==='settled'&&!pendingDealer()?p?.result?.parts:null;
const confirmedDraft=()=>opening?.id===view&&opening.round===room.roundNo?opening.draft:null;
function sideWagers(p,b){
 const h=p?.hand;
 if(!h||room.phase==='betting')return '';
 const locked=confirmedDraft(),parts=visibleParts(p);
 // Display stakes and gross returns separately; a returned insurance stake
 // is not profit. A reconnect may supply only the server's paid amounts.
 return Object.entries({...sideName,insurance:'Insurance'}).map(([key,label])=>{
  const stake=key==='insurance'?h.insurance:locked?.[key];
  const paid=parts?.[key],won=b?.key===key?b.paid:null;
  if(!(stake>0)&&!(paid>0))return '';
  const amount=stake>0?' <b>'+fmt(stake)+'</b>':'';
  const outcome=Number.isFinite(paid)?' · Paid <b>'+fmt(paid)+'</b>':
    won>0&&stake>0?(b.odds?' · '+fmt(b.odds)+':1':'')+' · Returns <b>'+fmt(won)+'</b>':'';
  return '<span>'+label+amount+outcome+'</span>';
 }).join('');
}
function awardFor(p){
 const h=p?.hand;
 if(!h||revealed<h.player.length||h.player.length===0||room.phase==='betting')return null;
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
function ribbon(b,p){
 const h=p?.hand;
 if(b){
  const id=dealKey+':'+b.key;
  const first=celebrated!==id;celebrated=id;
  const gain=b.profit>0?'+'+fmt(b.profit):fmt(b.paid)+' paid';
  if(first&&room.phase!=='settled')playSound('win');
  return '<div role="status" class="bonus-ribbon '+(first?'burst':'')+'"><i>✦</i><span>'+(b.name?esc(b.name)+' · ':'')+esc(b.label)+'</span><strong>'+gain+'</strong><i>✦</i></div>'
 }
 if(!h||revealed<h.player.length||game==='blackjack'&&h.hands?.length>1)return '';
 const title=game==='blackjack'?'Your hand · '+bjScore(h.player):handLabel(game,h.player,room.board);
 return title&&!room.visibleBoard?'<div class="rank-line">'+esc(title)+'</div>':''
}
function mark(c,i,b,h){
 const hit=b&&!h.modified&&b.indices?.includes(i)&&i<revealed;
 return card(c,i>=revealed).replace('class="card ','class="card '+(hit?'bonus-hit ':''))
}
function myCards(p,b){
 if(!p?.hand)return '';
 const h=p.hand,swap=['novo','russian'].includes(game)&&room.turn===p.id&&room.phase==='decision'&&!h.modified&&!h.instant;
 if(game==='blackjack'&&h.hands?.length>1)return '<div class="shared-split">'+h.hands.map((a,i)=>'<div class="shared-split-hand '+(h.handIndex===i?'active':'')+'"><small>Hand '+(i+1)+' · '+bjScore(a.cards)+'</small><div class="shared-cards" style="--count:'+Math.max(2,a.cards.length)+'">'+a.cards.map(c=>card(c)).join('')+'</div></div>').join('')+'</div>';
 return '<div class="shared-cards '+(h.folded?'shared-folded':'')+'" style="--count:'+Math.max(1,h.player.length)+'">'+h.player.map((c,i)=>swap?'<button class="shared-select-card '+(selected.includes(i)?'selected':'')+'" data-select="'+i+'" aria-pressed="'+selected.includes(i)+'" aria-label="Select '+esc(cName(c))+'">'+mark(c,i,b,h)+'</button>':mark(c,i,b,h)).join('')+'</div>';
}
function occupiedSeat(i){
 const p=room.players.find(p=>p.seat===i),active=p&&room.turn===p.id,own=p&&p.id===view;
 const free=view?'<span class="seat-free" aria-label="Open seat '+i+'">'+i+'</span>':'<button type="button" data-join="'+i+'" class="empty-seat" aria-label="Join seat '+i+'"><b>+</b>Seat '+i+'</button>';
 const body=p?'<div class="seat-info"><span>'+esc(own?'YOU':displayName(p))+'</span><b>'+(p.hand&&concealedResult()?'…':fmt(p.stack))+'</b>'+
   (p.hand?.folded?'<small>Fold</small>':p.sitOut?'<small>Out</small>':p.ready?'<small>Ready</small>':'')+'</div>':free;
 return '<div class="shared-seat ss'+i+(active?' active':'')+(own?' you':'')+'">'+body+'</div>';
}
function clockMarkup(){
 if(!room.turn||room.deadline==null)return '';
 const p=room.players.find(p=>p.id===room.turn);
 return '<div id="turn-clock" class="turn-clock" role="timer" aria-label="Turn time remaining"><span class="hourglass" aria-hidden="true"><i></i><b></b><em></em></span><div><strong id="clock-name">'+esc(p?.id===view?'Your turn':displayName(p))+'</strong><span id="clock-value">30s</span></div></div>'
}
function draftOf(p){return editing&&editing.id===p.id&&editing.round===room.roundNo&&!p.ready?editing.preview:p.draft}
const chipIcon='<i class="gold-chip" aria-hidden="true"></i>';
const logo='<div class="shared-felt-logo">POKER<span>TEN</span> <b>CASINO</b></div>';
function wagerSpots(p){
 const d=draftOf(p),locked=p.ready||editing?.locked||p.sitOut;
 const spots=wagerKeys(game);
 if(game==='ultimate')spots.splice(1,0,'blind');
 return '<div class="shared-wagers">'+spots.map(k=>{
  const value=d[k==='blind'?'ante':k]||0;
  return '<button class="shared-wager '+(value?'placed':'')+'" data-wager="'+(k==='blind'?'ante':k)+'" '+(locked?'disabled':'')+' aria-label="'+(k==='blind'?'Blind matches Ante':labels[k])+' '+fmt(value)+'">'+
   '<span class="ring">'+(value?chip(value):'<span>+</span>')+'</span><b>'+(k==='blind'?'BLIND':labels[k])+'</b></button>'
 }).join('')+'</div>';
}
function drawWagers(p){
 const d=draftOf(p),locked=p.ready||editing?.locked;
 const incomplete=game!=='baccarat'&&game!=='blackjack'&&!d.ante;
 return '<div class="shared-total"><span>Opening wager · Base limit 1–25</span><strong>'+fmt(openingTotal(game,d))+'</strong></div><div class="shared-denoms">'+[1,5,10,25].map(n=>'<button class="'+(denom===n?'selected':'')+'" data-denom="'+n+'" aria-pressed="'+(denom===n)+'" aria-label="'+n+' chips">'+chip(n)+'</button>').join('')+'</div><div class="shared-actions deal-actions"><button data-event="clear" '+(locked?'disabled':'')+'>Clear</button><button data-event="sit-out" '+(editing?'disabled':'')+'>'+(p.sitOut?'Sit in':'Sit out')+'</button><button class="primary" data-event="ready" '+(locked||p.sitOut||incomplete||openingTotal(game,d)===0?'disabled':'')+'>'+(p.ready?'Ready':editing?.locked?'Confirming…':'Ready to deal')+'</button></div>'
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
function controls(p){
 if(!p)return '<div class="shared-prompt">'+(room.players.length<6?'Buy-in · 2,000 chips':'All seats are taken')+'</div><button data-refresh="1" class="quiet refresh">Refresh seats</button>';
 if(room.phase==='betting')return drawWagers(p);
 if(['settled','dealer-choice'].includes(room.phase)&&pendingDealer())return '<div class="shared-prompt">Dealer is revealing the hand…</div>';
 if(room.phase==='settled'&&!p.hand)return actBtn('Next hand','new-hand','primary wide');
 if(!p.hand)return '<div class="shared-prompt">You joined during a hand. Your seat starts on the next hand.</div>';
 const h=p.hand;
 if(room.phase==='settled'){
  const x=p.result;
  return '<div class="shared-result"><div><strong>'+esc(x.outcome|| (x.net>0?'Win':x.net<0?'Loss':'Push'))+'</strong><small>Wagered '+fmt(x.stake)+' · Paid '+fmt(x.payout)+'</small></div><b class="'+(x.net>=0?'win':'loss-text')+'">'+(x.net>0?'+':'')+fmt(x.net)+'</b></div>'+actBtn('Next hand','new-hand','primary wide')
 }
 if(room.turn!==p.id||room.readyAt)return '<div class="shared-prompt">'+(room.readyAt?'Dealer is '+(room.phase==='dealing'?'dealing':room.phase==='draw'?(game==='blackjack'?'dealing':'exchanging cards'):'revealing the hand')+'…':esc(displayName(room.players.find(q=>q.id===room.turn),'Dealer'))+' is deciding…')+'</div>';
 if(room.phase==='dealer-choice')return '<div class="shared-prompt">Dealer does not qualify.</div><div class="shared-actions">'+actBtn('Accept payout','accept','primary')+actBtn('Buy dealer card '+price(h.ante),'buy-dealer','',''+(p.stack<h.ante?'disabled':''))+'</div>';
 if(game==='ultimate'){
  const ms=room.phase==='pre'?[3,4]:room.phase==='flop'?[2]:[1];
  return '<div class="shared-actions">'+(room.phase==='river'?actBtn('Fold','fold','loss'):actBtn('Check','check'))+ms.map(m=>actBtn('Play '+m+'× '+price(m*h.ante),'play','primary','data-mult="'+m+'" '+(p.stack<m*h.ante?'disabled':''))).join('')+'</div>';
 }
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
function publicCards(){
 const others=room.players.filter(p=>p.id!==view&&p.shown&&p.shown.round===room.roundNo);
 return others.length?'<div class="shared-public">'+others.map(x=>'<div><span>'+esc(displayName(x))+'</span><div class="shared-cards" style="--count:'+x.shown.cards.length+'">'+x.shown.cards.map(c=>card(c)).join('')+'</div></div>').join('')+'</div>':'';
}
function tableTools(p){
 if(drawer!=='menu')return '';
 const between=betweenHands(),btn=(label,type,disabled)=>actBtn(label,type,'quiet',disabled?'disabled':'');
 return '<div class="scrim" data-dismiss="1"></div><section class="table-menu" aria-label="Table options"><div><strong>Table options</strong><button id="close-menu" aria-label="Close">×</button></div>'+
  (p?btn('+ 500 table chips','topup',!between||wallet<500)+btn('Leave seat','leave',!!p.hand&&!between)+(!between?'<small>Available between hands</small>':''):'')+
  '<button id="menu-back">Back to Casino</button></section>';
}
function balanceLine(p,b){
 const h=p?.hand,w=h?.ante||h?.wager;
 const extra=h?.drawCost||0;
 const item=(label,n)=>'<div><span>'+label+'</span><strong>'+(n===null?'…':fmt(n))+'</strong></div>';
 return '<div class="cash-line">'+(p?item('Table chips',h&&concealedResult()?null:p.stack):'')+(w?item(h.ante?'Ante':'Wager',w):'')+(extra?item('Draw',extra):'')+
  item('Casino balance',wallet)+(p&&betweenHands()&&!concealedResult()&&wallet>=500?'<button data-event="topup" aria-label="Add 500 table chips">+500</button>':'')+'</div>'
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
  // Two alternating pairs fit inside the original opening cadence.
  const i=Math.min(revealed,1);
  if(shoeView.opening<=i){
   slide(hero[0]?.children[i],0,201);slide(bank[i],190,187);
   shoeView.opening=i+1;
  }
  if(!i){for(const n of [hero[0]?.children[1],bank[1]])if(n)n.style.visibility='hidden'}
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

function render(){
 syncReveal();
 const p=me(),h=p?.hand,bet=room.phase==='betting'&&p,hasBoard=room.visibleBoard>0;
 const canShow=!!h&&room.players.length>1&&!['dealing','draw'].includes(room.phase)&&game!=='baccarat';
 const canExchange=!!h&&['novo','russian'].includes(game)&&room.phase==='decision'&&room.turn===p.id&&!h.modified&&!h.instant;
 const b=awardFor(p);
 const dealer=room.dealer.length?room.dealer.map((c,i)=>card(c,!dealerVisible(i))).join(''):'';
 const board=room.board.length?room.board.slice(0,room.visibleBoard).map(c=>card(c)).join(''):'';
 if(!studioAt||room.phase==='betting'){studioAt=Math.floor(serverTime()/1200000);dealerIndex=studioAt%2}
 const soundLabel=sound?'Sound on':'Sound off';
 const own=h?'<div class="shared-own">'+myCards(p,b)+'</div>':'';
 const swapHint=canExchange?(h.insuranceDraft?'A new draw resets insurance':selected.length?selected.length+' selected':'Tap '+(game==='novo'?'2':'1')+'–5 cards to exchange'):'';
 const studioTools=clockMarkup()+(canShow?'<button class="show-cards" data-event="show">'+(p.shown?'Show again':'Show cards')+'</button>':'');
 const boardRun=board?'<div class="shared-board">'+board+'</div>':'';
 const inPlay=!!h||room.dealer.length>0;
 const face=dealer?'<div class="shared-dealer-cards '+(room.dealer.length>2?'extended':'')+'" style="--count:'+room.dealer.length+'">'+dealer+'</div>':'';
 const center=bet?wagerSpots(p):own;
 const title=!inPlay?'<div class="felt-heading">'+logo+'<b>'+esc(names[game])+'</b><span>'+(bet?(game==='ultimate'?'Blind matches Ante':'Select a chip, then tap a wager'):'Choose an open seat')+'</span></div>':'';
 const label=inPlay?(ribbon(b,p)||(!hasBoard&&!(game==='blackjack'&&h?.hands?.length>1)?logo:'')):'';
 const wagerList=sideWagers(p,b);
 const caption=swapHint?'<div class="card-hint">'+swapHint+'</div>':'';
 const stats='<div class="shared-panel-head">'+logo+'</div>';
 const shoe=game==='blackjack'?'<img class="dealing-shoe" src="shoe.webp" alt="Blackjack dealing shoe" width="490" height="327">':'';
 const drawMode=['novo','russian'].includes(game)&&p&&!h?.modified&&['dealing','betting','decision'].includes(room.phase);
 $('#shared-app').innerHTML='<header class="shared-top"><button id="shared-back" aria-label="Back to Casino"><i aria-hidden="true"></i> Casino</button><div><h1>'+esc(names[game])+'</h1><span>Hand #'+(room.roundNo||'—')+' <em>·</em> '+room.players.length+'/6 seats</span></div><div class="tool-group"><button id="shared-sound" aria-label="'+soundLabel+'" title="'+soundLabel+'" aria-pressed="'+sound+'"><span class="speaker"></span><span class="sr-only">'+soundLabel+'</span></button><button id="table-more" aria-expanded="'+(drawer==='menu')+'" aria-label="Table options">•••</button></div></header>'+
  '<div class="shared-layout"><section class="shared-scene"><div class="shared-stage game-'+game+' studio-'+dealerIndex+'">'+
   '<div class="shared-dealer">'+studioTools+'</div><div class="shared-felt '+(hasBoard?'with-board ':'')+(view?'seated ':'')+(!inPlay?'open-felt ':'')+(b?'award ':'')+'">'+
   '<span class="baize" aria-hidden="true"></span>'+shoe+title+face+boardRun+label+center+Array.from({length:6},(_,i)=>occupiedSeat(i+1)).join('')+'</div></div></section>'+
   '<aside class="shared-panel '+(drawMode?'draw-mode':'')+'">'+stats+balanceLine(p,b)+(wagerList?'<div class="stake-line">'+wagerList+'</div>':'')+publicCards()+caption+controls(p)+'</aside></div>'+tableTools(p);
 updateClock();
 dealFromShoe(h)
}

function updateClock(){const timer=$('#turn-clock'),n=$('#clock-value');if(!timer||!n)return;const sec=Math.max(0,Math.ceil((room.deadline-serverTime())/1000));n.textContent=sec+'s';timer.style.setProperty('--sand',Math.max(0,Math.min(1,(room.deadline-serverTime())/30000)));timer.classList.toggle('urgent',sec<=5);timer.setAttribute('aria-label',sec+' seconds remaining')}

document.addEventListener('keydown',e=>{if(e.key==='Escape'&&drawer){drawer='';render()}});
document.addEventListener('click',e=>{
 if(e.target.closest('[data-dismiss]')){drawer='';render();return}
 const b=e.target.closest('button');if(!b)return;
 if(b.id==='table-more'||b.id==='close-menu'){drawer=drawer?'':'menu';render();return}
 if(b.id==='menu-back'){drawer='';render();returnToLobby();return}
 if(drawer){drawer='';render()}
 lastInput=Date.now();enableCues();
 if(b.id==='shared-back'){returnToLobby();return}
 if(b.dataset.refresh){transact({type:'tick'},true);return}
 if(b.id==='shared-sound'){sound=!sound;if(!sound)stopCues();localStorage.setItem('pt-casino-sound',sound?'on':'off');render();if(sound)playSound('chip');return}
 if(b.dataset.join){if(!view)transact({type:'join',seat:Number(b.dataset.join)});return}
 if(b.dataset.denom){denom=Number(b.dataset.denom);render();return}
 if(b.dataset.select!==undefined){const i=Number(b.dataset.select);selected=selected.includes(i)?selected.filter(j=>j!==i):[...selected,i];render();return}
 const p=me();if(!p)return;
 if(b.dataset.wager){editWager({type:'chip',key:b.dataset.wager,value:denom});return}
 if(b.dataset.event==='ready'||b.dataset.event==='clear'){editWager({type:b.dataset.event});return}
 if(editing){notify('Wait for your wager to be confirmed.');return}
 if(b.dataset.event){const ev={type:b.dataset.event};if(b.dataset.mult)ev.mult=Number(b.dataset.mult);if(b.dataset.amount!==undefined)ev.amount=Number(b.dataset.amount);if(ev.type==='exchange')ev.indices=selected.slice().sort((a,b)=>a-b);if(ev.type==='topup')ev.amount=500;transact(ev)}
});
async function init(){
 $('#shared-app').innerHTML='<div class="shared-prompt">Connecting to POKERTEN…</div>';
 try{
  if(!await currentUser()||!clubId){location.replace('index.html');return}
  enabled=true;await transact({type:'tick'},true);setInterval(updateClock,150);
 }catch(e){$('#shared-app').innerHTML='<div class="shared-prompt">Casino access is not available. <a href="../">Return to POKERTEN</a></div>'}
}
let started=false;
function resume(){
 clearTimeout(pollTimer);clearTimeout(revealTimer);
 if(document.hidden){stopCues();return}
 lastInput=Date.now();
 if(!started){started=true;init()}else{lastRenderKey='';schedule(0)}
}
document.addEventListener('visibilitychange',resume);
window.addEventListener('online',resume);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
resume();
