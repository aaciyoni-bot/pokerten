const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(process.argv[2],'utf8'),i=src.indexOf('function addCents('),j=src.indexOf('const summaryDate',i);
const workbook={gameColumns:[{key:'nlhNet'}],cardNet:()=>({nlhNet:0,fiveOResult:0,tournamentNet:0}),residual:r=>r.originalResult??r.result};
const ctx={global:{ClubculationWorkbook:workbook}};
const agency=src.match(/function reportAgency\(data\)\{[\s\S]*?\n\}/)[0];
workbook.reportAgency=vm.runInNewContext('('+agency+')',ctx);
const {summaryModel,casinoReportParts,bulkParts,exclusionEdit}=vm.runInNewContext(src.slice(i,j)+'\n({summaryModel,casinoReportParts,bulkParts,exclusionEdit})',ctx);
const terms=new Map([['a',{agentType:'rake',agentPct:70}],['z',{agentType:'rake',agentPct:0}]]);
const players=[{uid:'d',name:'Direct',result:-20000,rake:12345},{uid:'p',agentUid:'a',name:'Assigned',result:2500,rake:10000},{uid:'z1',agentUid:'z',name:'Zero Share',result:3000,rake:500}];
const data={role:'owner',legacy:true,cycle:{id:'current',status:'open'},legacyReport:{players,agents:[{uid:'a',commission:7000},{uid:'z',commission:0}],ownerUid:'owner'}};
for(const opts of [{},{dateRange:{fromAt:100,toAt:200}},{cycle:{id:'previous',status:'closed'}},{cycle:{id:'all',status:'open'}}]){
 const m=summaryModel({...data,...opts},'owner','',terms),get=id=>m.rows.find(r=>r.id===id);
 assert.equal(get('d').rake,12345);assert.equal(get('d').cashRake,12345);assert.equal(get('p').cashRake,7000);assert.equal(get('p').rake,10000);assert.equal(get('z1').cashRake,0);assert.equal(get('z1').rake,500);
 assert.equal(m.cashTotal,19345);assert.equal(m.net,-14500);
 const direct=summaryModel({...data,...opts},'owner','club',terms);assert.equal(direct.cashRate,100);assert.equal(direct.cashTotal,12345);
 const agent=summaryModel({...data,...opts,role:'agent'},'a','',terms);assert.equal(agent.rows.length,1);assert.equal(agent.cashTotal,7000);
}
const bad=summaryModel({...data,legacyReport:{...data.legacyReport,players:[{...players[0],rake:null}]}},'owner','',terms);
assert.equal(bad.rows[0].rake,null);assert.equal(bad.rows[0].cashRake,null);
const journal={role:'owner',legacy:false,cycle:{id:'current',status:'open'},agents:[{agentId:'a',gross:7000}],details:[
 {playerId:'d',agentId:'club',totals:{result:-20000,rake:12345}},{playerId:'d',agentId:'a',totals:{result:2500,rake:10000}}
]};
const mixed=summaryModel(journal,'owner','',terms);assert.equal(mixed.rows[0].rake,22345);assert.equal(mixed.cashTotal,19345);assert.equal(bulkParts(mixed.rows,[],new Set(['d'])).length,2);
const saved=new Map([[JSON.stringify(['club','d']),{revision:1,edit:{cashBps:5000,tournamentBps:null,discount:100,excluded:false}}]]);
const m=summaryModel(data,'owner','',terms,saved);
const d=m.rows.find(r=>r.id==='d');
assert.equal(d.cashRake,6173);assert.equal(d.rake,12345);assert.equal(d.result,-19900);
const book={owner:true,book:{rows:new Map([['d',{uid:'d',name:'Direct'}],['c',{uid:'c',name:'Casino only'}]])}};
let extra=casinoReportParts(book,m.rows,m.excluded,'',saved);assert.equal(extra.visible.length,1);assert.equal(extra.visible[0].id,'c');
const list=bulkParts(m.rows,extra.visible,new Set(['d','c']));assert.equal(list.length,2);
for(const p of list)saved.set(JSON.stringify([p.agentId,p.id]),{revision:2,edit:exclusionEdit(p,true)});
assert.equal(saved.get(JSON.stringify(['club','d'])).edit.discount,100);assert.equal(saved.get(JSON.stringify(['club','d'])).edit.cashBps,5000);
const after=summaryModel(data,'owner','',terms,saved);assert.equal(after.rows.some(r=>r.id==='d'),false);assert.equal(after.net,5500);
extra=casinoReportParts(book,after.rows,after.excluded,'',saved);assert.equal(extra.visible.length,0);assert.equal(extra.excluded.length,1);
assert.equal(casinoReportParts(book,after.rows,after.excluded,'a',saved).visible.length,0);assert.equal(casinoReportParts({...book,owner:false},after.rows,after.excluded,'',saved).excluded.length,0);
const p=extra.excluded[0];saved.set(JSON.stringify([p.agentId,p.id]),{revision:3,edit:exclusionEdit(p,false)});
assert.equal(casinoReportParts(book,after.rows,after.excluded,'',saved).visible.length,1);
assert.equal(data.legacyReport.players[0].result,-20000);
console.log('PASS: 4 periods; roles; recorded and allocated rake; direct 100%; zero share; missing rake; historical override; mixed journal segments; exclusions, casino-only, restore, source unchanged');
