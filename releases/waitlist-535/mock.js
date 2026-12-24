/* Synthetic hands. No production calls or identity information. */
(()=>{
const opt=window.qaOptions||{},count=opt.count||6,n=opt.seats||5,cap=opt.cap||n;
const uid='qa-hero',variant=count===2?'NLH':count===3?'Pineapple':'Omaha '+count;
CLUB_ID='qa-club';window.__club={id:CLUB_ID,name:'QA Club'};
const user={uid,name:'QA player',username:'QA player',role:'player',isGuest:true,avatarSeed:'qa'};
const heroIndex=0,suits=['♥','♣','♦','♠'],ranks=['A','K','Q','J','10','9','8'];
const cards=Array.from({length:count},(_,i)=>({val:ranks[i],suit:suits[i%4]}));
const board=[{val:'9',suit:'♥'},{val:'6',suit:'♠'},{val:'5',suit:'♣'}];
const calls=[],listeners=new Set(),q=window.qa={calls,errors:[],phase:'flop',pulse:null};
let waitingCount=opt.waitCount||0;
let seq=1,turnStartedAt=Date.now(),activeTurnUid=uid,folded=false;
function clubTable(){
 const players=Object.fromEntries(Array.from({length:n},(_,i)=>{
  let id=i===heroIndex?uid:'qa-player-'+i;
  return [id,{uid:id,name:'Player '+i,seatIndex:i,seatStartedAt:1,avatarSeed:id,stack:1000+10*i,
    bet:i===1?18:0,handBet:i===1?18:0,status:folded&&i===2?'folded':'active',cardCount:count,
    cards:[],lastSeen:Date.now(),isBot:false,hasActed:false}];
 }));
 return {id:'qa-table',clubId:CLUB_ID,name:'QA table',settings:{serverEngine:true,baseGameType:variant,maxPlayers:cap,blinds:3,actionTime:60,minBuyIn:100,maxBuyIn:6000,rakePercent:0},
 players,waitlist:Array.from({length:waitingCount},(_,i)=>({uid:'qa-wait-'+i,isBot:false})),gameState:{__seq:seq,handN:1,phase:q.phase,currentGameType:variant,highestBet:18,minRaise:6,
 activeTurnUid,turnStartedAt,dealerUid:'qa-player-1',board:q.phase==='preflop'?[]:q.phase==='flop'?board:[...board,{val:'2',suit:'♣'}],
 pots:[{amount:51}],publicActions:[],deck:[],lastAwards:[],allInReveal:false,lastAction:null}};
}
function snap(path){
 const data=path.includes('priv')?{cards}:path[0]==='tables'?clubTable():null;
 return {id:path[path.length-1],metadata:{fromCache:false,hasPendingWrites:false},exists:()=>!!data,data:()=>data||{},docs:[]};
}
const fb=window.fb={auth:{currentUser:{uid,email:'qa@example.invalid',emailVerified:!!opt.god}},viewerGrant:opt.god?{uid,email:'qa@example.invalid',god:true,expiresAt:Date.now()+600000}:null,db:{},doc:(_,...p)=>p,collection:(_,...p)=>p,
 query:(...a)=>a[0],where:()=>({}),getDoc:async p=>snap(p),getDocs:async()=>({docs:[]}),onSnapshot:(p,...args)=>{
  const fn=args.find(x=>typeof x==='function');const rec={p,fn};listeners.add(rec);queueMicrotask(()=>{if(listeners.has(rec))fn(snap(p))});return()=>listeners.delete(rec)
 },fx:async(name,data)=>{
  calls.push({name,data});
  if(name==='pkAct'){
   activeTurnUid='qa-player-1';seq++;turnStartedAt=Date.now();
   for(const l of listeners)if(l.p[0]==='tables')l.fn(snap(l.p));
   return {tableId:'qa-table',tableUpdate:clubTable()}
  }
  if(name==='pkSeat')return {};
  return {};
 }};
q.change=(phase,fold=false)=>{q.phase=phase;folded=fold;seq++;for(const l of listeners)if(l.p[0]==='tables')l.fn(snap(l.p));q.pulse?.()};
function WorldFixture(){
 const [tick,set]=React.useState(0);q.pulse=()=>set(x=>x+1);
 const wcards=cards.map(x=>({r:({A:14,K:13,Q:12,J:11})[x.val]||Number(x.val),s:x.suit}));
 const table={id:'qa-world-table',version:'fixture-'+seq,phase:q.phase[0].toUpperCase()+q.phase.slice(1),board:board.map(x=>({r:Number(x.val),s:x.suit})),button:1,turn:activeTurnUid===uid?0:1,deadline:Date.now()+25000,pot:51,bb:6,
  options:activeTurnUid===uid&&!opt.spectate?{min:24,max:200,canRaise:true,call:18}:null,
  seats:Array.from({length:n},(_,i)=>({index:i,me:i===0,stack:1000-i*10,bet:i===1?18:0,fold:i===2&&folded,won:0,waiting:false,cardCount:count,cards:i===0&&!opt.spectate?wcards:[],alias:'Player '+i,label:'',revealed:false}))};
 return React.createElement('div',{className:'ww-root w13'},React.createElement('div',{className:'ww-game'},React.createElement(WorldClubFelt,{t:table,uid,profile:user,wallet:{},variant:count===2?'NLH':'PLO'+count,sb:3,cap,tour:false,
 move:(action,amount)=>{calls.push({name:'world-move',data:{action,amount,version:table.version}});activeTurnUid='qa-player-1';seq++;set(x=>x+1)},
 exit:()=>{},busy:false,notice:'',send:()=>Promise.resolve(),now:Date.now(),id:'qa-world-table',seatId:'qa-seat',paused:false,event523:null,
 spectator524:opt.spectate?{back:()=>{},dock:null}:null,canView524:false})));
}
q.setWaitCount=n=>{waitingCount=n;seq++;for(const l of listeners)if(l.p[0]==='tables')l.fn(snap(l.p));};
function ClubFixture(){
 const otherSeats=Array.from({length:opt.otherCount||0},(_,i)=>({docId:'qa-other-'+i,type:'poker',settings:{name:'QA table '+i,blinds:3,baseGameType:'NLH'}}));
 const miniPreviews=Object.fromEntries(otherSeats.map(t=>[t.docId,{turn:!!opt.otherTurns,cards:[],stack:1000,phase:'flop',handN:1,highestBet:18,bet:0,turnStartedAt:Date.now()}]));
 return React.createElement(PokerTable,{tableDocId:'qa-table',user,clubSettings:{name:'QA',botsAuto:false},onLeave:()=>{},onLobby:()=>{},otherSeats,miniPreviews,onAddTable:()=>calls.push({name:'add-table'}),onSwitchSeat:t=>calls.push({name:'switch-table',data:{id:t.docId}}),showToast:(m)=>q.errors.push(String(m)),headless:false,initialSpectate:false});
}
root.render(React.createElement(opt.world?WorldFixture:ClubFixture));
})();

