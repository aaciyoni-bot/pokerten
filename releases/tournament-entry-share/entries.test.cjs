'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {entryBase,append}=require(process.env.ENTRY_MODULE);
const t={createdAt:100,buyIn:200,reentryBuyIn:120,fee:10,bounty:5,startedAt:300};
const p={registeredAt:500,reentries:2,paid:700};
const log=async()=>({requests:[{scope:'tournament',uid:'p',at:410,result:{tableId:'one'}},{scope:'tournament',uid:'p',at:501,result:{tableId:'two'}}],
  ledger:[{at:150,movements:[{uid:'p',amount:-215}]},{at:200,movements:[{uid:'p',amount:215}]},{at:260,movements:[{uid:'p',amount:-215}]}]});
test('registered buy-ins only, including distinct re-entry price; refunds, bots and free entries',async()=>{
 const read=(t,p,from=100,to=600)=>entryBase(t,p,'p',from,to,log);
 assert.equal(await read(t,p),44000);
 assert.equal(await read(t,p,250,400),20000);
 assert.equal(await read(t,p,400,500),12000);
 assert.equal(await read(t,p,500,601),12000);
 assert.equal(await read(t,p,100,250),0);
 assert.equal(await read({...t,refundedAt:520},p),0);
 assert.equal(await read({...t,status:'cancelled'},p),0);
 assert.equal(await read(t,{...p,isBot:true}),0);
 assert.equal(await read(t,{...p,paid:0}),0);
 assert.equal(await read(t,{...p,paid:90}),null);
 assert.equal(await read({...t,buyIn:0,reentryBuyIn:0},p),0);
 assert.equal(await read(t,{registeredAt:200,paid:215}),20000);
});
test('owner and agent scopes, cash remains separate, report never writes, repeated reads agree',async()=>{
 const docs={memberships:[{uid:'s',role:'agent',agentUid:'other',status:'approved'},{uid:'p',agentUid:'s',status:'approved'},{uid:'other',role:'agent',status:'approved'},{uid:'direct',status:'approved'}],
 tournaments:[{...t,players:Object.fromEntries(['s','p','other','direct','bot_foo'].map(uid=>[uid,{registeredAt:200,paid:215}]))}],
 gameLog:[{uid:'s',at:310,profit:-200,tableId:'tournament:one'},{uid:'s',at:320,profit:100,tableId:'cash'},{uid:'p',at:315,profit:100,tableId:'tournament:one'}]};
 const db={collection(name){return {name,where(){return this;},select(){return this;}};}};
 const tx={get:async q=>({docs:docs[q.name].map(d=>({data:()=>d,id:'one'}))})};
 const view={legacy:true,cycle:{startAt:100,endAt:600},legacyReport:{players:docs.memberships,agents:[{uid:'s'},{uid:'other'}]}};
 const auth={role:'agent',uid:'s',club:{ownerUid:'owner'}},policy={percent:30,startAt:180};
 const get=a=>append(tx,db,'c',a,view,policy);
 const scoped=await get(auth);
 assert.deepEqual(scoped.tournamentSettlement.rows.map(r=>[r.uid,r.share,r.tournamentNet]),[['s',6000,-20000],['p',6000,10000]]);
 assert.deepEqual(await get(auth),scoped);
 assert.deepEqual(await get({...auth,role:'player'}),view);
 const all=(await get({...auth,role:'owner'})).tournamentSettlement.rows;
 assert.equal(all.find(r=>r.uid==='direct').share,0);
 assert.equal(all.reduce((s,r)=>s+r.share,0),18000);
});
