// Offline tests against the actual patched workbook + summary, with authorized report fixtures only.
const assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(process.argv[2],'utf8');
assert(source.startsWith('/* FIVE-O settlement breakdown v1 */'));
const sandbox={window:{TextEncoder,Blob},React:{},Blob,TextEncoder};
vm.runInNewContext(source.replace('global.PokerClubculation = {','global.qa={summaryModel,officeSheets,casinoBooks}; global.PokerClubculation = {'),sandbox);
const {ClubculationWorkbook:{buildReport,cardNet,cardHistory},qa:{summaryModel,officeSheets,casinoBooks},PokerSettlementExcel}=sandbox.window;
const start=Date.UTC(2026,11,1),end=start+86400000,opts={clubId:'club-1',userId:'staff',clubName:'Club',now:end,omitZeroResults:true};
const row=(gameType,result,kind='cash')=>({gameType,result,kind});
const pair=(playerId,agentId,rows,rake=0)=>({playerId,playerName:playerId,agentId,rows,totals:{rake,games:rows.length,hands:rows.length,result:rows.reduce((a,r)=>a+r.result,0)}});
const agents=[{agentId:'A',agentName:'Team A',gross:300,commission:300,toClub:1500},{agentId:'B',agentName:'Team B',gross:210,commission:210,toClub:-100}];
const data={active:true,role:'owner',cycle:{id:'c2',startAt:start,endAt:end,status:'closed'},agents,
 funds:[{uid:'P',name:'P',chips:11000},{uid:'Z',name:'Z',chips:100}],details:[
  pair('P','A',[row('ofc',1255),row('durak',-342),row('poker',80),row('poker',-100,'tournament')],500),
  pair('P','B',[row('ofc',-300),row('durak',50)],350),
  pair('A','B',[row('ofc',-99)]),
  pair('N','A',[row('ofc',500),row('durak',-500)])]};
const byKey=(sheet,r,key)=>r[sheet.columns.findIndex(c=>c.key===key)];
const get=(book,title,name,key)=>{
 const s=book.sheets.find(s=>s.name===title);
 return byKey(s,name?s.rows.find(r=>byKey(s,r,'id')===name):s.totals,key);
};
(async()=>{
 const orig=JSON.stringify(data), x=buildReport(data,opts);
 assert.equal(get(x,'Players','P','ofcNet'),9.55);
 assert.equal(get(x,'Players','P','durakNet'),-2.92);
 assert.equal(get(x,'Players','P','result'),6.43);
 assert.equal(get(x,'Players','P','rake'),8.5);
 assert.equal(get(x,'Players','P','chips'),110);
 assert.equal(get(x,'Players','N','result'),0);
 assert.equal(get(x,'Players','N','ofcNet'),5);
 assert.equal(get(x,'Players',null,'result'),5.44);
 assert.equal(get(x,'Players',null,'ofcNet'),13.56);
 assert.equal(get(x,'Players',null,'durakNet'),-7.92);
 assert.equal(get(x,'Agents','A','ofcNet'),16.56);
 assert.equal(get(x,'Agents','B','ofcNet'),-3);
 assert.equal(get(x,'Team B','P','durakNet'),.5);
 assert.equal(get(x,'Agents',null,'commission'),5.1);
 const sum=summaryModel(data,'staff','',null);
 assert.equal(sum.net,544); assert.equal(sum.rake,510);assert.equal(sum.total,1054);
 assert.equal(sum.rows.find(p=>p.id==='P').durakNet,-292);
 const filtered=summaryModel(data,'staff','B',null);
 assert.equal(filtered.net,-250); assert.equal(filtered.rows.length,1);
 assert.equal(filtered.rows[0].durakNet,50);
 const edits=new Map([[JSON.stringify(['B','P']),{edit:{excluded:true}}]]);
 const adjusted=summaryModel(data,'staff','',null,edits);
 assert.equal(adjusted.rows.find(p=>p.id==='P').ofcNet,1255);
 assert.equal(adjusted.rows.find(p=>p.id==='P').durakNet,-342);
 const casino={owner:true,book:{complete:true,net:2500,rows:new Map([['P',{uid:'P',name:'P',netCents:2500,games:[]}]])}};
 const enriched=casinoBooks.enrich(x,casino);
 assert.equal(get(enriched,'Players','P','casinoNet'),25); assert.equal(get(enriched,'Players','P','result'),6.43);
 const staff=officeSheets(data,{...opts,casino});
 assert.equal(staff.sheets.find(s=>s.name==='Players').columns.some(c=>c.key==='ofcNet'),true);
 assert.equal(JSON.stringify(data),orig);
 const binary=await PokerSettlementExcel.createFile(data,opts).blob.arrayBuffer();
 for(const h of ['Chinese Poker','Durak','FIVE-O'])assert(Buffer.from(binary).includes(Buffer.from(h)));
 assert.equal(cardNet({rows:[row('ofc',10)],totals:{result:9}},false).ofcNet,null);

 // A mixed journal must show each result once. The signed sum already includes all games.
 const mixed=pair('P','A',[row('fiveo',-885),row('ofc',705),row('durak',-305),row('poker',390),row('holdem',95,'tournament')],28);
 mixed.totals.fiveOResult=-885;
 const mixedData={...data,funds:[],details:[mixed]};
 const split=buildReport(mixedData,opts);
 for(const [tab,id] of [['Players','P'],['Players',null],['Agents','A'],['Team A','P'],['Team A',null]]){
  const values=['pokerResult','fiveOResult','ofcNet','durakNet','result','rake'].map(k=>get(split,tab,id,k));
  assert.deepEqual(values,[4.85,-8.85,7.05,-3.05,0,.28]);
 }
 const profile=summaryModel(mixedData,'staff','A',null).rows.find(p=>p.id==='P');
 assert.deepEqual([profile.fiveOResult,profile.ofcNet,profile.durakNet,profile.result],[-885,705,-305,0]);

 const legacy={role:'agent',legacy:true,dateRange:{fromAt:start,toAt:end},cycle:{id:'range',startAt:start,endAt:end,status:'range'},
 legacyReport:{asOf:end-2,players:[{uid:'P',agentUid:'A',name:'P',result:150,rake:10},{uid:'N',agentUid:'A',name:'N',result:0,rake:0}],agents:[{uid:'A',name:'Team A'}]}};
 const rec=(id,game,profit,at=start,uid='P',clubId='club-1')=>({id,game,profit,at,uid,clubId});
 const a=rec('o','ofc',3.75),pages=[
  {records:[a,rec('r','ofc',0),rec('e','durak',99,end),rec('x','ofc',900,start-1)],hasMore:true,nextCursor:'t'},
  {records:[],hasMore:true,nextCursor:'u'},
  {records:[a,rec('d','durak',-2.25),rec('p','poker',50),rec('outsider','ofc',35,start,'Q'),rec('other','durak',99,start,'P','club-2'),rec('future','ofc',500,end-1)],hasMore:false}];
 const read=async(name,args)=>{assert.equal(name,'pkClubDirectory');assert.equal(args.reportSection,'gameLog');return pages.shift()};
 const scoped=await cardHistory(legacy,opts.clubId,read,()=>true);
 const r=buildReport(scoped,{...opts,userId:'A'});
 assert.equal(get(r,'Players','P','ofcNet'),3.75);assert.equal(get(r,'Players','P','durakNet'),-2.25);
 assert.equal(get(r,'Players','P','result'),1.50);assert.equal(get(r,'Players',null,'result'),1.50);
 assert.equal(get(r,'Players',null,'ofcNet'),3.75);assert.equal(get(r,'Players',null,'durakNet'),-2.25);
 const oldMixed={...legacy,legacyReport:{...legacy.legacyReport,players:[{...legacy.legacyReport.players[0],result:550,fiveOResult:385}]}};
 const period=await cardHistory(oldMixed,opts.clubId,async()=>({records:[a,rec('d','durak',-2.25),rec('f','fiveo',3.85)],hasMore:false}),()=>true);
 const oldSplit=buildReport(period,opts);
 assert.deepEqual(['pokerResult','fiveOResult','ofcNet','durakNet','result'].map(k=>get(oldSplit,'Players','P',k)),[.15,3.85,3.75,-2.25,5.50]);
 const noHistory=buildReport(oldMixed,opts);
 assert.deepEqual(['pokerResult','fiveOResult','ofcNet','durakNet','result'].map(k=>get(noHistory,'Players','P',k)),[1.65,3.85,null,null,5.50]);
 assert.equal(cardNet(legacy.legacyReport.players[0],true).ofcNet,null);
 assert.equal(await cardHistory(legacy,opts.clubId,read,()=>false),null);
 await assert.rejects(cardHistory(legacy,opts.clubId,async()=>({records:[],hasMore:true,nextCursor:'t'}),()=>true),/Incomplete/);
 await assert.rejects(cardHistory(legacy,opts.clubId,async()=>({records:[rec('o','ofc',NaN)],hasMore:false}),()=>true),/Invalid card/);
 console.log('Passed card columns: player, agent, cycle, period, offsets, FIVE-O, casino, unchanged totals, Excel and incomplete histories');
})().catch(e=>{console.error(e);process.exitCode=1});
