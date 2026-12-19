'use strict';
// Exercise the actual packaged WORLD table and the club clock shared by player
// and spectator views. No networking, authentication or real chips are involved.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const s=fs.readFileSync(process.argv[2],'utf8');
function slice(start,stop){
 const a=s.indexOf(start),b=s.indexOf(stop,a);assert(a>0&&b>a,'Missing '+start);
 return s.slice(a,b);
}
const club=slice('function useCardGame(','function useDurakOpening500(');
const world=slice('function ptMove506(','// Register before the app')+slice('function PrivateDiscards495(','function SeatReturnCard(');
const zero=1750000000000;
let clock=zero,inputs=[];
const noop=()=>{};
const React={useState:initial=>[inputs.length?inputs.shift():initial,noop],useEffect:noop,useLayoutEffect:noop,useRef:current=>({current}),
 useMemo:read=>read(),createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)})};
const context=vm.createContext({React,...React,Date:{now:()=>clock},document:{hidden:false},window:{fb:{}},
  WBrand:noop,CasinoChipStack:noop,avatarUrl:()=>'',PCard:noop});
vm.runInContext(club+'\n'+world,context);
function clubLeft(ms,flC,budget,other=false,type='ofc',status='playing'){
 const actor=other?'opponent':'hero';
 const snapshot={id:'club-test',type,status,players:{[actor]:{uid:actor,flC}},turnUid:actor,turnStartedAt:zero,turnDurationMs:budget};
 clock=zero+ms;inputs=[snapshot,null,null,'',false,clock];
 return context.useCardGame(snapshot.id,{uid:'hero'},noop,noop).timeLeft;
}
function worldLeft(ms,duration,other=false,game='OFC',pause=false,budget=duration){
 const t={game,kind:'card',phase:'card',turn:!other,turnId:other?'opponent':'hero',version:'v',street:0,
  deadline:zero+duration,turnDurationMs:budget,players:[{id:'hero',me:true,stack:100},{id:'opponent',stack:100}]};
 clock=zero+ms;
 const tree=context.WorldCardRoom491({t,uid:'hero',seatId:'hero',now:clock,busy:false,paused:pause,send:()=>assert.fail('Unexpected action')});
 let badge,arc,hud;
 function visit(node){
  if(!node||typeof node!=='object')return;
  if(node.props.className==='w491-portrait'&&node.children[0]?.props?.className==='w491-timer'){
   badge=node.children[0].children[0];arc=parseFloat(node.props.style['--turn-arc']);
  }
  if(node.props.className==='w491-status')hud=node.children.find(c=>c?.type==='b')?.children[0];
  node.children.forEach(visit);
 }
 visit(tree);
 const seconds=Math.max(0,Math.ceil((duration-ms)/1000));
 assert.equal(badge,seconds);
 assert.equal(hud,other?undefined:seconds+'s');
 assert(Math.abs(arc-360*seconds/(duration/1000))<1e-6,'Incorrect timer arc: '+arc+', '+ms+' of '+duration);
}
for(const other of [false,true]){
 for(const ms of [0,100,24999,25000,30000,45000,59999,60000,62000]){
  const remaining=Math.max(0,60-Math.floor(ms/1000));
  for(const fl of [14,15,16])assert.equal(clubLeft(ms,fl,60000,other),remaining);
  assert.equal(clubLeft(ms,0,undefined,other),Math.max(0,45-Math.floor(ms/1000)));
  worldLeft(ms,60000,other,'OFC',ms===30000);
 }
 assert.equal(clubLeft(2000,14,undefined,other),43,'Older server');
 assert.equal(clubLeft(2000,14,60000,other,'durak'),28);
 assert.equal(clubLeft(2000,0,60000,other),43);
 assert.equal(clubLeft(2000,14,60000,other,'ofc','showdown'),43);
 assert.equal(clubLeft(-600,14,60000,other),60);
 assert.equal(clubLeft(30000,14,90000,other),60);
 worldLeft(10000,25000,other,'OFC',false,null);
 worldLeft(10000,25000,other,'DURAK',false,60000);
 worldLeft(30000,90000,other);
}
assert(s.includes('timeLeft = game.timeLeft')&&s.includes('"Drag or tap · Place ", needPlace, " · ", timeLeft, "s"'));
console.log('PASS club and WORLD OFC clocks, 14/15/16-card hands, regular turns, viewers, pause and Durak.');

// Check mixed notation, stable joker order, immutable inputs, equal ranks,
// high aces and preservation of the underlying hand when staging or returning.
const cards=Object.freeze(['KS','K♣','5D','10D','6S','QH','9♦','9S','JC','7D','8C','4D','AS','2D','6C'].map((word,id)=>{
 const v=word.slice(0,-1);
 return Object.freeze({v:({A:14,K:13,Q:12,J:11})[v]||Number(v),suit:word.at(-1),id});
}));
const ids=(hand,mode)=>Array.from(context.ofcTray507(hand,mode),c=>c.id);
assert.equal(context.ofcTray507(cards,null),cards);
assert.deepEqual(ids(cards,'789'),[4,7,0,12,14,10,8,1,5,13,11,2,9,6,3]);
assert.deepEqual(ids(cards,'777'),[13,11,2,4,14,9,10,7,6,3,8,5,0,1,12]);
for(const mode of ['789','777']){
 const tray=Object.freeze(cards.filter(c=>c.id!==2&&c.id!==8));
 assert.deepEqual(ids(tray,mode),ids(cards,mode).filter(i=>i!==2&&i!==8));
 const wild=[{id:51,v:0},...tray,{id:50,v:0}];
 assert.deepEqual(ids(wild,mode),[...ids(tray,mode),51,50]);
}
for(const fl of [14,15,16]){
 assert.equal(context.ofcNext507({fl,foul:false}),'Next hand · '+fl+' cards');
 assert.equal(context.ofcNext507({fl,foul:true}),'');
}
assert.equal(context.ofcNext507({rainbow:true,foul:false,fl:0}),'Next hand · Regular deal');
for(const r of [null,{foul:false,fl:0},{fl:14},{rainbow:true,foul:false}])assert.equal(context.ofcNext507(r),'');
assert.equal(s.split('h(OFCSort507,').length,3);
console.log('PASS club and WORLD Fantasyland ordering and next-deal labels.');

for(const mode of ['789','777']){
 const hand=context.ofcTray507(cards,mode);
 const lines=context.ofcLines507(hand,mode,hand);
 assert.equal(lines.length,2);
 const first=lines[0].children,second=lines[1].children;
 const group=c=>mode==='777'?c.v:context.pt495Suit(c);
 assert.notEqual(group(first.at(-1)),group(second[0]),'avoid a split pair or suit');
 assert.deepEqual([...first,...second],[...hand]);
 for(let n=10;n<=16;n++){
  const h=hand.concat([{v:0,id:51}]).slice(0,n);
  const rows=context.ofcLines507(h,mode,h);
  assert.equal(rows.length,2);
  assert(rows.every(row=>row.children.length<=9));
  assert.deepEqual([...rows[0].children,...rows[1].children],[...h]);
 }
}
console.log('PASS grouped tray rows keep order and avoid splitting matches when space permits.');
