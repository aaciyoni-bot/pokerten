'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const w=new JSDOM('<div id="root"></div>',{url:'http://localhost/',runScripts:'outside-only',pretendToBeVisual:true}).window;
global.window=w;global.document=w.document;Object.defineProperty(global,'navigator',{value:w.navigator,configurable:true});global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'),ReactDOM={...require('react-dom'),...require('react-dom/client')};w.React=React;w.ReactDOM=ReactDOM;
w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
w.PokerRuntime=require('../../assets/js/poker-runtime');w.PokerTournament=require('../../assets/js/poker-tournament');
let now=0,sequence=0;const timers=new Map(),sounds=[],calls=[];
Object.defineProperty(w.performance,'now',{value:()=>now});
w.setTimeout=(fn,delay=0)=>{const id=++sequence;timers.set(id,{fn,at:now+delay});return id;};w.clearTimeout=id=>timers.delete(id);
w.setInterval=()=>++sequence;w.clearInterval=()=>{};
w.requestAnimationFrame=fn=>w.setTimeout(fn,16);w.cancelAnimationFrame=w.clearTimeout;
w.PokerSoundPack={active:true,attach(){},play:type=>{sounds.push(type);return true;}};
const cards=[{val:'A',suit:'♠'},{val:'A',suit:'♥'}];
let current={id:'t',settings:{serverEngine:true,maxPlayers:6,baseGameType:'NLH',actionTime:30,blinds:5},gameState:{__seq:1,phase:'river',activeTurnUid:'other',handN:1,board:[],pots:[{amount:70}],currentGameType:'NLH'},players:{me:{uid:'me',name:'Me',stack:100,bet:0,cards,cardCount:2,status:'active',seatIndex:0},other:{uid:'other',name:'Other',stack:100,bet:0,cards,cardCount:2,status:'active',seatIndex:1}}};
const snapshot=()=>({id:'t',exists:()=>true,data:()=>structuredClone(current),metadata:{fromCache:false}});
let next;const ref=(...a)=>({id:a.at(-1),path:a.slice(1).join('/')});
w.fb={db:{},doc:ref,collection:ref,query:r=>r,where:()=>({}),fx:async(name,args)=>{calls.push({name,args});return{};},getDoc:async()=>({exists:()=>false}),getDocs:async()=>({docs:[]}),onSnapshot:(r,opts,callback)=>{const cb=typeof opts==='function'?opts:callback;if(r.path==='tables/t'){next=cb;queueMicrotask(()=>cb(snapshot()));}else if(r.path==='tables/t/priv/me')queueMicrotask(()=>cb({exists:()=>true,data:()=>({cards,handN:1})}));else queueMicrotask(()=>cb({exists:()=>false,docs:[]}));return()=>{};}};
const {englishEntry}=require('../../scripts/locales/english.cjs');
const html=englishEntry(fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8'),require('../../assets/release.json').version);
const source=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes('function PokerTable('))[1].replace(/const root = ReactDOM.createRoot[\s\S]*$/,'window.TableTest=PokerTable;');w.eval(source);
const root=ReactDOM.createRoot(w.document.getElementById('root'));
const props={tableDocId:'t',user:{uid:'me',role:'player'},clubSettings:{name:'Fixture'},onLeave(){},showToast(){}};
const advance=async target=>{while(true){const due=[...timers].filter(([,t])=>t.at<=target).sort((a,b)=>a[1].at-b[1].at)[0];if(!due)break;now=due[1].at;timers.delete(due[0]);await React.act(async()=>due[1].fn());}now=target;};
const stack=uid=>w.document.querySelector('[data-player-uid="'+uid+'"] .poker-stack-amount').textContent;
(async()=>{
 await React.act(async()=>root.render(React.createElement(w.TableTest,props)));
 // Record the same confirmed action shape used by the server. A turn or
 // street change may already have cleared the transient seat actionText.
 const decision=uid=>w.document.querySelector('[data-player-uid="'+uid+'"] .poker-confirmed-action')?.textContent;
 const recap=()=>w.document.querySelector('.poker-action-recap')?.textContent;
 const raise={uid:'me',action:'raise',amount:45,raiseTo:50,allIn:false,street:'turn'};
 const call={uid:'other',action:'call',amount:40,raiseTo:50,allIn:false,street:'turn'};
 current.gameState.publicActions=[raise,call];
 await React.act(async()=>next(snapshot()));
 assert.equal(decision('other'),'CALL 40','call shows the additional chips paid, even after the street closes');
 assert.match(recap(),/Other.*CALL 40/);
 current.gameState.publicActions=[{...raise,allIn:true,street:'river'},{...call,allIn:true,street:'river'}];
 await React.act(async()=>next(snapshot()));
 assert.equal(decision('me'),'RAISE TO 50 · ALL-IN');assert.equal(decision('other'),'CALL 40 · ALL-IN');
 delete current.gameState.publicActions;
 await React.act(async()=>next(snapshot()));
 assert.equal(decision('other'),'CALL 40 · ALL-IN','a partial confirmation cannot erase the known action');
 assert.equal(stack('me'),'100');sounds.length=0;
 current.gameState={...current.gameState,__seq:2,phase:'showdown',showdownAt:Date.now(),activeTurnUid:null,pots:[],lastAwards:[{uid:'me',amount:50},{uid:'other',amount:20}],lastWinners:'Me, Other',lastWinAmount:70};
 current.players.me.stack=150;current.players.other.stack=120;current.players.me.actionText='WINNER';current.players.other.actionText='WINNER';
 await React.act(async()=>next(snapshot()));
 assert.equal(stack('me'),'100');assert.equal(stack('other'),'100');
 assert.equal(w.document.querySelectorAll('.poker-seat-winner').length,0);
 assert.match(w.document.querySelector('.poker-showdown-summary').textContent,/CALL 40 · ALL-IN.*Revealing hands…/);assert.ok(!sounds.includes('win'));
 const flights=[...w.document.querySelectorAll('.poker-pot-award')];assert.equal(flights.length,2);
 assert.match(flights[0].style.animation,/2s linear 1000ms/);assert.match(flights[1].style.animation,/2s linear 1080ms/);
 await advance(700);assert.equal(decision('other'),'CALL 40 · ALL-IN','award does not hide the final call');assert.equal(w.document.querySelectorAll('.poker-seat-winner').length,2);assert.equal(sounds.filter(s=>s==='win').length,1);assert.equal(stack('me'),'100');
 await React.act(async()=>next(snapshot()));assert.equal(w.document.querySelector('.poker-pot-award'),flights[0],'presence does not remount a transfer');
 await advance(2999);assert.equal(stack('me'),'100');await advance(3000);assert.equal(stack('me'),'150');assert.equal(stack('other'),'100');
 await advance(3080);assert.equal(stack('other'),'120');assert.equal(sounds.filter(s=>s==='win').length,1);
 // A new authoritative hand must take over even while the old result is held.
 current.gameState={...current.gameState,__seq:3,phase:'preflop',handN:2,activeTurnUid:'me',turnStartedAt:Date.now(),pots:[],lastAwards:[]};current.players.me.stack=145;current.players.me.actionText='SB';
 await React.act(async()=>next(snapshot()));assert.equal(decision('other'),undefined);assert.equal(recap(),undefined);assert.equal(stack('me'),'145');assert.equal(w.document.querySelector('.poker-pot-award'),null);assert.ok(w.document.querySelector('[data-active-turn="true"]'));
 current.gameState={...current.gameState,phase:'showdown',earlyWin:true,__seq:4,showdownAt:Date.now(),activeTurnUid:null,lastAwards:[{uid:'me',amount:15}],lastWinners:'Me',publicActions:[{uid:'other',action:'fold',amount:0,street:'preflop'}]};
 current.players.other.status='folded';current.players.other.actionText='';
 w.document.documentElement.lang='he';
 await React.act(async()=>next(snapshot()));assert.equal(decision('other'),'FOLD');assert.match(recap(),/Other.*FOLD/);
 w.document.documentElement.lang='en';
 // Reopening a completed hand shows its real balance without replaying a win.
 await React.act(()=>root.render(null));current.gameState={...current.gameState,phase:'showdown',activeTurnUid:null,lastAwards:[{uid:'me',amount:50}],lastWinAmount:50,lastWinners:'Me'};sounds.length=0;
 await React.act(async()=>root.render(React.createElement(w.TableTest,props)));assert.equal(stack('me'),'145');assert.equal(w.document.querySelector('.poker-pot-award'),null);assert.ok(!sounds.includes('win'));
 // A delayed paint must not credit any winner before that seat's flight arrives.
 const trips=new Map();
 w.Element.prototype.animate=function(frames,options){
   const animation={cancel(){}};
   if (this.classList.contains('poker-award-flight') && frames[0].transform) {
     assert.equal(options.duration,2000);assert.equal(options.easing,'linear');
     trips.set(this.dataset.awardUid,animation);
   }
   return animation;
 };
 current.gameState={...current.gameState,phase:'river',handN:3,activeTurnUid:'other',showdownAt:null,lastAwards:[]};
 current.players.me.stack=208.56;current.players.other.stack=86;
 await React.act(async()=>next(snapshot()));
 current.gameState={...current.gameState,phase:'showdown',showdownAt:Date.now(),activeTurnUid:null,lastWinners:'Me, Other',lastWinAmount:5.86,
   lastAwards:[{uid:'me',amount:2},{uid:'other',amount:2.1},{uid:'me',amount:1.76}]};
 current.players.me.stack=212.32;current.players.other.stack=88.1;
 await React.act(async()=>next(snapshot()));
 assert.equal(trips.size,2);
 assert.equal(w.document.querySelectorAll('.poker-rail-light').length,1);
 const layers=[...w.document.querySelectorAll('[data-award-uid="me"] .pt-chip-disc')];
 assert.ok(layers.length>1);assert.equal(layers.reduce((sum,el)=>sum+Number(el.dataset.chipCents),0),376);
 assert.equal(w.document.querySelector('[data-award-uid="me"] .poker-award-marker').textContent,'+3.76');
 await advance(now+6000);
 assert.equal(stack('me'),'208.56');assert.equal(stack('other'),'86');
 const pot=()=>w.document.querySelector('.poker-total-pot').dataset.settled;
 assert.equal(pot(),'moving');
 await React.act(()=>trips.get('me').onfinish());
 assert.equal(stack('me'),'208.56','the arrival frame is presented first');
 await advance(now+17);
 assert.equal(stack('me'),'212.32');assert.equal(stack('other'),'86');assert.equal(pot(),'moving');
 await React.act(()=>trips.get('other').onfinish());await advance(now+17);
 assert.equal(stack('other'),'88.1');assert.equal(pot(),'paid');
 await React.act(()=>root.render(null));
 await React.act(async()=>root.render(React.createElement(w.TableTest,props)));
 assert.equal(w.document.querySelector('.poker-award-flight'),null);
 assert.equal(stack('me'),'212.32','opening a settled hand shows the actual balance');
 assert.ok(calls.every(({name,args})=>name==='pkTick'||name==='pkSeat'&&args.op==='heartbeat'),'presentation never sends money or gameplay commands: '+JSON.stringify(calls));
 await React.act(()=>root.unmount());w.close();
 console.log('PASS: real table reveals, announces, pays each split share, keeps one flight and never delays the next turn or replays on re-entry');
})().catch(e=>{console.error(e);process.exitCode=1;w.close();});
