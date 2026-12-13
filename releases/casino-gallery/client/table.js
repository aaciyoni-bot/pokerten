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
  const start=Date.now();
  const response=await call('pkCasinoBetaGame',data);
  // serverNow is sampled at transaction start. Do not add a full return trip
  // to each automatic phase, or move a live player's deadline.
  tripAllowance=Math.min(390,Math.max(0,Math.round((Date.now()-start)*.5)));
  room=response.room;view=response.ownId||'';wallet=response.wallet;clockOffset=room.serverNow-Date.now()+(room.readyAt?tripAllowance:0);
  pendingMove=response.pendingMove===true;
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
 if(key!==dealKey){dealKey=key;shownDealer=[];revealed=0;dealerStepAt=0}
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
function myCards(p){
 if(!p?.hand)return '<div class="empty-cards">Your cards will appear here</div>';
 const h=p.hand,swap=['novo','russian'].includes(game)&&room.turn===p.id&&room.phase==='decision'&&!h.modified&&!h.instant;
 if(game==='blackjack'&&h.hands?.length>1)return '<div class="shared-split">'+h.hands.map((a,i)=>'<div class="shared-split-hand '+(h.handIndex===i?'active':'')+'"><small>Hand '+(i+1)+' · '+bjScore(a.cards)+'</small><div class="shared-cards">'+a.cards.map(c=>card(c)).join('')+'</div></div>').join('')+'</div>';
 return '<div class="shared-cards '+(h.folded?'shared-folded':'')+'">'+h.player.map((c,i)=>swap?'<button class="shared-select-card '+(selected.includes(i)?'selected':'')+'" data-select="'+i+'" aria-pressed="'+selected.includes(i)+'" aria-label="Select '+esc(cName(c))+'">'+card(c)+'</button>':card(c,i>=revealed)).join('')+'</div>'
}
function occupiedSeat(i){
 const p=room.players.find(p=>p.seat===i),active=p&&room.turn===p.id;
 return '<div class="shared-seat ss'+i+(active?' active':'')+(p&&p.id===view?' you':'')+'">'+(p?'<div class="seat-info"><span>'+esc(p.id===view?'YOU':displayName(p))+'</span><b>'+fmt(p.stack)+'</b><small>'+(p.hand?(p.hand.folded?'FOLD':p.shown?'SHOWN':p.hand.locked?'Ready':p.virtual?'Virtual player':'In hand'):p.sitOut?'Sitting out':p.ready?'Ready':'Waiting')+'</small></div>':'<button data-join="'+i+'" class="empty-seat">Seat '+i+'</button>')+'</div>'
}
function clockMarkup(){
 if(!room.turn||room.deadline===null)return '';
 const p=room.players.find(p=>p.id===room.turn);
 return '<div id="turn-clock" class="turn-clock" role="timer" aria-label="Turn time remaining"><span class="hourglass" aria-hidden="true"><i></i><b></b><em></em></span><div><strong id="clock-name">'+esc(p?.id===view?'Your turn':displayName(p)+'’s turn')+'</strong><span id="clock-value">30s</span></div></div>'
}
function drawWagers(p){
 if(editing&&editing.id===p.id&&editing.round===room.roundNo&&!p.ready){
  p={...p,draft:editing.preview};
 }
 const locked=p.ready||editing?.locked;
 const incomplete=game!=='baccarat'&&game!=='blackjack'&&!p.draft.ante;
 return '<div class="shared-wagers">'+wagerKeys(game).map(k=>'<button class="shared-wager" data-wager="'+k+'" '+(locked||p.sitOut?'disabled':'')+'><span>'+labels[k]+'</span>'+chip(p.draft[k]||0)+'</button>').join('')+'</div>'+(game==='ultimate'?'<div class="shared-wager-note">Blind matches Ante</div>':'')+'<div class="shared-total"><span>Opening wager · Base limit 1–25</span><strong>'+fmt(openingTotal(game,p.draft))+'</strong></div><div class="shared-denoms">'+[1,5,10,25].map(n=>'<button class="'+(denom===n?'selected':'')+'" data-denom="'+n+'" aria-label="'+n+' chips">'+chip(n)+'</button>').join('')+'</div><div class="shared-actions"><button data-event="clear" '+(locked?'disabled':'')+'>Clear</button><button data-event="sit-out" '+(editing?'disabled':'')+'>'+(p.sitOut?'Play next hand':'Sit out')+'</button><button class="primary" data-event="ready" '+(locked||p.sitOut||incomplete||openingTotal(game,p.draft)===0?'disabled':'')+'>'+(p.ready?'Ready':editing?.locked?'Confirming…':'Ready to deal')+'</button></div>'
}
function actBtn(text,type,cls='',attr=''){return '<button class="'+cls+'" data-event="'+type+'" '+attr+'>'+text+'</button>'}
function controls(p){
 if(!p)return '<div class="shared-prompt">Choose an empty seat to join this test table.</div><button data-refresh="1" class="quiet">Refresh seats</button>';
 if(room.phase==='betting')return drawWagers(p);
 if(['settled','dealer-choice'].includes(room.phase)&&room.dealer.some((c,i)=>c&&!dealerVisible(i)))return '<div class="shared-prompt">Dealer is revealing the hand…</div>';
 if(room.phase==='settled'&&!p.hand)return actBtn('Next hand','new-hand','primary wide');
 if(!p.hand)return '<div class="shared-prompt">You joined during a hand. Your seat starts on the next hand.</div>';
 const h=p.hand;
 if(room.phase==='settled'){const x=p.result;return '<div class="shared-result"><strong>'+esc(x.outcome|| (x.net>0?'Win':x.net<0?'Loss':'Push'))+'</strong><span>Wagered '+fmt(x.stake)+' · Paid '+fmt(x.payout)+'</span><b class="'+(x.net>=0?'win':'loss-text')+'">'+(x.net>0?'+':'')+fmt(x.net)+'</b></div>'+actBtn('Next hand','new-hand','primary wide')}
 if(room.turn!==p.id||room.readyAt)return '<div class="shared-prompt">'+(room.readyAt?'Dealer is '+(room.phase==='dealing'?'dealing':room.phase==='draw'?'exchanging cards':'revealing the hand')+'…':esc(displayName(room.players.find(q=>q.id===room.turn),'Dealer'))+' is deciding…')+'</div>';
 if(room.phase==='dealer-choice')return '<div class="shared-prompt">Dealer does not qualify.</div><div class="shared-actions">'+actBtn('Accept payout','accept','primary')+actBtn('Buy dealer card · '+fmt(h.ante),'buy-dealer','',''+(p.stack<h.ante?'disabled':''))+'</div>';
 if(game==='ultimate'){
  const ms=room.phase==='pre'?[3,4]:room.phase==='flop'?[2]:[1];
  return '<div class="shared-actions">'+(room.phase==='river'?actBtn('Fold','fold','loss'):actBtn('Check','check'))+ms.map(m=>actBtn('Play '+m+'× · '+fmt(m*h.ante),'play','primary','data-mult="'+m+'" '+(p.stack<m*h.ante?'disabled':''))).join('')+'</div>'
 }
 if(['novo','russian'].includes(game)){
  const lim=insuranceLimits(h),ins=h.insuranceDraft||0,min=game==='russian'?1:2;
  const insHtml=lim.eligible?'<div class="shared-ins"><strong>Insurance · '+fmt(ins)+'</strong><div class="shared-actions">'+actBtn('−','insurance','','data-amount="'+Math.max(0,ins-h.ante)+'"')+actBtn('+ '+fmt(h.ante),'insurance','','data-amount="'+Math.min(lim.max,ins+h.ante)+'"')+actBtn('Max','insurance','','data-amount="'+lim.max+'"')+'</div></div>':'';
  return insHtml+'<div class="shared-actions">'+actBtn('Fold','fold','loss')+actBtn('Play · '+fmt(2*h.ante+ins),'play','primary',p.stack<2*h.ante+ins?'disabled':'')+'</div>'+(!h.modified&&!h.instant?'<div class="shared-actions">'+actBtn('Buy 6th · '+fmt(h.ante),'buy-sixth','',p.stack<h.ante?'disabled':'')+actBtn('Exchange '+selected.length+' · '+fmt(h.ante),'exchange','',selected.length<min||p.stack<h.ante?'disabled':'')+'</div><small class="shared-tip">Tap '+min+'–5 cards to exchange.</small>':'')
 }
 if(game==='blackjack'){
  const hand=h.hands[h.handIndex],canSplit=h.hands.length===1&&hand.cards.length===2&&Math.min(10,hand.cards[0].r===14?1:hand.cards[0].r)===Math.min(10,hand.cards[1].r===14?1:hand.cards[1].r)&&p.stack>=h.wager;
  return '<div class="shared-prompt">Hand '+(h.handIndex+1)+' · Total '+bjScore(hand.cards)+'</div><div class="shared-actions">'+actBtn('Hit','hit','primary')+actBtn('Stand','stand')+actBtn('Double','double','',hand.cards.length!==2||p.stack<h.wager?'disabled':'')+actBtn('Split','split','',canSplit?'':'disabled')+'</div>'
 }
 const n=EXTRA_GAMES[game].mult*h.ante;
 return '<div class="shared-actions">'+actBtn('Fold','fold','loss')+actBtn((game==='holdem'?'Call':'Play')+' · '+fmt(n),'play','primary',p.stack<n?'disabled':'')+'</div>'
}
function publicCards(){
 const p=room.players.filter(p=>p.shown&&p.shown.round===room.roundNo);
 return p.length?'<div class="shared-public">'+p.map(x=>'<div><span>'+esc(x.id===view?'You showed':displayName(x)+' showed')+'</span><div class="shared-cards">'+x.shown.cards.map(c=>card(c)).join('')+'</div></div>').join('')+'</div>':'';
}
function render(){
 syncReveal();
 const p=me();
 const canShow=!!p?.hand&&room.players.length>1&&!['dealing','draw'].includes(room.phase)&&game!=='baccarat';
 const dealer=room.dealer.length?room.dealer.map((c,i)=>card(c,!dealerVisible(i))).join(''):'';
 const board=room.board.length?room.board.slice(0,room.visibleBoard).map(c=>card(c)).join(''):'';
 $('#shared-app').innerHTML='<header class="shared-top"><button type="button" id="shared-back" class="quiet shared-back">‹ Casino</button><div><h1>'+esc(names[game])+'</h1><span>'+room.players.length+'/6 seats</span></div><span class="shared-spacer"></span><button id="shared-sound" class="quiet">'+(sound?'Sound on':'Sound off')+'</button></header><div class="shared-layout"><section class="shared-scene"><div class="shared-scene-head"><span>Hand #'+(room.roundNo||'—')+'</span>'+clockMarkup()+'</div><div class="shared-stage"><div class="shared-dealer"></div><div class="shared-felt"><div class="shared-dealer-cards">'+dealer+'</div>'+(board?'<div class="shared-board">'+board+'</div>':'')+'<div class="shared-felt-logo">POKERTEN <b>CASINO</b></div>'+Array.from({length:6},(_,i)=>occupiedSeat(i+1)).join('')+'</div></div>'+publicCards()+'<div class="shared-own"><div class="shared-own-meta"><span>'+esc(displayName(p,'Your seat'))+'</span><strong>'+fmt(p?.stack||0)+'</strong></div>'+myCards(p)+(canShow?'<button class="show-cards" data-event="show">'+(p.shown?'SHOW AGAIN':'SHOW')+'</button>':'')+'</div></section><aside class="shared-panel"><div class="shared-panel-head"><h2>'+esc(displayName(p,'Your seat'))+'</h2></div>'+controls(p)+'<div class="shared-test-tools">'+(p?'<button data-event="topup" '+(!['betting','settled'].includes(room.phase)||wallet<500?'disabled':'')+'>+ 500 chips</button><button data-event="leave" '+(p.hand&&!['settled','betting'].includes(room.phase)?'disabled':'')+'>Leave seat</button>':'')+'</div><div class="shared-total"><span>Casino balance</span><strong>'+fmt(wallet)+'</strong></div></aside></div>';
 updateClock()
}
function updateClock(){const timer=$('#turn-clock'),n=$('#clock-value');if(!timer||!n)return;const sec=Math.max(0,Math.ceil((room.deadline-serverTime())/1000));n.textContent=sec+'s';timer.style.setProperty('--sand',Math.max(0,Math.min(1,(room.deadline-serverTime())/30000)));timer.classList.toggle('urgent',sec<=5);timer.setAttribute('aria-label',sec+' seconds remaining')}

document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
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
