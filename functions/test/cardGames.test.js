'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module'),{Readable}=require('node:stream');
const {identities}=require('../../tests/god-session-fixture.cjs');
const {Firestore}=require('firebase-admin/firestore');
const realRequire=createRequire(path.join(__dirname,'../cardGames.js')),stamp={seconds:'1',nanos:0},clone=x=>JSON.parse(JSON.stringify(x));
function fixture(seed=20261027){
 // Reproducible deals keep this ledger integration check independent of entropy.
 // The core suite separately exercises broad randomized game simulations.
 let rng=seed>>>0;
 const randomInt=(min,max)=>{if(max===undefined){max=min;min=0;}rng=(Math.imul(rng,1664525)+1013904223)>>>0;return min+Math.floor(rng/4294967296*(max-min));};
 const db=new Firestore({projectId:'demo-pokerten-card-games'}),records=new Map([['clubs/club',{ownerUid:'owner',rakePct:6}],...['owner','alice','bob','outsider'].flatMap(uid=>[['users/'+uid,{username:uid}],['memberships/'+uid+'_club',{uid,clubId:'club',username:uid,status:uid==='outsider'?'pending':'approved',role:uid==='owner'?'club_owner':'player',balance:1000}]])]);
 const proto=(p,v)=>({name:db.formattedName+'/documents/'+p,fields:db._serializer.encodeFields(v),createTime:stamp,updateTime:stamp});
 db.initializeIfNeeded=async()=>{};
 db.requestStream=async(method,bidi,request)=>{
  if(method==='batchGetDocuments')return Readable.from(request.documents.map(name=>{const p=name.split('/documents/')[1];return{...(records.has(p)?{found:proto(p,records.get(p))}:{missing:name}),readTime:stamp,transaction:Buffer.from('cards')};}),{objectMode:true});
  assert.equal(method,'runQuery');const parent=request.parent.split('/documents')[1]||'',collection=request.structuredQuery.from[0].collectionId,prefix=(parent?parent.slice(1)+'/':'')+collection+'/';
  return Readable.from([...records].filter(([p])=>p.startsWith(prefix)&&!p.slice(prefix.length).includes('/')).map(([p,v])=>({document:proto(p,v),readTime:stamp,transaction:Buffer.from('cards')})),{objectMode:true});
 };
 db.request=async(method,request)=>{
  if(method==='rollback')return{};assert.equal(method,'commit');const pending=new Map([...records].map(([p,v])=>[p,clone(v)]));
  for(const w of request.writes){if(w.delete){pending.delete(w.delete.split('/documents/')[1]);continue;}assert.ok(w.update);const p=w.update.name.split('/documents/')[1],value=Object.fromEntries(Object.entries(w.update.fields||{}).map(([k,v])=>[k,db._serializer.decodeValue(v)]));
   if(w.currentDocument?.exists===true)assert.ok(pending.has(p));if(w.currentDocument?.exists===false)assert.equal(pending.has(p),false);
   if(w.updateMask){const target=pending.get(p)||{};for(const field of w.updateMask.fieldPaths){const keys=field.split('.').map(k=>k.replace(/^`|`$/g,''));let dest=target,src=value;for(const key of keys.slice(0,-1)){dest=dest[key]??={};src=src?.[key];}const key=keys.at(-1);if(src&&Object.hasOwn(src,key))dest[key]=src[key];else delete dest[key];}pending.set(p,target);}else pending.set(p,value);
  }
  records.clear();for(const [p,v]of pending)records.set(p,v);return{commitTime:stamp,writeResults:request.writes.map(()=>({updateTime:stamp}))};
 };
 const modules=new Map();function local(name){if(name==='node:crypto'||name==='crypto')return{...realRequire(name),randomInt};if(name==='firebase-admin/firestore')return{...realRequire(name),getFirestore:()=>db};if(!name.startsWith('./'))return realRequire(name);const file=realRequire.resolve(name);if(modules.has(file))return modules.get(file).exports;const m={exports:{}};modules.set(file,m);new Function('require','module','exports','__dirname',fs.readFileSync(file,'utf8'))(local,m,m.exports,path.dirname(file));return m.exports;}
 const mod=local('./cardGames');let counter=0;const auth=uid=>({uid,token:{email:uid==='owner'?identities.observer:uid+'@example.test',email_verified:true}});
 const run=(name,data,actor='owner')=>{
  const handler=mod[name]||local('./pokerAccess')[name]||local('./pokerEngine')[name];
  return handler.run({auth:typeof actor==='string'?auth(actor):actor,data:{requestId:'card_request_'+String(++counter).padStart(8,'0'),...data}});
 };
 return{db,records,run,mod,core:local('./cardGamesCore'),bots:local('./cardGameBots'),balance:uid=>records.get('memberships/'+uid+'_club').balance,engine:id=>records.get('tables/'+id+'/priv/_engine'),pub:id=>records.get('tables/'+id),all:()=>clone([...records])};
}
test('Real Firestore transactions: create/join/start/play/cash-out both games with funded bots and duplicate protection',async()=>{
 for(const seed of [1,7,42,20261027])for(const type of ['durak','ofc']){
  const f=fixture(seed);
  if(seed===1){
   f.records.set('settlementClubs/club',{currentCycleId:'night'});
   f.records.set('settlementClubs/club/cycles/night',{id:'night',status:'open'});
  }
  const created=await f.run('pkCardTableCreate',{clubId:'club',type,settings:{maxPlayers:3,buyIn:100,tableName:'Thursday night'}}),id=created.tableId,command=(op,data={},uid='owner')=>f.run('pkCardGame',{tableId:id,op,...data},uid);
  assert.equal(f.balance('owner'),1000,'Opening alone never debits balance');assert.equal(f.pub(id).authorityVersion,2);assert.equal(f.pub(id).cardGameVersion,1);
  const joinId='same_join_request_000000';await command('join',{requestId:joinId},'alice');await command('join',{requestId:joinId},'alice');assert.equal(f.balance('alice'),type==='ofc'?900:1000);
  await command('join',{},'bob');await command('addbot');const bot=Object.values(f.engine(id).players).find(p=>p.isBot);assert.ok(bot);assert.equal(bot.fundingUid,'owner');
  await command('start');assert.equal(f.balance('alice'),900);assert.equal(f.balance('bob'),900);assert.equal(f.balance('owner'),900,'Bot chips are debited from its sponsor once');
  let turns=0,humanTimeouts=0,humanMoves=0,botTicks=0;
  while(f.engine(id).status==='playing'&&turns++<3000){
   const t=f.engine(id),actor=t.players[t.turnUid];
   if(type==='durak'&&!actor.isBot&&humanTimeouts>0){
    // Human timeout deliberately takes rather than defends. Two disconnected
    // humans can exchange the same cards forever after their bot finishes.
    // Exercise that timeout once, then send legal, authenticated human moves
    // using only that player's public view and own private hand.
    const move=f.bots.durakMove(f.core.botView(t,t.turnUid));
    await command(move.op,{...move,seq:t.seq},t.turnUid);humanMoves++;
   }else{
    t.turnStartedAt=0;f.records.get('tables/'+id).turnStartedAt=0;
    await command('tick');
    if(actor.isBot)botTicks++;else humanTimeouts++;
   }
  }
  if(type==='durak'){assert.ok(humanTimeouts>0);assert.ok(humanMoves>0);assert.ok(botTicks>0);}
  assert.equal(f.engine(id).status,'showdown');assert.ok(f.pub(id).lastResults);const settled=clone(f.all());await command('tick');
  if(seed===1){
   const sessions=[...f.records].filter(([path])=>path.startsWith('settlementClubs/club/sessions/')).map(([,v])=>v);
   assert.equal(sessions.length,2);
   assert.ok(sessions.every(row=>row.tableId===id&&row.tableName==='Thursday night'&&row.gameType===type&&row.hands===1));
  }
  const wealth=()=>['owner','alice','bob'].reduce((n,u)=>n+f.balance(u),0)+Object.values(f.engine(id).players).reduce((n,p)=>n+(type==='ofc'?p.stack:0),0);
  assert.ok(Math.abs(wealth()-3000)<.001,'Wallets, stacks and rake allocation conserve all chips');
  assert.equal(f.balance('outsider'),1000);
  const logs=[...f.records].filter(([p])=>p.startsWith('gameLog/')).map(([,v])=>v);assert.ok(logs.length);assert.ok(logs.every(e=>e.game===type));
  await command('leave',{},'alice');await command('leave',{},'bob');const closingId='close_once_request_000';await command('delete',{requestId:closingId});await command('delete',{requestId:closingId});
  assert.equal(f.records.has('tables/'+id),false);assert.ok(Math.abs(['owner','alice','bob'].reduce((n,u)=>n+f.balance(u),0)-3000)<.001,'Cash-out returns stacks only once');
  assert.equal([...f.records.keys()].filter(p=>p.startsWith('tables/'+id+'/priv/')).length,0);
 }
});
test('Unauthorized creation, outside membership, stale/forged moves and unfunded joins are atomic failures',async()=>{
 const f=fixture();await assert.rejects(f.run('pkCardTableCreate',{clubId:'club',type:'durak'},'alice'),e=>e.code==='permission-denied');
 const {tableId:id}=await f.run('pkCardTableCreate',{clubId:'club',type:'ofc'});
 const before=f.all();await assert.rejects(f.run('pkCardGame',{tableId:id,op:'join'},'outsider'),e=>e.code==='permission-denied');assert.deepEqual(f.all(),before);
 f.records.get('memberships/alice_club').balance=0;const low=f.all();await assert.rejects(f.run('pkCardGame',{tableId:id,op:'join'},'alice'),/Insufficient/);assert.deepEqual(f.all(),low);
 await f.run('pkCardGame',{tableId:id,op:'join'});await f.run('pkCardGame',{tableId:id,op:'join'},'bob');await f.run('pkCardGame',{tableId:id,op:'start'});
 const playing=f.all();await assert.rejects(f.run('pkCardGame',{tableId:id,op:'confirm',seq:-1,stage:{}},'owner'),/turn changed/i);assert.deepEqual(f.all(),playing);
 await assert.rejects(f.run('pkCardPeek',{tableId:id,seq:f.pub(id).seq},'alice'),e=>e.code==='permission-denied');
 await assert.rejects(f.run('pkCardGame',{tableId:id,op:'confirm',seq:f.pub(id).seq,stage:{x:'top'}},'bob'),/turn/i);assert.deepEqual(f.all(),playing);
});
test('OFC report counts each completed hand once while stacks remain seated',()=>{
 const {buildAccounting}=require('../pokerAccounting');const member={uid:'a',status:'approved',balance:900};
 const t={cardGameVersion:1,type:'ofc',players:{a:{uid:'a',stack:120,buyTotal:100}}};
 const r=buildAccounting([member],[{uid:'a',profit:20,at:100}],[t],{now:101});assert.equal(r.players.a.totalResult,20);assert.equal(r.players.a.chips,1020);
});

test('A manual placement is applied once and cannot be replayed against a later turn',async()=>{
 const f=fixture(),{tableId:id}=await f.run('pkCardTableCreate',{clubId:'club',type:'ofc'});
 await f.run('pkCardGame',{tableId:id,op:'join'});await f.run('pkCardGame',{tableId:id,op:'join'},'alice');await f.run('pkCardGame',{tableId:id,op:'start'});
 const t=f.engine(id),request={tableId:id,op:'confirm',requestId:'manual_placement_0001',seq:t.seq,stage:Object.fromEntries(t.players.owner.pending.map(c=>[c.id,'bot']))};
 await f.run('pkCardGame',request);const after=f.all();await f.run('pkCardGame',request);assert.deepEqual(f.all(),after);assert.equal(f.engine(id).players.owner.bot.length,5);
 await assert.rejects(f.run('pkCardGame',{...request,requestId:'manual_placement_0002'}),/turn changed/i);assert.deepEqual(f.all(),after);
});

test('GOD sees an atomic private snapshot in both games; ordinary, unverified and stale requests fail',async()=>{
 for(const email of [identities.observer,identities.supervisors[1]])for(const type of ['durak','ofc']){
  const f=fixture(),{tableId:id}=await f.run('pkCardTableCreate',{clubId:'club',type});
  await f.run('pkCardGame',{tableId:id,op:'join'});await f.run('pkCardGame',{tableId:id,op:'join'},'alice');await f.run('pkCardGame',{tableId:id,op:'start'});
  const t=f.engine(id),auth={uid:email===identities.supervisors[1]?'tomer':'owner',token:{email,email_verified:true}},data={tableId:id,seq:t.seq};
  const peek=await f.mod.pkCardPeek.run({auth,data});assert.equal(peek.seq,t.seq);assert.deepEqual(peek.deck,t.deck);assert.deepEqual(peek.players,t.players);assert.deepEqual(f.pub(id).deck,[]);
  await assert.rejects(f.mod.pkCardPeek.run({auth:{...auth,token:{...auth.token,email_verified:false}},data}),e=>e.code==='permission-denied');
  await assert.rejects(f.mod.pkCardPeek.run({auth,data:{...data,seq:t.seq-1}}),/turn changed/i);
  await assert.rejects(f.run('pkCardPeek',data,'alice'),e=>e.code==='permission-denied');
 }
});


test('Durak/OFC heartbeat updates chosen appearance in public and private seats without changing cards or chips',async()=>{
 for(const type of ['durak','ofc']){
  const f=fixture(),{tableId:id}=await f.run('pkCardTableCreate',{clubId:'club',type});
  f.records.get('users/alice').avatarSeed='av3d::cat';await f.run('pkCardGame',{tableId:id,op:'join'},'alice');
  assert.equal(f.pub(id).players.alice.avatarSeed,'av3d::cat');
  const before=clone(f.engine(id).players.alice),balance=f.balance('alice');
  Object.assign(f.records.get('users/alice'),{avatarSeed:'av3d::astronaut',photo:''});
  await f.run('pkCardGame',{tableId:id,op:'heartbeat',avatarSeed:'av3d::pig'},'alice');
  const next=f.engine(id).players.alice;
  assert.equal(next.avatarSeed,'av3d::astronaut');assert.equal(f.pub(id).players.alice.avatarSeed,next.avatarSeed);
  assert.deepEqual({...next,avatarSeed:before.avatarSeed,photo:before.photo,lastSeen:before.lastSeen,stayAt:before.stayAt},{...before,stayAt:before.stayAt});
  assert.equal(f.balance('alice'),balance);
 }
});

async function ofcFixture(maxPlayers){
 const f=fixture(),{tableId:id}=await f.run('pkCardTableCreate',{clubId:'club',type:'ofc',settings:{maxPlayers,buyIn:100}});
 const game=(op,uid,params={})=>f.run('pkCardGame',{tableId:id,op,...params},uid);
 return {...f,id,game,table:()=>f.engine(id),drive:()=>f.mod.__cardInternals.tickTable(f.db,id)};
}

test('OFC automatically deals the second funded seat once, including after reconnects and older Start requests',async()=>{
 const f=await ofcFixture(2);
 await f.game('join','alice');await f.game('wait','owner');await f.game('tick','owner');await f.drive();
 assert.equal(f.table().status,'setup');assert.equal(f.table().handN,0);assert.equal(f.balance('owner'),1000);
 // A failed debit for the final seat must roll back both the seat and the deal.
 f.records.get('memberships/bob_club').balance=20;
 await assert.rejects(f.game('join','bob'),/Insufficient/);assert.equal(f.table().handN,0);assert.deepEqual(Object.keys(f.table().players),['alice']);
 f.records.get('memberships/bob_club').balance=1000;
 const req={requestId:'final_seat_request_001'};await f.game('join','bob',req);
 const first=clone(f.table());assert.equal(first.handN,1);assert.equal(first.status,'playing');assert.equal(first.players.alice.pending.length,5);
 assert.equal(f.pub(f.id).players.alice.pending.every(c=>c.hidden===true),true);
 await f.game('join','bob',req);await f.game('join','bob');await f.game('start','alice');await f.drive();await f.game('tick','owner');
 assert.deepEqual(f.table(),first);assert.equal(f.balance('alice'),900);assert.equal(f.balance('bob'),900);assert.equal(f.balance('owner'),1000);
});

test('OFC three-seat grace admits a third seat, cancels after a departure, and recovers waiting legacy state server-side',async ctx=>{
 let now=Date.now();ctx.mock.method(Date,'now',()=>now);
 const f=await ofcFixture(3);await f.game('join','alice');await f.game('join','bob');
 assert.equal(f.table().autoStartAt,now+3000);assert.equal(f.pub(f.id).autoStartAt,now+3000);
 now+=2999;await f.drive();assert.equal(f.table().status,'setup');await f.game('leave','bob');assert.equal(f.balance('bob'),1000);assert.equal(f.table().autoStartAt,undefined);
 now+=10000;await f.drive();assert.equal(f.table().handN,0);await f.game('join','bob');assert.equal(f.table().autoStartAt,now+3000);
 await f.game('join','owner');assert.equal(f.table().handN,1);assert.equal(f.table().autoStartAt,undefined);assert.equal(Object.values(f.table().players).filter(p=>p.inHand).length,3);
 const old=await ofcFixture(3);await old.game('join','alice');await old.game('join','bob');
 delete old.table().autoStartAt;delete old.pub(old.id).autoStartAt;
 await old.drive();assert.equal(old.table().autoStartAt,now+3000);now+=3000;
 await old.drive();assert.equal(old.table().handN,1);await old.drive();assert.equal(old.table().handN,1);assert.equal(old.balance('alice'),900);assert.equal(old.balance('bob'),900);
});

test('OFC result review keeps boards visible and preserves Fantasyland, buy-ins and settlement records on the next deal',async ctx=>{
 let now=Date.now();ctx.mock.method(Date,'now',()=>now);
 const f=await ofcFixture(2);await f.game('join','alice');await f.game('join','bob');
 for(let i=0;f.table().status==='playing'&&i<20;i++){now+=45000;await f.drive();}
 assert.equal(f.table().status,'showdown');const settlement=clone(f.pub(f.id).lastResults);
 const stacks=Object.values(f.table().players).map(p=>p.stack),logs=clone([...f.records].filter(([key])=>key.startsWith('gameLog/')));
 assert.ok(logs.length>0);f.table().players.alice.flNext=14;
 now+=4999;await f.drive();assert.deepEqual(f.pub(f.id).lastResults,settlement);assert.equal(f.table().handN,1);
 now++;await f.drive();await f.game('tick','owner');assert.equal(f.table().handN,2);assert.equal(f.table().players.alice.flC,14);assert.equal(f.table().players.alice.pending.length,14);
 assert.deepEqual(Object.values(f.table().players).map(p=>p.stack),stacks);assert.deepEqual([...f.records].filter(([key])=>key.startsWith('gameLog/')),logs);
});

test('OFC delays new hands for closing clubs, unfunded or departed seats and processes queued closures before dealing',async ctx=>{
 let now=Date.now();ctx.mock.method(Date,'now',()=>now);
 const f=await ofcFixture(3);await f.game('join','alice');await f.game('join','bob');now+=3000;
 f.records.get('clubs/club').archived=true;await f.drive();assert.equal(f.table().handN,0);delete f.records.get('clubs/club').archived;
 f.records.get('clubs/club').settlementClosing={status:'closing'};await f.drive();assert.equal(f.table().handN,0);delete f.records.get('clubs/club').settlementClosing;
 f.pub(f.id).tournamentId='scheduled';await f.drive();assert.equal(f.table().handN,0);delete f.pub(f.id).tournamentId;
 f.table().players.bob.stack=0;await f.drive();assert.equal(f.table().autoStartAt,undefined);assert.equal(f.table().handN,0);
 await f.game('topup','bob',{amount:5});assert.equal(f.table().autoStartAt,now+3000);assert.equal(f.balance('bob'),895);
 await f.game('leave','alice');assert.equal(f.table().autoStartAt,undefined);assert.equal(f.balance('alice'),1000);
 await f.game('join','owner');now+=3000;f.pub(f.id).closeRequested={by:'owner',at:now};await f.drive();
 assert.equal(f.pub(f.id),undefined);assert.equal(f.balance('owner'),1000);assert.equal(f.balance('bob'),900);
});

test('A third seat racing the opening deadline rechecks the winner of the Firestore transaction before charging',async ctx=>{
 let now=Date.now();ctx.mock.method(Date,'now',()=>now);
 const f=await ofcFixture(3);await f.game('join','alice');await f.game('join','bob');now+=3000;
 // The driver wins the conflict after the last join reads the old waiting state.
 // The Firestore SDK retries the join from the newly committed two-player hand.
 const request=f.db.request;let conflict=false;
 f.db.request=async(method,args)=>{
  if(!conflict&&method==='commit'&&args.writes.some(w=>w.update?.name.endsWith('/memberships/owner_club'))){
   conflict=true;await f.drive();throw Object.assign(new Error('Concurrent table commit'),{code:10});
  }
  return request(method,args);
 };
 await assert.rejects(f.game('join','owner'),/current hand/);assert.equal(conflict,true);
 assert.equal(f.table().handN,1);assert.deepEqual(Object.keys(f.table().players).sort(),['alice','bob']);assert.equal(f.balance('owner'),1000);
 assert.equal(f.balance('alice'),900);assert.equal(f.balance('bob'),900);
});

test('A player can cash out during OFC result review and the remaining seat waits for a funded replacement',async ctx=>{
 let now=Date.now();ctx.mock.method(Date,'now',()=>now);
 const f=await ofcFixture(2);await f.game('join','alice');await f.game('join','bob');
 for(let i=0;f.table().status==='playing'&&i<20;i++){now+=45000;await f.drive();}
 const refund=f.table().players.bob.stack;assert.equal(f.table().status,'showdown');
 await f.game('leave','bob');assert.equal(f.balance('bob'),900+refund);now+=10000;await f.drive();assert.equal(f.table().handN,1);
 const walletBefore=f.balance('owner');await f.game('join','owner');assert.equal(f.table().handN,2);assert.deepEqual(Object.keys(f.table().players).sort(),['alice','owner']);assert.equal(f.balance('owner'),walletBefore-100);
});

test('Creating named card tables preserves the reviewed rules, opens empty and replays without a second table', async () => {
 for (const type of ['durak','ofc']) {
  const f=fixture();
  const settings={tableName:'  Thursday night  ',buyIn:180.50,maxPlayers:3,rakePercent:0,
    ...(type==='ofc'?{stake:.25}:{deckSize:52,variant:'perevodnoy',bluff:true})};
  const payload={clubId:'club',type,settings,requestId:'same_named_table_0001'};
  const {tableId}=await f.run('pkCardTableCreate',payload);
  const after=f.all();
  assert.equal((await f.run('pkCardTableCreate',payload)).tableId,tableId);
  assert.deepEqual(f.all(),after);
  const t=f.pub(tableId);
  assert.equal(t.settings.tableName,'Thursday night');assert.equal(t.settings.buyIn,180.5);
  assert.equal(t.settings.rakePercent,6, 'Rake is fixed by the club');
  assert.equal(t.settings.maxPlayers,3);assert.equal(t.status,'setup');
  assert.deepEqual(Object.keys(t.players||{}),[]);assert.equal(f.balance('owner'),1000);
  if(type==='ofc')assert.equal(t.settings.stake,.25);
  else {assert.equal(t.settings.deckSize,52);assert.equal(t.settings.variant,'perevodnoy');assert.equal(t.settings.bluffEnabled,true);}
  for(const change of [{tableName:'x'.repeat(61)},{tableName:{}},{buyIn:1.001},type==='ofc'?{stake:181}:{deckSize:48}]) {
   await assert.rejects(f.run('pkCardTableCreate',{clubId:'club',type,settings:{...settings,...change}}),e=>e.code==='invalid-argument');
   assert.deepEqual(f.all(),after);
  }
 }
});

test('Lifecycle markers on the shared table survive ordinary commands and keep tournament and archived tables off the cash timer',async ctx=>{
 let now=Date.now();ctx.mock.method(Date,'now',()=>now);
 const f=await ofcFixture(3);await f.game('join','alice');await f.game('join','bob');now+=3000;
 for(const [field,value] of [['archived',true],['tournamentId','tour'],['tournament',{id:'tour',finished:false}]]){
  f.pub(f.id)[field]=value;await f.game('heartbeat','alice');assert.deepEqual(f.pub(f.id)[field],value);
  await f.drive();assert.equal(f.table().handN,0);delete f.pub(f.id)[field];
 }
 await f.drive();assert.equal(f.table().handN,1);assert.equal(f.table().tournament,undefined);
});

test('The table driver repairs an existing empty-stock Durak snapshot without advancing the clock or writing a new hand',async()=>{
 const f=fixture(),{tableId:id}=await f.run('pkCardTableCreate',{clubId:'club',type:'durak',settings:{maxPlayers:6}});
 for(let i=0;i<6;i++)await f.run('pkCardGame',{tableId:id,op:'addbot'});
 await f.run('pkCardGame',{tableId:id,op:'start'});
 const original=clone(f.engine(id));assert.equal(f.pub(id).trumpCard,null);f.pub(id).trumpCard=clone(original.trumpCard);
 await f.mod.__cardInternals.tickTable(f.db,id);
 assert.equal(f.pub(id).trumpCard,null);assert.deepEqual(f.engine(id),original);assert.equal(f.pub(id).trumpSuit,original.trumpSuit);
});

test('Durak and OFC managed seats require both the private grant and club management',async()=>{
 const {accessSecret}=require('../godIdentity');
 const identity=(uid,email,verified=true)=>({uid,token:{email,email_verified:verified}});
 for(const type of ['durak','ofc']){
  const f=fixture(),{tableId}=await f.run('pkCardTableCreate',{clubId:'club',type});
  assert.ok(f.mod.pkCardGame.__endpoint.secretEnvironmentVariables.some(s=>s.key===accessSecret));
  f.records.get('memberships/bob_club').role='manager';
  const before=f.all();
  for(const op of ['addbot','refillbots']){
   const data={op,tableId};
   for(const actor of ['bob','alice',identity('owner','owner@example.test'),identity('owner',identities.observer,false),identity('alice',identities.observer)])
    await assert.rejects(f.run('pkCardGame',data,actor),{code:'permission-denied'});
   await assert.rejects(f.run('pkCardGame',data,null),{code:'unauthenticated'});
  }
  assert.deepEqual(f.all(),before);
  const manager=identity('bob',identities.observer);
  await f.run('pkCardGame',{tableId,op:'addbot'},manager);
  const seat=Object.values(f.engine(tableId).players)[0];
  assert.ok(seat.isBot);assert.equal(seat.fundingUid,'owner');assert.equal(f.balance('bob'),1000);
  if(type==='ofc'){
   assert.equal(f.balance('owner'),900);seat.stack=0;
   await f.run('pkCardGame',{tableId,op:'refillbots'},manager);assert.equal(f.engine(tableId).players[seat.uid].stack,100);assert.equal(f.balance('owner'),800);
  }else assert.equal(f.balance('owner'),1000);
 }
});

test('Revoking the private grant denies replay of successful seat-management requests before reading a receipt',async()=>{
 const {accessSecret}=require('../godIdentity'),original=process.env[accessSecret];
 const f=await ofcFixture(2),add={requestId:'managed_seat_add_001'},refill={requestId:'managed_seat_refill_001'};
 await f.game('addbot','owner',add);Object.values(f.table().players)[0].stack=0;await f.game('refillbots','owner',refill);
 const after=f.all();
 await f.game('addbot','owner',add);await f.game('refillbots','owner',refill);assert.deepEqual(f.all(),after);
 try{
  process.env[accessSecret]='[]';
  f.db.requestStream=()=>{throw new Error('A revoked identity must be rejected before any Firestore read');};
  for(const [op,request] of [['addbot',add],['refillbots',refill]])await assert.rejects(f.game(op,'owner',request),{code:'permission-denied'});
  assert.deepEqual(f.all(),after);
 }finally{process.env[accessSecret]=original;}
});

test('Poker seat, management, chat and turn controls reject Durak and OFC tables',async()=>{
 for(const type of ['durak','ofc']){
  const f=fixture(),{tableId}=await f.run('pkCardTableCreate',{clubId:'club',type});
  await f.run('pkCardGame',{tableId,op:'addbot'});
  const seat=Object.values(f.engine(tableId).players)[0],before=f.all();
  for(const [route,fields] of [['pkSeat',{op:'topup',botUid:seat.uid,amount:10}],['pkTableManage',{op:'bot-seat',action:'free',targetUid:seat.uid}],
   ['pkBotChat',{targetUid:seat.uid,text:'Hello'}],['pkBotTurn',{targetUid:seat.uid,op:'claim'}]]){
   await assert.rejects(f.run(route,{tableId,...fields}),{code:'failed-precondition'});
  }
  assert.deepEqual(f.all(),before);
 }
});

test('OFC returns to an empty board after the result review with one remaining funded seat',async ctx=>{
 let now=Date.now();ctx.mock.method(Date,'now',()=>now);
 const f=await ofcFixture(2);await f.game('join','alice');await f.game('join','bob');
 while(f.table().status==='playing'){now+=45000;await f.drive();}
 const t=f.table(),result=clone(t.lastResults);t.players.alice.flNext=14;
 await f.game('leave','bob');const stack=f.table().players.alice.stack,bal=f.balance('alice');
 now+=4999;await f.drive();assert.equal(f.table().status,'showdown');
 now++;await f.drive();assert.equal(f.table().status,'setup');assert.deepEqual(f.pub(f.id).lastResults.rows.length,result.rows.length);
 assert.deepEqual(f.pub(f.id).players.alice.top,[]);assert.deepEqual(f.table().players.alice.disc,[]);
 assert.equal(f.table().players.alice.flNext,14);assert.equal(f.balance('alice'),bal);assert.equal(f.table().players.alice.stack,stack);
 await f.game('join','owner');assert.equal(f.table().handN,2);assert.equal(f.table().players.alice.pending.length,14);
});
