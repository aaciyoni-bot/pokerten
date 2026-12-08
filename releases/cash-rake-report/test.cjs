'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {games,commissions,archive}=require('./eligibleRake');
const {inPeriod}=require('../../functions/settlementPeriod');
test('keep player results and cash rake, exclude only tagged tournament rake from settlement',()=>{
  const rows=[{tableId:'cash',rake:22.77,result:-100},{tableId:'tournament:event_x',rake:200,result:-200},{kind:'tournament',rake:600,result:500},{game:'tournament',rake:9,result:15},{tableId:'cash',rake:200,result:-200}];
  assert.deepEqual(games(rows,true).map(r=>r.rake),[22.77,0,0,0,200]);
  assert.deepEqual(games(rows,true).map(r=>r.result),rows.map(r=>r.result));
  assert.equal(games(rows,false),rows);assert.deepEqual(commissions(rows,true),[rows[0],rows[4]]);
  assert.equal(rows[1].rake,200);
});
test('archived projections preserve snapshot results, membership, balances and original records',()=>{
  const s={asOf:30,ownerUid:'owner',players:[{uid:'p',agentUid:'agent',rake:12000,result:-60000}],agents:[{uid:'agent',rake:12000,result:-60000,commission:4000,toClub:56000}],club:{rake:12000,commission:4000,toClub:56000}};
  const tour={tableId:'tournament:e',at:20,uid:'p',rake:100};
  const view=archive(s,[tour,{...tour,at:40},{...tour,rakeSource:'bot'}],[{...tour,agentUid:'agent',amount:30}],{startAt:10,endAt:30},inPeriod);
  assert.equal(view.players[0].rake,2000);assert.equal(view.players[0].result,-60000);
  assert.deepEqual(view.club,{rake:2000,commission:1000,toClub:59000});
  assert.equal(view.agents[0].toClub,59000);assert.equal(s.club.rake,12000);
});
