const assert = require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const [before,after]=process.argv.slice(2).map(p=>fs.readFileSync(p,'utf8'));
function model(text){
  const start=text.indexOf('function addCents('),end=text.indexOf('const summaryDate',text.indexOf('function agreementRate(',start));
  assert(start>=0 && end>start);
  const agencyStart=text.indexOf('function reportAgency('),agencyEnd=text.indexOf('function reportModel(',agencyStart);
  assert(agencyStart>=0 && agencyEnd>agencyStart);
  // Use actual deployed membership attribution and report model; the other
  // game-category amounts are orthogonal to rake and are zero in this fixture.
  const w={gameColumns:[{key:'nlhNet'}],cardNet:()=>({nlhNet:0,tournamentNet:0,fiveOResult:0}),residual:r=>r.originalResult??r.result};
  const ctx={global:{ClubculationWorkbook:w}};
  const agency=text.slice(agencyStart,agencyEnd).split(/\n\s*function (?!reportAgency)/)[0];
  // Function contains no nested body function in the deployed source.
  const match=agency.match(/function reportAgency\(data\)\{[\s\S]*?\n\}/);
  assert(match,'reportAgency source not recognized');
  w.reportAgency=vm.runInNewContext('('+match[0]+')',ctx);
  return vm.runInNewContext(text.slice(start,end)+'\nsummaryModel',ctx);
}
const old=model(before),next=model(after);
const terms=new Map([['a',{agentType:'rake',agentPct:70}],['z',{agentType:'rake',agentPct:0}]]);
const direct={uid:'d',name:'Direct',result:-20000,rake:12345};
const zero={uid:'zplayer',name:'Zero',agentUid:'z',result:3000,rake:500};
const linked={uid:'p',name:'Agent member',agentUid:'a',result:2500,rake:10000};
const base={role:'owner',legacy:true,cycle:{id:'current',status:'open'},legacyReport:{players:[direct,linked,zero],agents:[{uid:'a',commission:7000},{uid:'z',commission:0}],ownerUid:'owner'}};
const row=(r,id)=>r.rows.find(x=>x.id===id);
assert.equal(row(old(base,'owner','',terms),'d').cashRake,0,'baseline reproduces missing direct rake');
for(const role of ['owner','manager']){
  for(const opts of [{},{dateRange:{fromAt:100,toAt:200}},{cycle:{id:'previous',status:'closed'}},{cycle:{id:'all',status:'open'}}]){
    const data={...base,...opts,role};
    const r=next(data,'owner','',terms);
    assert.equal(row(r,'d').cashRake,12345);
    assert.equal(row(r,'p').cashRake,7000);
    assert.equal(row(r,'zplayer').cashRake,0);
    assert.equal(r.cashTotal,19345);
    assert.equal(r.net,-14500);
    assert.equal(r.total,4845);
    const directOnly=next(data,'owner','club',terms);
    assert.equal(directOnly.rows.length,1);assert.equal(directOnly.cashRate,100);assert.equal(directOnly.cashTotal,12345);
    const agentOnly=next(data,'owner','a',terms);
    assert.equal(agentOnly.rows.length,1);assert.equal(agentOnly.cashTotal,7000);
    const agent=next({...data,role:'agent'},'a','',terms);
    assert.equal(agent.rows.length,1);assert.equal(agent.cashTotal,7000);
  }
}
const directOnly={...base,legacyReport:{...base.legacyReport,players:[{...direct,rake:null}]}};
assert.equal(next(directOnly,'owner','club',new Map()).cashTotal,null);
assert.equal(next({...directOnly,legacyReport:{...directOnly.legacyReport,players:[{...direct,rake:0}]}},'owner','club',new Map()).cashTotal,0);
const journal={role:'owner',legacy:false,cycle:{id:'current',status:'open'},details:[
 {playerId:'d',playerName:'Direct',agentId:'club',totals:{result:-20000,rake:12345}},
 {playerId:'d',playerName:'Direct',agentId:'a',totals:{result:2500,rake:10000}},
],agents:[{agentId:'a',gross:7000}]};
assert.equal(next(journal,'owner','',terms).cashTotal,19345);
assert.equal(next(journal,'owner','club',terms).cashTotal,12345);
assert.equal(next(journal,'owner','a',terms).cashTotal,7000);
const edited=next(base,'owner','club',terms,new Map([[JSON.stringify(['club','d']),{edit:{cashBps:5000}}]]));
assert.equal(edited.cashTotal,6173,'explicit historical edit remains honored');
console.log('PASS: original defect reproduced; 8 role/period combinations, direct/agent/all filters, exact cents, zero/missing, mixed journal assignments, explicit row edit; existing agent rates and net preserved.');
