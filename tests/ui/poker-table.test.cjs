'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const w=new JSDOM('<div id="root"></div>',{url:'http://localhost/',runScripts:'outside-only',pretendToBeVisual:true}).window;
global.window=w;global.document=w.document;Object.defineProperty(global,'navigator',{value:w.navigator,configurable:true});global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'),ReactDOM={...require('react-dom'),...require('react-dom/client')};w.React=React;w.ReactDOM=ReactDOM;
w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});w.PokerRuntime=require('../../assets/js/poker-runtime');w.PokerTournament=require('../../assets/js/poker-tournament');
const cards=['A','K','Q','J','10','9'].map((val,i)=>({id:'c'+i,val,suit:['♠','♥','♦','♣'][i%4]}));
let current={settings:{serverEngine:false,maxPlayers:6,baseGameType:'Omaha6',actionTime:30,blinds:5},gameState:{__seq:1,phase:'preflop',activeTurnUid:'me',turnStartedAt:Date.now(),highestBet:10,minRaise:10,board:[],pots:[],currentGameType:'Omaha6',handN:1},players:{me:{uid:'me',name:'Me',stack:100,bet:0,cards,status:'active',seatIndex:0,lastSeen:Date.now()},other:{uid:'other',name:'Other',stack:200,bet:10,cards:[],status:'active',seatIndex:1,lastSeen:Date.now(),actionText:'Check'}}};
let privateHand=[],fxCalls=[];
const intervals=new Map(),nativeInterval=w.setInterval.bind(w),nativeClearInterval=w.clearInterval.bind(w);
w.setInterval=(fn,delay)=>{const id=nativeInterval(fn,delay);intervals.set(id,{fn,delay});return id;};
w.clearInterval=id=>{intervals.delete(id);nativeClearInterval(id);};
const ref=(...args)=>({id:args.at(-1),path:args.slice(1).join('/')});let tableNext,tableFail,writes=[],messages=[];
const snapshot=()=>({id:'test-table',exists:()=>true,data:()=>structuredClone(current),metadata:{fromCache:false}});
w.fb={db:{},doc:ref,collection:ref,query:r=>r,where:()=>({}),fx:async(name,args)=>{fxCalls.push({name,args});return{};},getDoc:async()=>({exists:()=>false}),getDocs:async()=>({docs:[]}),updateDoc:async()=>{},setDoc:async()=>{},addDoc:async()=>({id:'x'}),deleteDoc:async()=>{},onSnapshot:(r,opts,next,error)=>{const cb=typeof opts==='function'?opts:next;if(r.path==='tables/test-table'){tableNext=cb;tableFail=error;queueMicrotask(()=>cb(snapshot()));}else if(r.path==='tables/test-table/priv/me') queueMicrotask(()=>cb({exists:()=>true,data:()=>({cards:privateHand})}));else queueMicrotask(()=>cb({exists:()=>false,docs:[]}));return()=>{};},runTransaction:async(_,fn)=>fn({get:async()=>snapshot(),update:(r,data)=>{writes.push(data);current={...current,...data};}})};
const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8');const source=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes('function PokerTable('))[1].replace(/const root = ReactDOM.createRoot[\s\S]*$/,'window.TableTest=PokerTable;');w.eval(source);w.__pkMuted=true;
const root=ReactDOM.createRoot(w.document.getElementById('root'));
let left=0,fullscreenRequests=0;
w.document.documentElement.requestFullscreen=async options=>{assert.equal(options.navigationUI,'hide');fullscreenRequests++;w.document.fullscreenElement=w.document.documentElement;w.document.dispatchEvent(new w.Event('fullscreenchange'));};
w.document.exitFullscreen=async()=>{w.document.fullscreenElement=null;w.document.dispatchEvent(new w.Event('fullscreenchange'));};
(async()=>{await React.act(async()=>root.render(React.createElement(w.TableTest,{tableDocId:'test-table',user:{uid:'me',role:'player',balance:500,playerId:'P123456789'},clubSettings:{name:'My Club',logo:'data:image/png;base64,test'},onLeave(){left++;},showToast:m=>messages.push(m)})));
 const doc=w.document;
 // The visible timer belongs to the authoritative active seat, survives large
 // card fans, resets on a new turn, and disappears at showdown.
 const initialTurn=structuredClone(current),realNow=w.Date.now;
 let clock=1900000000000;w.Date.now=()=>clock;
 try{
  current.settings.actionTime=15;current.gameState.turnStartedAt=clock-3000;
  await React.act(async()=>tableNext(snapshot()));
  const active=()=>doc.querySelector('[data-active-turn="true"]');
  assert.equal(doc.querySelectorAll('[role="timer"]').length,1);
  assert.equal(active().dataset.playerUid,'me');
  assert.equal(active().querySelector('.poker-turn-label').textContent,'TURN');
  assert.equal(active().querySelector('.poker-turn-seconds').textContent,'12s','reconnect uses remaining time, not a fresh full clock');
  assert.equal(active().querySelector('.timer-ring'),null,'cards no longer obscure the primary clock');
  assert.ok(active().querySelector('.poker-player-info [role="timer"]'));
  assert.equal(active().querySelector('.poker-turn-track>span').style.transform,'scaleX(0.8)');
  clock+=7000;
  await React.act(async()=>{for(const timer of [...intervals.values()])if(timer.delay===1000)await timer.fn();});
  assert.equal(active().querySelector('.poker-turn-seconds').textContent,'5s');
  assert.equal(active().dataset.turnUrgent,'true');
  current.gameState.activeTurnUid='other';current.gameState.turnStartedAt=clock;
  await React.act(async()=>tableNext(snapshot()));
  assert.equal(doc.querySelectorAll('[data-active-turn="true"]').length,1);
  assert.equal(active().dataset.playerUid,'other');
  assert.equal(active().querySelector('.poker-turn-label').textContent,'TURN');
  assert.equal(active().querySelector('.poker-turn-seconds').textContent,'15s','new turn never inherits the previous countdown');
  assert.equal(active().dataset.turnUrgent,undefined);
  current.gameState.turnStartedAt=clock+2000;
  await React.act(async()=>tableNext(snapshot()));
  assert.equal(active().querySelector('.poker-turn-seconds').textContent,'15s','clock skew cannot overfill the bar');
  current.gameState.turnStartedAt=clock-16000;
  await React.act(async()=>tableNext(snapshot()));
  assert.equal(active().querySelector('.poker-turn-seconds').textContent,'0s','expired clock never becomes negative');
  current.gameState.phase='showdown';
  await React.act(async()=>tableNext(snapshot()));
  assert.equal(active(),null);assert.equal(doc.querySelector('[role="timer"]'),null);
  assert.equal(doc.querySelector('[data-player-uid="other"] .poker-seat-action').textContent,'Check','normal action badge returns after the turn');
 }finally{w.Date.now=realNow;current=initialTurn;await React.act(async()=>tableNext(snapshot()));}

 // A queued departure and an expired sit-out belong to server maintenance.
 // Ordinary players and spectators must not send manager-only kick requests.
 for(const spectator of [false,true]){
  const mine=current.players.me;if(spectator)delete current.players.me;
  for(const state of [{leaveReq:Date.now()},{sitOut:true,sitOutAt:Date.now()-601000}]){
   Object.assign(current.players.other,state);
   await React.act(async()=>tableNext(snapshot()));
   const before=fxCalls.filter(c=>c.name==='pkLeave').length;
   for(let tick=0;tick<3;tick++)await React.act(async()=>{for(const timer of [...intervals.values()])if(timer.delay===12000)await timer.fn();});
   assert.equal(fxCalls.filter(c=>c.name==='pkLeave').length,before,'background activity never kicks another player');
   assert.equal(messages.length,0,'no repeated manager-required toast');
   delete current.players.other.leaveReq;delete current.players.other.sitOut;delete current.players.other.sitOutAt;
  }
  if(spectator)current.players.me=mine;
 }
 await React.act(async()=>tableNext(snapshot()));

 await React.act(()=>doc.querySelector('[title="Table menu"]').click());
 await React.act(()=>doc.querySelector('[title="My table look — only you see it"]').click());
 for(const color of ['Green','Blue','Red','Purple','Gold','Slate']){
  await React.act(()=>doc.querySelector('[aria-label="Table color: '+color+'"]').click());
  assert.equal(JSON.parse(w.localStorage.getItem('pkSkin')).felt,color.toLowerCase());
  assert.equal(doc.querySelector('[aria-label="Table color: '+color+'"]').getAttribute('aria-pressed'),'true');
  assert.ok(doc.querySelector('.poker-table').style.getPropertyValue('--table-filter'));
  assert.equal(doc.querySelector('.approved-poker-material').getAttribute('src'),'assets/design/table-blue-v333.webp','felt and LED use a single recolored material');
 }
 await React.act(()=>doc.querySelector('[aria-label="Table color: Auto"]').click());
 await React.act(()=>[...doc.querySelectorAll('button')].find(b=>b.textContent==='Done').click());
 const dock=doc.querySelector('.poker-action-dock');assert.ok(dock);assert.equal(dock.parentElement.classList.contains('poker-room'),true);assert.equal(dock.closest('.pt-stage'),null);
 assert.equal(doc.querySelector('.poker-table-heading'),null,'the table has no upper banner');
 assert.equal(doc.querySelector('.poker-table-tools').querySelectorAll('button').length,1,'only the compact menu remains on the table');
 assert.equal(doc.querySelector('[title="Hand history"]'),null,'history is tucked inside the menu');
 const menuTrigger=doc.querySelector('[title="Table menu"]');await React.act(()=>menuTrigger.click());
 assert.match(doc.querySelector('.poker-menu-heading').textContent,/Blinds 5\/10/);assert.ok(doc.querySelector('[title="Hand history"]'));
 assert.equal(doc.activeElement,doc.querySelector('[aria-label="Close table menu"]'));
 assert.equal(doc.querySelector('.poker-felt-wordmark').textContent,'POKERTEN','club logos never replace the POKERTEN name');assert.equal(doc.querySelector('.poker-felt-logo'),null);assert.equal(doc.querySelector('.poker-felt-club-name').textContent,'My Club');
 await React.act(()=>doc.querySelector('[title="Hand history"]').click());let historyDialog=doc.querySelector('[role="dialog"][aria-label="Hand history"]');assert.ok(historyDialog);assert.match(historyDialog.textContent,/No hands have been played/);await React.act(()=>historyDialog.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));assert.equal(doc.activeElement,menuTrigger);await React.act(()=>menuTrigger.click());
 const details=doc.querySelector('[aria-label="Table details"]');await React.act(()=>details.click());let dialog=doc.querySelector('[role="dialog"]');assert.match(dialog.textContent,/My Club/);assert.match(dialog.textContent,/test-table/);assert.equal(doc.activeElement,dialog.querySelector('button'));
 await React.act(()=>dialog.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));assert.equal(doc.querySelector('.poker-info-dialog'),null);assert.equal(doc.activeElement,menuTrigger,'details returns focus to the persistent table menu');
 await React.act(async()=>root.render(React.createElement(w.TableTest,{tableDocId:'test-table',user:{uid:'me',role:'player',balance:500,playerId:'P123456789'},clubSettings:{name:'Renamed Club',logo:'data:image/png;base64,test'},onLeave(){left++;},showToast:m=>messages.push(m)})));
 assert.equal(doc.querySelector('.poker-felt-club-name').textContent,'Renamed Club','a live club-name update appears on the existing table');
 assert.equal(doc.querySelector('.poker-felt-wordmark').textContent,'POKERTEN');
 assert.equal(fullscreenRequests,0,'fullscreen is only requested from an explicit click');await React.act(()=>menuTrigger.click());await React.act(async()=>doc.querySelector('[aria-label="Enter fullscreen"]').click());assert.equal(fullscreenRequests,1);assert.equal(doc.querySelector('.poker-menu-panel'),null);await React.act(()=>menuTrigger.click());assert.ok(doc.querySelector('[aria-label="Exit fullscreen"]'));
 await React.act(async()=>doc.exitFullscreen());assert.ok(doc.querySelector('[aria-label="Enter fullscreen"]'),'system exit updates the control without re-entering fullscreen');await React.act(()=>doc.querySelector('.poker-menu-panel').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));assert.equal(doc.querySelector('.poker-menu-panel'),null);assert.equal(doc.activeElement,menuTrigger);
 assert.equal(doc.querySelector('.btn-call .poker-action-amount').textContent,'10');
 const hero=doc.querySelector('.poker-seat-hero');assert.equal(hero.querySelectorAll('.card-face').length,6);assert.equal(hero.querySelector('.poker-own-fan').children.length,6);assert.ok([...hero.querySelector('.poker-own-fan').children].every(c=>c.style.transform.includes('rotate(')));assert.ok(doc.querySelector('.poker-player-info .poker-seat-action'));
 if(process.env.CI||process.env.CHROME_BIN)require('./fan-browser-check.cjs')(html,hero.outerHTML);
 if(process.env.CI||process.env.CHROME_BIN)await require('./iphone-footer-browser-check.cjs')(html,hero.closest('.poker-room').outerHTML);
 for(const [ua,expected] of [['iPhone',true],['Android',false],['iPad',false]]){
   Object.defineProperty(w.navigator,'userAgent',{value:ua,configurable:true});
   await React.act(async()=>tableNext(snapshot()));
   assert.equal(doc.querySelector('.poker-room').hasAttribute('data-iphone'),expected,ua);
 }
 delete w.navigator.userAgent;
 current.players.other.cards=cards;
 await React.act(async()=>tableNext(snapshot()));
 let opponent=doc.querySelector('.poker-seat:not(.poker-seat-hero) .poker-opponent-fan');
 assert.equal(opponent.querySelectorAll('.card-back').length,6,'opponents have six distinct backs in a compact fan');
 assert.equal(opponent.classList.contains('poker-revealed-hand'),false,'hidden hands do not receive the enlarged public reveal style');
 assert.equal(opponent.children.length,6);
 assert.equal(doc.querySelector('.poker-seat-hero .poker-opponent-fan'),null,'own hand stays separate and fully readable');
 current.gameState.allInReveal=true;
 await React.act(async()=>tableNext(snapshot()));
 opponent=doc.querySelector('.poker-seat:not(.poker-seat-hero) .poker-opponent-fan');
 assert.equal(opponent.querySelectorAll('.card-face').length,6,'revealed opponent hands keep all six cards');
 assert.ok(opponent.classList.contains('poker-revealed-hand'),'ordinary all-in reveals receive the enlarged face style');
 assert.equal(doc.querySelector('.is-god-view'),null,'public reveal does not enable GOD');
 assert.equal(doc.querySelector('.poker-god-runout'),null,'public reveal never exposes future cards');
 assert.equal(opponent.children.length,6,'revealing cards keeps a single fan');
 assert.ok([...opponent.children].every(c=>c.style.transform.includes('rotate(')),'revealed cards retain their fan angles');
 current.gameState.allInReveal=false;
 await React.act(async()=>tableNext(snapshot()));
 const saved=structuredClone(current);
 const heart=val=>({val,suit:'♥'});
 current.players.me.cards=[heart('A'),heart('K'),{val:'Q',suit:'♣'},{val:'J',suit:'♦'},{val:'9',suit:'♣'},{val:'8',suit:'♦'}];
 current.players.other.cards=[{val:'A',suit:'♠'},{val:'A',suit:'♦'},{val:'K',suit:'♣'},{val:'K',suit:'♦'},{val:'7',suit:'♣'},{val:'6',suit:'♠'}];
 current.gameState={...current.gameState,phase:'showdown',activeTurnUid:null,lastWinners:'Me',board:[heart('Q'),heart('J'),heart('10'),{val:'2',suit:'♣'},{val:'3',suit:'♦'}]};
 const winningHand=current.players.me.cards;
 for(const variant of ['NLH','Omaha4','Omaha6']) {
   current.players.me.cards=winningHand.slice(0,variant==='NLH'?2:variant==='Omaha4'?4:6);
   current.gameState.currentGameType=variant;
   await React.act(async()=>tableNext(snapshot()));
   assert.equal(doc.querySelectorAll('.poker-board-primary [data-winning-card]').length,3,variant+' highlights the three winning board cards');
   assert.equal(doc.querySelectorAll('.poker-seat-hero [data-winning-card]').length,2,variant+' highlights the two winning hole cards');
   assert.equal(doc.querySelectorAll('.poker-seat:not(.poker-seat-hero) [data-winning-card]').length,0,'loser cards are not highlighted');
   assert.ok(doc.querySelector('.poker-seat-hero.poker-seat-winner .winner-glow'));
   assert.match(doc.querySelector('.poker-seat-hero .poker-hand-name').textContent,/Straight Flush/i);
   assert.equal(doc.querySelector('.poker-seat-winner .card-mucked'),null,'winning cards never fade into the muck');
   const loser=doc.querySelector('.poker-seat:not(.poker-seat-hero)');
   assert.equal(loser.querySelectorAll('.card-face').length,6,'every exposed losing card stays visible through the result');
   assert.ok(loser.querySelector('.poker-hand-name'),'the losing hand is labeled for comparison');
   assert.equal(loser.querySelector('.card-mucked'),null,'exposed losing cards never dim during the result pause');
 }
 // The footer survives the chip flight and uses exact server award identities.
 current.gameState.lastAwards=[{uid:'me',name:'Me',amount:30},{uid:'other',name:'Other',amount:20}];current.gameState.lastWinAmount=50;
 await React.act(async()=>tableNext(snapshot()));
 assert.match(doc.querySelector('.poker-showdown-summary').textContent,/Me \+30.*Other \+20/);
 assert.match(doc.querySelector('.poker-total-pot').textContent,/Pot awarded.*50/);
 current.gameState.lastAwards=[{uid:'me',name:'Me',amount:50}];current.players.other.name='Me';
 await React.act(async()=>tableNext(snapshot()));
 assert.equal(doc.querySelectorAll('.poker-seat-winner').length,1,'duplicate names never identify a second winner');
 delete current.gameState.lastAwards;current.players.other.name='Other';
 current.players.other.mucked=true;
 await React.act(async()=>tableNext(snapshot()));
 assert.equal(doc.querySelector('.poker-seat:not(.poker-seat-hero) .poker-opponent-fan').querySelectorAll('.card-face').length,0,'mucked loser cards stay hidden');
 assert.equal(doc.querySelector('.poker-seat:not(.poker-seat-hero) .poker-hand-name'),null,'mucked hand strength stays hidden too');
 current.players.other.mucked=false;
 privateHand=current.players.me.cards;
 current.players.me.cardCount=6;current.players.me.cards=[];current.settings.serverEngine=true;
 await React.act(async()=>tableNext(snapshot()));
 assert.equal(doc.querySelectorAll('.poker-seat-hero .card-face').length,6,'server private hand remains visible');
 assert.equal(doc.querySelectorAll('.poker-seat-hero [data-winning-card]').length,2,'server private winner hand stays highlighted');
 current.gameState.lastWinners='Other';
 current.players.me.mucked=true;
 await React.act(async()=>tableNext(snapshot()));
 assert.equal(doc.querySelectorAll('.poker-seat-hero .card-face').length,6,'a losing player still sees their own private cards');
 assert.ok(doc.querySelector('.poker-seat-hero .poker-hand-name'),'a losing player sees their own hand class');
 assert.equal(doc.querySelector('.poker-seat-hero .card-mucked'),null,'own losing cards are not faded');
 current=structuredClone(saved);
 await React.act(async()=>tableNext(snapshot()));
 privateHand=[{val:'2',suit:'♠'},{val:'A',suit:'♥'},{val:'K',suit:'♦'}];
 current.settings.serverEngine=true;current.players.me.cardCount=3;current.players.me.cards=[];current.gameState.phase='discard';
 await React.act(async()=>tableNext(snapshot()));
 const firstCard=doc.querySelector('.poker-own-fan').firstElementChild;
 assert.equal(firstCard.querySelector('.poker-card-index>span').textContent,'A');
 await React.act(async()=>firstCard.click());
 assert.deepEqual(fxCalls.find(c=>c.name==='pkDiscard').args.index,1,'sorted Pineapple discard uses the original deal index');
 // CALL was accepted, but the old number tween and chip travel finished after
 // the turn changed. Freeze animation frames: money and turn must still agree.
 const originalRaf=w.requestAnimationFrame;
 w.requestAnimationFrame=()=>0;
 for(const serverEngine of [false,true]) {
   current=structuredClone(saved);current.settings.serverEngine=serverEngine;
   if(serverEngine){privateHand=cards;current.players.me.cardCount=6;current.players.me.cards=[];}
   await React.act(async()=>tableNext(snapshot()));
   assert.equal(doc.querySelector('.poker-pot-amount').textContent,'10');
   assert.equal(doc.querySelector('.poker-seat-hero .poker-stack-amount').textContent,'100');
   current.players.me.stack=90;current.players.me.bet=10;current.players.me.actionText='Call';
   current.gameState.activeTurnUid='other';current.gameState.turnStartedAt++;
   await React.act(async()=>tableNext(snapshot()));
   assert.ok(doc.querySelector('.poker-seat:not(.poker-seat-hero) .active-glow'),'next turn already displayed');
   assert.equal(doc.querySelector('.poker-pot-amount').textContent,'20','CALL is already included in total pot');
   assert.equal(doc.querySelector('.poker-seat-hero .poker-stack-amount').textContent,'90','stack is final before any animation frame');
   const bet=doc.querySelector('.poker-bet[data-player-uid="me"]');
   assert.ok(bet.querySelector('.casino-chip'),'CALL chips are already placed');
   assert.equal(bet.classList.contains('bet-fly'),false,'CALL does not fly in after the next turn');
   assert.ok(bet.closest('.poker-seat-hero'),'accepted chips stay anchored beside their owner');
   // Moving street bets into the central pot is display bookkeeping, not a
   // second debit. There must be no delayed collection over the new turn.
   current.players.me.bet=0;current.players.other.bet=0;
   current.gameState.phase='flop';current.gameState.pots=[{amount:20}];current.gameState.highestBet=0;
   current.gameState.board=cards.slice(2,5);current.gameState.turnStartedAt++;
   await React.act(async()=>tableNext(snapshot()));
   assert.equal(doc.querySelector('.poker-pot-amount').textContent,'20');
   assert.equal(doc.querySelector('.poker-seat-hero .poker-stack-amount').textContent,'90');
   assert.equal(doc.querySelectorAll('.poker-bet').length,0);
   assert.equal(doc.querySelectorAll('.poker-bet-collection').length,0);
   assert.ok(doc.querySelector('.poker-collected-pot .casino-chip'),'central chips are present immediately');
   // An all-in zero is genuine and must not count down after the next turn.
   current.players.me.stack=0;current.players.me.bet=90;current.players.me.actionText='All-in';
   current.gameState.highestBet=90;current.gameState.turnStartedAt++;
   await React.act(async()=>tableNext(snapshot()));
   assert.equal(doc.querySelector('.poker-seat-hero .poker-stack-amount').textContent,'0');
   assert.equal(doc.querySelector('.poker-pot-amount').textContent,'110');
 }
 w.requestAnimationFrame=originalRaf;
 current=structuredClone(saved);current.settings.serverEngine=true;current.players.me={...current.players.me,stack:0,bet:0,status:'busted',cardCount:0,cards:[],bustedAt:Date.now()};privateHand=[];
 await React.act(async()=>tableNext(snapshot()));
 const rebuy=[...doc.querySelectorAll('button')].find(b=>b.textContent==='Rebuy 💪');assert.ok(rebuy);await React.act(async()=>rebuy.click());assert.ok(fxCalls.findLast(c=>c.name==='pkSeat'&&c.args.op==='rebuy'));
 current.players.me.pendingTopUp=100;await React.act(async()=>tableNext(snapshot()));assert.ok([...doc.querySelectorAll('button')].find(b=>b.textContent==='Next hand ✓').disabled);assert.equal(doc.querySelector('.poker-seat-hero .poker-stack-amount').textContent,'0','pending rebuy cannot appear in the live stack');
 const oldFx=w.fb.fx;w.fb.fx=async(name,args)=>{fxCalls.push({name,args});return {queued:false};};await React.act(async()=>doc.querySelector('button[title="Stand up"]').click());assert.equal(left,1,'a non-participating seat exits on the server result despite another live hand');w.fb.fx=oldFx;
 delete current.players.me;await React.act(async()=>tableNext(snapshot()));const beforeLeaveCalls=fxCalls.filter(c=>c.name!=="pkTick").length;await React.act(()=>menuTrigger.click());await React.act(()=>doc.querySelector('[aria-label="Leave table"]').click());assert.equal(left,2);assert.equal(fxCalls.filter(c=>c.name!=="pkTick").length,beforeLeaveCalls,'spectating exit is immediate and does not send a seat command');
 current=structuredClone(saved);await React.act(async()=>tableNext(snapshot()));
 const call=[...dock.querySelectorAll('button')].find(b=>b.textContent.includes('CALL'));assert.ok(call);current.players.me.stack=150;
 await React.act(async()=>call.click());assert.equal(writes.length,0);assert.equal(current.players.me.stack,150);const action=fxCalls.findLast(c=>c.name==='pkAct');assert.ok(action);assert.ok(action.args.requestId.length>=16);assert.equal(action.args.expectedTurn.turnStartedAt,saved.gameState.turnStartedAt);assert.equal(action.args.expectedTurn.highestBet,10);
 await React.act(async()=>tableFail({code:'permission-denied'}));assert.ok(doc.querySelector('.poker-connection-status'));assert.ok(doc.querySelector('.poker-seat-hero'));assert.equal(doc.querySelector('.poker-seat-hero .poker-player-info').textContent.includes('100'),true);
 await React.act(async()=>doc.querySelector('.poker-connection-status button').click());
 assert.equal(doc.querySelector('.poker-connection-status'),null);
 // Exact reported case: SB completes 0.50 to 1.00. The callable response
 // arrives before the realtime listener. No animation or second network
 // delivery should be needed to show the accepted chips and next turn.
 current=structuredClone(saved);current.settings.serverEngine=true;
 current.gameState={...current.gameState,__seq:20,handN:20,highestBet:1,minRaise:1,turnStartedAt:Date.now()+100};
 current.players.me={...current.players.me,stack:99.5,bet:0.5,cards:[],cardCount:6};
 current.players.other={...current.players.other,stack:99,bet:1};
 await React.act(async()=>tableNext(snapshot()));
 let confirmCall;const response=new Promise(resolve=>{confirmCall=resolve;});
 w.fb.fx=(name,args)=>name==='pkAct'?response:oldFx(name,args);
 const updated=structuredClone(current);updated.gameState.__seq=21;updated.gameState.activeTurnUid='other';updated.gameState.turnStartedAt++;
 updated.players.me.stack=99;updated.players.me.bet=1;updated.players.me.actionText='Call';
 await React.act(()=>doc.querySelector('.btn-call').click());
 assert.equal(doc.querySelector('.poker-seat-hero .poker-stack-amount').textContent,'99.5','no unconfirmed debit');
 assert.match(doc.querySelector('.poker-action-meta [role=status]').textContent,/Sending move/);
 const oldListener=tableNext;
 await React.act(async()=>{w.dispatchEvent(new w.Event('online'));w.dispatchEvent(new w.Event('online'));await new Promise(resolve=>setTimeout(resolve,150));});
 assert.notEqual(tableNext,oldListener,'returning online renews the read listener');
 assert.match(doc.querySelector('.poker-action-meta [role=status]').textContent,/Sending move/,'reconnecting does not drop an in-flight action');
 w.requestAnimationFrame=()=>0;
 await React.act(async()=>confirmCall({ok:true,tableId:'test-table',tableUpdate:{players:updated.players,gameState:updated.gameState}}));
 assert.equal(doc.querySelector('.poker-seat-hero .poker-stack-amount').textContent,'99','confirmation updates the stack without waiting for the listener');
 assert.equal(doc.querySelector('.poker-pot-amount').textContent,'2');
 assert.equal(doc.querySelector('.poker-bet[data-player-uid="me"]').textContent.includes('0.5'),false);
 assert.ok(doc.querySelector('.poker-seat-hero .poker-bet[data-player-uid="me"]'),'hero chips follow the hero seat instead of a fixed right-side coordinate');
 assert.equal(doc.querySelectorAll('.poker-bet[data-player-uid="me"]').length,1,'one chip stack per owner');
 assert.ok(doc.querySelector('.poker-seat:not(.poker-seat-hero) .active-glow'));
 await React.act(async()=>tableNext(snapshot()));
 assert.equal(doc.querySelector('.poker-seat-hero .poker-stack-amount').textContent,'99','late pre-CALL snapshot cannot restore the old stack');
 assert.ok(doc.querySelector('.poker-seat:not(.poker-seat-hero) .active-glow'),'late snapshot cannot restore the old turn');
 await React.act(async()=>oldListener(snapshot()));
 assert.equal(doc.querySelector('.poker-seat-hero .poker-stack-amount').textContent,'99','closed subscription cannot overwrite accepted state');
 current=updated;await React.act(async()=>tableNext(snapshot()));
 assert.equal(doc.querySelector('.poker-seat-hero .poker-stack-amount').textContent,'99','listener echo does not debit twice');
 current.gameState={...current.gameState,__seq:22,activeTurnUid:'me',highestBet:2,turnStartedAt:current.gameState.turnStartedAt+1};
 await React.act(async()=>tableNext(snapshot()));
 w.fb.fx=(name,args)=>name==='pkAct'?Promise.reject(Error('Action rejected for test')):oldFx(name,args);
 await React.act(async()=>doc.querySelector('.btn-call').click());
 assert.equal(doc.querySelector('.poker-seat-hero .poker-stack-amount').textContent,'99','rejected action cannot debit the stack');
 assert.ok(doc.querySelector('.btn-call')&&!doc.querySelector('.btn-call').disabled,'rejected action releases the button for retry');
 current.players.me.sitOut=true;current.players.me.sitOutAt=Date.now()-90000;
 await React.act(async()=>tableNext(snapshot()));
 const returnButton=doc.querySelector('button[aria-label="Return to game"]');
 assert.ok(returnButton&&returnButton.closest('.poker-seat-hero'),'return action is attached to the player seat');
 assert.equal(doc.body.textContent.includes("You're in Sit out - tap to return"),false,'old header banner is removed');
 const returnCalls=[];w.fb.fx=async(name,args)=>{returnCalls.push({name,args});return {};};
 await React.act(async()=>returnButton.click());
 assert.ok(returnCalls.some(c=>c.name==='pkSeat'&&c.args.op==='sitout'&&c.args.tableId==='test-table'),'seat button uses existing authoritative return command');
 w.requestAnimationFrame=originalRaf;
 // Leaving a sparse cash/tournament seat compacts the visual ring only.
 for(const tournament of [false,true]){
  current.settings.maxPlayers=9;current.tournamentId=tournament?'visual-tournament':null;
  current.players={me:{uid:'me',name:'Me',seatIndex:4,stack:100,bet:0,status:'active',cards:[]}};
  for(const seat of [0,1,2,3,5,6,7,8])current.players['seat'+seat]={uid:'seat'+seat,name:'Seat '+seat,seatIndex:seat,stack:100,bet:0,status:'active',cards:[]};
  for(const removed of [null,'seat3','seat0','seat2','seat1','seat8','seat5','seat7']){
   if(removed)delete current.players[removed];
   const before=Object.fromEntries(Object.values(current.players).map(p=>[p.uid,p.seatIndex]));
   await React.act(async()=>tableNext(snapshot()));
   const seats=[...doc.querySelectorAll('.poker-seat')];
   assert.equal(Number(doc.querySelector('.poker-table').dataset.seatCount),seats.length);
   assert.ok(!seats.some(s=>s.dataset.seatSide==='right'&&s.dataset.seatRow==='bottom'),'the action corner stays empty at every occupancy');
   const left=seats.filter(s=>s.dataset.seatSide==='left').length;
   assert.ok(Math.abs(left-(seats.length-left))<=1,'occupied ring remains balanced after stand-up');
   const ordered=Object.values(current.players).sort((a,b)=>a.seatIndex-b.seatIndex),my=ordered.findIndex(p=>p.uid==='me');
   assert.deepEqual(seats.map(s=>s.dataset.playerUid),[...ordered.slice(my),...ordered.slice(0,my)].map(p=>p.uid),'clockwise order survives compaction');
   assert.deepEqual(Object.fromEntries(Object.values(current.players).map(p=>[p.uid,p.seatIndex])),before,'visual compaction never changes physical/game seats');
  }
 }
 current.settings.serverEngine=true;current.tournamentId='break-test';current.tournament={startedAt:Date.now()-61000,status:'running',breakEvery:1,breakMins:4,structure:[{sb:5,bb:10,ante:0,mins:1},{sb:10,bb:20,ante:0,mins:10}]};
 current.gameState={...current.gameState,phase:'showdown',showdownAt:Date.now()-w.PokerTournament.showdownDelay({})-1,board:cards.slice(0,5),pots:[],activeTurnUid:null};
 await React.act(async()=>tableNext(snapshot()));
 assert.ok(doc.querySelector('.poker-on-break .poker-break-center'),'settled break has central countdown');
 assert.match(doc.querySelector('.poker-break-clock').textContent,/^3:/);
 assert.ok(doc.querySelector('.poker-break-center button'),'standings are accessible from break center');
 assert.ok(returnCalls.some(c=>c.name==='pkTournament'&&c.args.op==='tick'),'active table drives coordinator');
 assert.equal(doc.body.textContent.includes('New hand starting soon...'),false);
 current.gameState.phase='river';await React.act(async()=>tableNext(snapshot()));
 assert.equal(doc.querySelector('.poker-on-break'),null,'unfinished hand is shown until settlement');
 current.players.me.status='out';current.players.me.stack=0;current.gameState.phase='waiting';
 w.fb.getDoc=async()=>({exists:()=>true,data:()=>({id:'break-test',status:'running',name:'Return test',game:'poker',startedAt:Date.now(),structure:[{sb:1,bb:2,ante:0,mins:10}],reentry:true,maxReentries:2,lateRegUntilLevel:4,reentryBuyIn:0,buyIn:0,fee:0,bounty:0,startStack:100,players:{me:{name:'Me',out:true,rank:2,reentries:0},other:{name:'Other'}}})});
 await React.act(async()=>tableNext(snapshot()));const reentryButton=doc.querySelector('[data-tournament-reentry]');assert.ok(reentryButton,'eliminated players have a return action without retaining a live seat');assert.match(reentryButton.textContent,/Re-entry · Free/);
 const joinsBefore=returnCalls.filter(c=>c.name==='pkTournament'&&c.args.op==='register').length;await React.act(async()=>{reentryButton.click();reentryButton.click();});assert.equal(returnCalls.filter(c=>c.name==='pkTournament'&&c.args.op==='register').length,joinsBefore+1,'re-entry double click makes one authoritative purchase');
 w.fb.auth={currentUser:{uid:'me',email:require('../god-session-fixture.cjs').identities.observer,emailVerified:true}};
 require('../god-session-fixture.cjs').mockComponentGrant(w.fb);
 // An authorized tournament manager can add a single entrant from the table menu and correct the deadline.
 await React.act(()=>root.render(React.createElement(w.TableTest,{tableDocId:'test-table',user:{uid:'me',role:'club_owner',balance:500},clubSettings:{name:'My Club'},onLeave(){left++;},showToast:m=>messages.push(m)})));
 current.players.visitor={uid:'visitor',name:'Visitor',seatIndex:3,stack:200,bet:0,status:'active',cards:[]};
 await React.act(async()=>tableNext(snapshot()));
 await React.act(()=>doc.querySelector('[data-player-uid="visitor"] .player-pod').click());
 w.confirm=()=>true;
 const removeVisitor=[...doc.querySelectorAll('button')].find(b=>b.textContent==='Remove from tournament');
 assert.ok(removeVisitor,'a manager can remove an opponent directly from a running tournament table');
 await React.act(async()=>removeVisitor.click());
 assert.ok(returnCalls.some(c=>c.name==='pkTournament'&&c.args.op==='removeplayer'&&c.args.tournamentId==='break-test'&&c.args.playerUid==='visitor'));
 await React.act(()=>doc.querySelector('[title="Table menu"]').click());
 const addTournamentBot=doc.querySelector('[title="Add bot"]');assert.ok(addTournamentBot,'tournament menus expose single-bot entry');assert.equal(doc.querySelector('[title="Fill empty seats with bots"]'),null);
 const botsBefore=returnCalls.filter(c=>c.name==='pkTournament'&&c.args.op==='fillbots').length;
 await React.act(async()=>{addTournamentBot.click();addTournamentBot.click();});assert.equal(returnCalls.filter(c=>c.name==='pkTournament'&&c.args.op==='fillbots').length,botsBefore+1);
 await React.act(()=>doc.querySelector('[title="Table menu"]').click());await React.act(()=>doc.querySelector('[title="Late registration"]').click());
 const registrationDialog=doc.querySelector('[role="dialog"][aria-label="Late registration"]');assert.ok(registrationDialog);assert.ok(registrationDialog.querySelector('[aria-label="Late registration through the end of level"]'));
 await React.act(async()=>registrationDialog.querySelector('form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true})));assert.equal(returnCalls.at(-1).args.op,'registration');
 current.players.me.status='active';current.players.me.stack=100;
  const exitsBeforeFinish=left,leaveCommandsBefore=fxCalls.filter(c=>c.name==='pkLeave').length;
 current.tournament.finished=true;current.tournament.tableWinner='me';current.players.ghost={uid:'ghost',name:'Eliminated ghost',stack:0,status:'out',seatIndex:7};
 await React.act(async()=>tableNext(snapshot()));
  assert.equal(left,exitsBeforeFinish+1,'completed tournament requests the lobby automatically');
  await React.act(async()=>tableNext(snapshot()));
  assert.equal(left,exitsBeforeFinish+1,'repeated terminal snapshots navigate only once');
  assert.equal(fxCalls.filter(c=>c.name==='pkLeave').length,leaveCommandsBefore,'finish navigation never requests a tournament cash-out');
 w.fb.getDoc=async()=>({exists:()=>true,data:()=>({status:'done',results:[{uid:'me',name:'Me',rank:1,prize:500,finalChips:200}],players:{me:{}}})});
 const finalRanksButton=doc.querySelector('.poker-break-center button');await React.act(async()=>finalRanksButton.click());
 assert.match(doc.querySelector('.poker-final-ranks').textContent,/500.00/,'terminal view renders actual paid results');
 assert.equal(doc.querySelectorAll('.poker-seat').length,1,'ended table retains only the viewer seat');
 assert.ok(doc.querySelector('.poker-tournament-ended'),'finished table has a terminal display');
 assert.match(doc.querySelector('.poker-break-center').textContent,/Tournament complete/);
 assert.equal(doc.querySelector('.poker-break-clock'),null,'finished tournament has no countdown');
 assert.equal(doc.body.textContent.includes('New hand starting soon...'),false);
 await React.act(async()=>root.unmount());w.close();console.log('PASS: cards, controls, authoritative CALL confirmation, fractional chips, delayed listener and snapshot recovery');
})().catch(async e=>{console.error(e);try{await React.act(async()=>root.unmount());}catch(_){}w.close();process.exitCode=1;});

