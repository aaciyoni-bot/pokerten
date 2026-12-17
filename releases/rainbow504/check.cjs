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
const world=slice('function PrivateDiscards495(','function SeatReturnCard(');
const zero=1750000000000;
let clock=zero,inputs=[];
const noop=()=>{};
const React={useState:initial=>[inputs.length?inputs.shift():initial,noop],useEffect:noop,useRef:current=>({current}),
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
