(()=>{
const q=window.qa=Object.assign({balance:6000,game:"NLH",full:false,admin:false,legacy:false},window.testOptions);
const uid='test-user',email='test@example.invalid',profile={uid,name:'Test',email,avatarSeed:'test'};
const C=(r,s)=>({r,s}),board=[C(2,'♣'),C(8,'♠'),C(13,'♥')],runout=[...board,C(5,'♦'),C(3,'♣')];
const order=[C(14,'♥'),C(14,'♣'),C(7,'♠'),C(4,'♥'),C(9,'♣'),C(6,'♦'),C(7,'♥'),C(10,'♠'),C(11,'♥'),C(3,'♠'),C(5,'♠'),C(12,'♣'),C(8,'♣'),C(13,'♣')];
const tables=[q.game,...['NLH','PLO4','PLO5','PLO6','PLO7'].filter(t=>t!==q.game)].map(game=>{
 const cap=game==='PLO7'?5:6,pool=game+'-5';
 return {game,pool,id:pool+'-2',min:200,max:1000,capacity:cap,sb:5,bb:10,count:q.full?cap:2,live:true,joinable:!q.full}
});
tables.push({...tables[0],id:tables[0].pool+'-1'});
tables.push(
 {family:'card',game:'OFC',pool:'OFCC-5',id:'OFCC-5-2',variant:'classic',capacity:3,min:500,max:5000,sb:5,bb:5,deckSize:52,point:5,count:2,live:true,joinable:true},
 {family:'card',game:'DURAK',pool:'DURAK36C-100',id:'DURAK36C-100-2',variant:'classic',capacity:4,min:100,max:1000,sb:100,bb:100,deckSize:36,buyIn:100,count:2,live:true,joinable:true}
);
q.tables=tables; q.board=board; q.phase='Flop'; q.version='11111111-2222-4333-8444-555555555555';
if(q.empty)for(const t of tables)Object.assign(t,{count:0,live:false});
q.calls=[];q.seat=q.resume?{id:'qa-seat',pool:tables[0].pool,table:tables[0].id,index:2}:null;
const fb=window.fb={auth:{currentUser:Object.freeze({uid,email,emailVerified:true})},viewerGrant:null};
q.grant=(on=true,extra={})=>{
 fb.viewerGrant=on?Object.freeze({uid,email,god:true,generation:23,expiresAt:Date.now()+30000,...extra}):null;
 window.dispatchEvent(new Event('pokerten-access-changed'))
};
if(q.admin)q.grant();
const response=()=>({balance:q.balance,worldFeatures:{liveRooms:1,cards:1,ofcVariants:2,...(!q.legacy&&{watchSeat:1})},playVersion:1,serverNow:Date.now(),seat:q.seat,registered:q.registered||false,hands:0,claims:{}});
const spec=id=>tables.find(t=>t.id===id);
const cc=t=>t.game==='NLH'?2:Number(t.game.slice(-1));
function table(id,watch){
 const t=spec(id),count=cc(t),n=q.empty?0:q.full?t.capacity:2;
 const seats=Array.from({length:n},(_,index)=>({index,stack:560-20*index,bet:index===0?10:0,fold:false,won:0,waiting:false,cardCount:count,cards:[],alias:q.placeholder&&index===0?'Seat 1':'Test '+(index+1),label:index===0?'Raise':'',revealed:false}));
 if(!watch)seats.push({index:n,me:true,stack:q.buy||200,bet:0,fold:false,won:0,waiting:true,cardCount:0,cards:[],alias:'You'});
 const data={id,family:'poker',seatBlocked:q.registered||false,pool:t.pool,game:t.game,capacity:t.capacity,bb:t.bb,sb:t.sb,version:q.version,phase:q.empty?'idle':q.phase,board:q.empty?[]:q.board,button:q.empty?null:0,turn:q.empty?null:1,deadline:Date.now()+15000,seats,pot:q.empty?0:70,joinable:!q.full};
 if(t.family==='card'){
  const ofc=t.game==='OFC';
  Object.assign(data,{family:ofc?'ofc':'durak',phase:'card',board:[],turn:1,pairs:ofc?[]:[{a:C(7,'♣'),d:null}],trump:ofc?null:C(8,'♥'),stock:7});
  data.seats=seats.map(p=>({...p,top:[C(5,'♠'),null],mid:[],bot:[null],cardCount:ofc?0:5}));
 }
 if(watch){Object.assign(data,{observing:true,privileged:false});if(q.watchOverride)q.watchOverride(data)}
 return data
}
q.build=table;
const fail=code=>{throw Object.assign(Error(code),{code:'functions/'+code})};
fb.fx=async(name,data)=>{
 q.calls.push({name,...data});const {op,roomId}=data;
 if(name==='fiveO'&&data.action==='worldWatch'){
  const s=spec(data.id);
  if(!s?.live||q.watchError||data.scope!=='world')fail('failed-precondition');
  const {id,family,game,bb,phase,board,seats,turn,button,pot,deadline}=table(data.id,true);
  return {serverNow:Date.now(),worldWatchVersion:1,table:{
   id,family,game,bb,phase,board,seats:seats.map(({alias,...seat})=>seat),turn,button,pot,deadline,
   deckSize:0,variant:null,round:0,tableNumber:0,pairs:[],trump:null,trumpSuit:null,stock:0,attacker:null,defender:null,
   observing:true,privileged:false
  }};
 }
 if(name==='fiveO'||name==='fiveOAdmin')return {serverNow:Date.now(),worldWatchVersion:1};
 if(name!=='pkWorld')return {};
 if(op==='lobby'){
  if(q.progress&&q.calls.some(c=>c.op==='watch')){
   await new Promise(r=>setTimeout(r,450));
   q.phase='Turn';q.board=runout.slice(0,4);
  }
  return {...response(),tables};
 }
 if(op==='watch'){
  if(q.watchError||q.legacy)fail('failed-precondition');
  const r=table(roomId,true);if(q.watchDelay)await new Promise(r=>setTimeout(r,q.watchDelay));
  return {watchVersion:1,serverNow:Date.now(),table:r};
 }
 if(op==='join'){
  if(q.joinDelay)await new Promise(r=>setTimeout(r,q.joinDelay));
  if(q.joinError||q.full||q.seat||q.balance<data.amount||!spec(roomId)||spec(roomId).pool!==data.pool)fail('failed-precondition');
  q.buy=data.amount;
  q.balance-=q.buy;q.seat={id:'qa-seat',index:2,pool:data.pool,table:roomId};
  return response()
 }
 if(op==='table'&&q.seat)return {...response(),table:table(q.seat.table,false)};
 if(op==='pokerView524'){
  if(q.viewError||!fb.viewerGrant?.god)fail('permission-denied');
  const id=roomId||q.seat?.table;const n=cc(spec(id));
  const r={viewVersion:1,version:q.version,board:q.board,hands:[0,1].map(index=>({index,automated:index===1,cards:order.slice(index*n,(index+1)*n)})),finalBoard:runout};
  if(q.viewOverride)q.viewOverride(r);
  if(q.viewDelay)await new Promise(r=>setTimeout(r,q.viewDelay));
  return r
 }
 return response()
};
// The lobby refresh can reveal a tournament registration after initial entry.
const initial={...response(),tables,registered:false,seat:null};
function QA(){
 const [wallet,set]=React.useState(initial);
 const [paused,pause]=React.useState(false);q.pause=pause;
 return React.createElement('div',{className:'ww-root w13','data-layout':'list',dir:'ltr'},React.createElement(WorldPlay,{uid,initial,onBalance:set,profile,wallet,layout:'list',header:null,onClubs:()=>{},paused}));
}
root.render(React.createElement(QA))
})();

