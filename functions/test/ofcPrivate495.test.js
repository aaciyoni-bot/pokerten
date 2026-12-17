'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createRequire}=require('node:module');
const C=require('../cardGamesCore'),V=require('../cardGameView'),L=require('../tableLobbyView');
const makeTable=(settings={},n=2)=>{
 const t=C.newTable('ofc',{buyIn:100,stake:5,rakePercent:6,maxPlayers:n,...settings},'owner','club',0);
 for(const [i,uid] of ['alice','bob','chloe'].slice(0,n).entries())t.players[uid]={uid,name:uid,seatIndex:i,stack:100,left:false,flNext:0};
 return t;
};
// The actual commands, authorization and validation run against read-only
// Firestore substitutes. Any attempt to mutate the database fails the probe.
function handlers(){
 const realRequire=createRequire(path.resolve(__dirname,'../cardGames.js'));
 const db={doc:id=>id,runTransaction:fn=>fn({get:async id=>{
  const doc={'clubs/club':{ownerUid:'owner'},'memberships/manager_club':{role:'manager',status:'approved'}}[id];
  return {exists:!!doc,data:()=>doc};
 }})};
 const load=name=>{
  if(name==='firebase-functions/v2/https')return {onCall:(_,fn)=>fn,HttpsError:class extends Error{constructor(code,message){super(message);this.code=code;}}};
  if(name==='firebase-admin/firestore')return {getFirestore:()=>db};
  if(name==='./pokerLedger')return {prepareLedger:()=>assert.fail('No account changes in capability checks')};
  if(name!=='./cardGames'&&name!=='./pokerAuthority')return realRequire(name);
  const m={exports:{}};
  new Function('require','module','exports',fs.readFileSync(realRequire.resolve(name),'utf8'))(load,m,m.exports);
  return m.exports;
 };
 return load('./cardGames');
}
test('OFC variant probe is read-only and requires a club manager',async()=>{
 const {pkCardTableCreate}=handlers();
 const request=uid=>pkCardTableCreate({auth:uid?{uid}:null,data:{type:'ofcVariants',op:'ofcVariants',clubId:'club'}});
 for(const uid of ['owner','manager'])assert.deepEqual(await request(uid),{ofcVariants:2,variants:['classic','joker']});
 await assert.rejects(request('alice'),{code:'permission-denied'});
 await assert.rejects(request(null),{code:'unauthenticated'});
});
test('Only explicit Classic settings remove jokers, preserving the old table default',()=>{
 const {settings}=handlers().__cardInternals;
 for(const [opts,variant] of [[{},'joker'],[{variant:'classic',jokers:false},'classic'],[{jokers:true},'joker'],[{variant:'joker'},'joker'],[{jokers:false},'classic']]){
  const s=settings('ofc',opts),t=makeTable(s);
  assert.equal(s.variant,variant);assert.equal(s.jokers,variant==='joker');
  C.begin(t,1);
  const cards=t.deck.concat(t.players.alice.pending);
  assert.equal(cards.length,variant==='joker'?54:52);
  assert.equal(cards.filter(c=>c.v===0).length,variant==='joker'?2:0);
  const pub=C.publish(t);
  assert.equal(pub.settings.jokers,s.jokers);assert.equal(L.project(pub).settings.variant,variant);
  assert.equal(L.project(pub).settings.deckSize,cards.length);
 }
 for(const opts of [{jokers:'false'},{variant:'joker',jokers:false},{variant:'classic',jokers:true},{variant:'other'}])
  assert.throws(()=>settings('ofc',opts),{code:'invalid-argument'});
});
function placeFirst(t){
 const player=t.players[t.turnUid],n=player.flC?13:t.street===0?5:2;
 const slots=['top','mid','bot'].flatMap(row=>Array((row==='top'?3:5)-player[row].length).fill(row));
 const staged=Object.fromEntries(player.pending.slice(0,n).map((card,i)=>[card.id,slots[i]]));
 const discards=player.pending.slice(n);
 C.ofcAction(t,t.turnUid,staged,1000+t.seq);t.seq++;
 return discards;
}
function verifyPrivate(t,expected){
 const pub=C.publish(t);
 const confidential=[pub,L.project(pub),V.privilegedPlayers(t.players)];
 for(const [uid,discarded] of Object.entries(expected)){
  const personal=C.personal(t,uid);
  assert.equal(personal.handN,t.handN);assert.equal(personal.seq,t.seq);
  assert.deepEqual(personal.disc,discarded);
  assert.deepEqual(pub.players[uid].disc,[]);
  assert.deepEqual(V.privilegedPlayers(t.players)[uid].disc,[]);
  const other=Object.keys(expected).find(k=>k!==uid);
  for(const c of discarded){
   for(const view of [...confidential,C.personal(t,other),C.botView(t,other)]){
    assert.ok(!JSON.stringify(view).includes('"id":"'+c.id+'"'),'discard appeared outside the owner view');
   }
  }
 }
 assert.ok(!('disc'in C.personal(t,'spectator')));
}
for(const jokers of [false,true]){
 test('Discard history is owner-only through showdown and resets on the next '+(jokers?'Joker':'Classic')+' deal',()=>{
  const t=makeTable({jokers},3),expected={alice:[],bob:[],chloe:[]};
  C.begin(t,1);
  while(t.status==='playing'){
   const uid=t.turnUid;
   expected[uid].push(...placeFirst(t));
   verifyPrivate(t,expected);
  }
  assert.equal(t.status,'showdown');
  assert.equal(expected.alice.length,4);
  const id=t.handN;
  C.begin(t,5000);
  assert.equal(t.handN,id+1);verifyPrivate(t,{alice:[],bob:[],chloe:[]});
 });
}
test('Fantasyland keeps all 1–3 discards private, including a joker, and clears on departure',()=>{
 for(const count of [14,15,16]){
  const t=makeTable({jokers:true});
  t.players.alice.flNext=count;
  C.begin(t,1);
  const cards=t.players.alice.pending;
  const deckIndex=t.deck.findIndex(c=>c.id==='oj1');
  if(deckIndex!==-1)[cards[13],t.deck[deckIndex]]=[t.deck[deckIndex],cards[13]];
  else{
   const i=cards.findIndex(c=>c.id==='oj1');[cards[13],cards[i]]=[cards[i],cards[13]];
  }
  const dropped=placeFirst(t);assert.equal(dropped.length,count-13);
  assert.equal(dropped[0].id,'oj1');verifyPrivate(t,{alice:dropped,bob:[]});
  C.leave(t,'alice',5000);
  assert.ok(!('disc' in C.personal(t,'alice')));
 }
});
const row=(...v)=>v.map((rank,i)=>({id:'id'+i,suit:['♠','♥','♦','♣','♥'][i],v:rank}));
const legal=top=>({top,mid:row(6,7,8,9,10),bot:row(12,12,12,13,13)});
test('Rainbow requires a legal QQ+ or three of a kind on top, independently of Fantasyland retention',()=>{
 for(const v of [2,11,12,13,14]){
  const pair=C.ofcBoard({...legal(row(v,v,5)),flC:14});
  assert.equal(pair.rainbow,v>=12);assert.equal(pair.flNext,0);
  assert.equal(C.ofcBoard(legal(row(v,v,v))).rainbow,true);
 }
 assert.equal(C.ofcBoard(legal(row(14,13,12))).rainbow,false);
 const foul=C.ofcBoard({...legal(row(12,12,5)),mid:row(2,3,7,9,10)});
 assert.equal(foul.foul,true);assert.equal(foul.rainbow,false);
});
test('Published showdown shows only resolved board jokers and the validated Rainbow flag',()=>{
 const t=makeTable({jokers:true});
 C.begin(t,1);
 const wild={id:'oj1',v:0,suit:'🃏'};
 Object.assign(t.players.alice,legal([...row(12,5),wild]));
 Object.assign(t.players.bob,legal(row(11,11,4)));
 C.ofcSettle(t,2000);
 const a=t.lastResults.rows.find(p=>p.uid==='alice');
 assert.equal(a.rainbow,true);assert.equal(a.resolved.oj1.v,12);
 a.resolved.oj1.privateMarker='redacted';a.resolved.discard={id:'private-card',v:2,suit:'♣'};
 const pub=C.publish(t).lastResults.rows.find(p=>p.uid==='alice');
 assert.equal(pub.rainbow,true);assert.equal(pub.resolved.oj1.v,12);
 assert.deepEqual(Object.keys(pub.resolved),['oj1']);assert.ok(!('privateMarker'in pub.resolved.oj1));
});
