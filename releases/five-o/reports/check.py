"""Exercise the assembled reporting clients against synthetic, authorized account data."""
import hashlib, pathlib, subprocess, sys
sys.dont_write_bytecode=True
from apply import UI, MARK, active_cc

root=pathlib.Path(sys.argv[1])
html=(root/'index.html').read_text()
paths=[]
for asset in [active_cc(html),UI]:
    path=root/asset
    assert path.read_text().startswith(MARK)
    assert html.count('src="'+asset+'?v='+hashlib.sha256(path.read_bytes()).hexdigest()[:12]+'"')==1,asset
    paths.append(str(path))
subprocess.run(['node','-',*paths],check=True,text=True,input=r"""
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const [cc,ui]=process.argv.slice(2);
const noop=()=>{}, React={createElement:(type,props,...children)=>({type,props:props||{},children:children.flat().filter(Boolean)}),
 useMemo:f=>f(),useRef:v=>({current:v}),useState:v=>[typeof v==='function'?v():v,noop],useEffect:noop,useLayoutEffect:noop,Fragment:'fragment'};
const sandbox={React,TextEncoder,Blob,console,fb:{auth:{currentUser:{uid:'owner'}}}};
sandbox.window=sandbox;
vm.createContext(sandbox);
const source=f=>fs.readFileSync(f,'utf8');
vm.runInContext(source(ui).replace('global.PokerSettlement = {','global.appTest={TableRows,FiveOAmount};global.PokerSettlement = {'),sandbox);
const appExcel=sandbox.PokerSettlementExcel;
vm.runInContext(source(cc).replace('global.PokerClubculation = {','global.ccTest={PlayerSummary,summaryModel,officeSheets,casinoBooks,ccSummaryFile};global.PokerClubculation = {'),sandbox);
const {summaryModel,officeSheets,PlayerSummary,casinoBooks}=sandbox.ccTest;
const cycle={id:'cycle_7',startAt:1704300000000,endAt:1704386400000,status:'closed'};
const ctx={userId:'owner',clubId:'abc',clubName:'Example',now:cycle.endAt};
const row=(playerId,agentId,result,fiveOResult)=>({playerId,agentId,playerName:playerId,totals:{result,fiveOResult,rake:0,hands:1,games:1}});
const data={cycle,role:'owner',active:true,agents:[{agentId:'a',agentName:'Alpha',gross:0},{agentId:'b',agentName:'Beta',gross:0}],
 details:[row('One','a',10501,10000),row('One','b',100,0),row('Two','b',-10000,-10000),row('Even','b',0,1000),row('Last','a',500,-1000)]};
const view=(d,agent='')=>summaryModel(d,'owner',agent,null);
const legacy={cycle,role:'owner',legacy:true,legacyReport:{ownerUid:'owner',players:[
 {uid:'One',name:'One',agentUid:'a',result:10601,fiveOResult:10000,rake:0},
 {uid:'Two',name:'Two',agentUid:'b',result:-10000,fiveOResult:-10000,rake:0},
 {uid:'Old',name:'Old',agentUid:'a',result:569,rake:0}],agents:[{uid:'a',name:'Alpha',commission:0},{uid:'b',name:'Beta',commission:0}]}};
function find(sheet,key){const i=sheet.columns.findIndex(c=>c.key===key);assert(i>=0,key);return i}
function flatten(node){return node&&typeof node==='object'?[node,...node.children.flatMap(flatten)]:[]}
function text(node){return node&&typeof node==='object'?node.children.map(text).join(''):String(node)}
for(const d of [data,legacy]){
 const model=view(d),one=model.rows.find(r=>r.id==='One');
 assert.equal(one.fiveOResult,10000);assert.equal(one.result,10601);
 assert.equal(view(d,'a').rows.find(r=>r.id==='One').result,d.legacy?10601:10501);
 assert.equal(model.total,d.legacy?1170:1101);
 assert.equal(model.rows.reduce((n,r)=>n+r.fiveOResult,0),0);
 if(d.legacy)assert.equal(model.rows.find(r=>r.id==='Old').fiveOResult,0);
 const report=officeSheets(d,ctx);
 for(const s of report.sheets){
  const fi=find(s,'fiveOResult'),pi=find(s,'pokerResult'),ri=find(s,'result');
  assert.equal(s.columns[fi].label,'FIVE-O');
  for(const r of [...s.rows,s.totals])assert(Math.abs(r[fi]+r[pi]-r[ri])<1e-7);
  if(s.name==='Players'){
   const winner=s.rows.find(r=>r[find(s,'name')]==='One');
   assert.equal(winner[fi],100);assert.equal(winner[pi],6.01);assert.equal(winner[ri],106.01);assert.equal(s.totals[fi],0);
  }
 }
}
const filtered=summaryModel({...data,role:'agent'},'a','a',null);
assert.equal(filtered.rows.length,2);assert.equal(filtered.rows.reduce((n,r)=>n+r.fiveOResult,0),9000);
const change=new Map([[JSON.stringify(['a','One']),{edit:{excluded:true}}],[JSON.stringify(['b','Two']),{edit:{discount:500}}]]);
const edited=summaryModel(data,'owner','',null,change);
assert.equal(edited.excluded[0].fiveOResult,10000);
assert.equal(edited.rows.find(r=>r.id==='Two').result,-9500);
assert.equal(edited.rows.find(r=>r.id==='Two').fiveOResult,-10000);
const player=sandbox.ClubculationWorkbook.buildReport({...data,role:'player',player:data.details[2]},{...ctx,userId:'Two'});
assert.equal(player.sheets.length,1);assert.equal(player.sheets[0].rows[0][find(player.sheets[0],'fiveOResult')],-100);
const zero=sandbox.ClubculationWorkbook.buildReport(data,{...ctx,omitZeroResults:true}).sheets.find(s=>s.name==='Players');
assert(zero.rows.some(r=>r[find(zero,'name')]==='Even'&&r[find(zero,'fiveOResult')]===10));
const periodBook={owner:true,period:true,book:{complete:true,net:3600,rows:new Map([
 ['One',{uid:'One',name:'One',netCents:3100,games:[]}],['Extra',{uid:'Extra',name:'Extra',netCents:500,games:[]}]])}};
for(const split of [true,false])for(const casino of [true,false]){
 casinoBooks.usePeriod=()=>casino?periodBook:{owner:false};
 const result=PlayerSummary({...ctx,agent:'',data:{...data,dateRange:{fromAt:cycle.startAt,toAt:cycle.endAt},tournamentSettlement:split?{percent:10,rows:[{uid:'One',agentId:'a',name:'One',tournamentNet:100,buyIns:0,share:0}]}:null}});
 const table=flatten(result).find(x=>x.type==='table');
 const trs=flatten(table).filter(x=>x.type==='tr');
 const headers=trs[0].children.map(text);
 const content=trs.slice(1).map(tr=>tr.children.flatMap(x=>x.type==='fragment'?x.children:[x]).flatMap(x=>[text(x),...Array((x.props.colSpan||1)-1).fill('')]));
 const titles=trs[0].children.flatMap(x=>x.type==='fragment'?x.children:[x]).map(text);
 assert.equal(titles.filter(t=>t==='FIVE-O').length,1);
 assert(content.every(row=>row.length===titles.length),JSON.stringify([titles,content]));
 const winner=content.find(r=>r[0]==='One');
 assert.equal(winner[titles.indexOf('FIVE-O')],'100');
 assert.equal(winner[1],split?'5.01':'6.01');
 assert(winner.at(-2).startsWith(casino?'137.01':'106.01'));
 assert.equal(content.at(-1)[titles.indexOf('FIVE-O')],'0');
 assert.equal(content.at(-1).at(-2),casino?'47.01':'11.01');
}
const app=sandbox.appTest.TableRows({financial:true,rows:[{tableName:'FIVE-O',gameType:'fiveo',result:-10000,hands:1,games:1}]});
assert(flatten(app).some(n=>n.type==='th'&&text(n)==='FIVE-O'));
assert.equal(flatten(app).filter(n=>n.props.value===-10000).length,2);
(async()=>{
 for(const exporter of [appExcel,sandbox.PokerSettlementExcel]){
  const buf=Buffer.from(await exporter.createFile(data,ctx).blob.arrayBuffer());
  assert.equal(buf.slice(0,2).toString(),'PK');
  assert(buf.includes(Buffer.from('FIVE-O'))&&buf.includes(Buffer.from('>6.01<')));
 }
 console.log('Verified FIVE-O in',cc,'and',ui,'including clubs, agents, players, history, zero-offset results, editable exclusions, tournaments, casino, table alignment and XLSX.');
})().catch(e=>{console.error(e);process.exitCode=1});
""")
