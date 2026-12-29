const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium,webkit}=require('playwright');
const root=__dirname;
const candidate=fs.readFileSync(path.join(root,'clubculation-candidate.js'),'utf8');
assert.equal(candidate.split('global.PokerClubculation = {').length,2);
const instrumented=candidate.replace('global.PokerClubculation = {','global.TestSummary = {PlayerSummary,summaryModel,casinoReportParts,bulkParts,exclusionEdit}; global.PokerClubculation = {');
const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/clubculation539.css"><div id="root"></div><script src="/react.js"></script><script src="/react-dom.js"></script><script src="/candidate.js"></script>';
const server=http.createServer((req,res)=>{
 if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html)}
 if(req.url==='/candidate.js'){res.setHeader('Content-Type','text/javascript; charset=utf-8');return res.end(instrumented)}
 const p=req.url.slice(1);if(!['react.js','react-dom.js','clubculation539.css'].includes(p)){res.statusCode=404;return res.end()}
 res.setHeader('Content-Type',p.endsWith('.css')?'text/css; charset=utf-8':'text/javascript');res.end(fs.readFileSync(path.join(root,p)));
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),headless:true,args:['--no-sandbox']});
 const apple=await webkit.launch({headless:true});
 try {
  for(const [name,settings] of [['desktop',{viewport:{width:1440,height:900}}],['Android',{viewport:{width:412,height:915},isMobile:true,hasTouch:true}],['iPhone layout',{viewport:{width:390,height:844},isMobile:true,hasTouch:true}]]){
   const page=await (name==='iPhone layout'?apple:browser).newPage(settings);const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:'+server.address().port+'/')?route.continue():route.abort());
   await page.goto('http://127.0.0.1:'+server.address().port);
   await page.evaluate(()=>{
    const t=window.TestSummary;
    const terms=new Map([['a',{agentType:'rake',agentPct:70}],['z',{agentType:'rake',agentPct:0}]]);
    const players=[
     {uid:'d',name:'Direct',result:-20000,rake:12345},
     {uid:'p',name:'Assigned',agentUid:'a',result:2500,rake:10000},
     {uid:'zplayer',name:'Zero Share',agentUid:'z',result:3000,rake:500},
     {uid:'missing',name:'Missing source',result:-1000,rake:null},
     {uid:'realzero',name:'Actual zero',result:100,rake:0}
    ];
    const data={role:'owner',legacy:true,cycle:{id:'current',status:'open',startAt:100},dateRange:{fromAt:100,toAt:10000},legacyReport:{players,agents:[{uid:'a',name:'Agent A',commission:7000},{uid:'z',name:'Agent Z',commission:0}],ownerUid:'owner',asOf:9999},summaryEdits:{canEdit:true,period:{from:100,to:10000},rows:[]}};
    const model=t.summaryModel(data,'owner','',terms);
    const get=id=>model.rows.find(r=>r.id===id);
    if(get('d').cashRake!==12345||get('d').rake!==12345||get('p').cashRake!==7000||get('p').rake!==10000||get('zplayer').cashRake!==0||get('zplayer').rake!==500||get('missing').cashRake!==null||get('realzero').cashRake!==0)throw Error('Rake allocation broken');
    const casino=(uid,name,netCents)=>({uid,name,hands:1,stakeCents:10000,payoutCents:10000+netCents,netCents,houseCents:-netCents,games:[{game:'blackjack',hands:1,stakeCents:10000,payoutCents:10000+netCents,netCents,houseCents:-netCents}]});
    const cp=[casino('c','Casino Only',5000),casino('d','Direct',2000)];
    window.fb={auth:{currentUser:{uid:'owner'}},fx:async(fn,input)=>{
     if(fn!=='pkCasinoBetaGate')throw Error('unexpected casino API '+fn);
     return {clubId:'test',fromAt:100,toAt:10000,players:cp,nextCursor:null}
    }};
    window.writes=[];let failAssigned=true;
    const call=async(fn,input)=>{
     if(fn!=='pkSettlementTerms')throw Error('unexpected API');
     if(input.action==='list')return {role:'owner',members:[{uid:'a',agentType:'rake',agentPct:70},{uid:'z',agentType:'rake',agentPct:0}]};
     if(input.action!=='saveSummaryRow'||input.clubId!=='test'||input.period.from!==100||input.period.to!==10000)throw Error('unexpected write');
     window.writes.push(input);
     if(input.playerId==='p'&&failAssigned){failAssigned=false;throw Error('fixture failure')}
     return {ok:true,revision:input.revision+1,edit:input.edit}
    };
    window.showAgent=()=>{
     window.fb.auth.currentUser.uid='a';
     window.renderSummary({...data,role:'agent',summaryEdits:{...data.summaryEdits,canEdit:false}},'a');
    }
    function App({d,uid}) {const [agent,setAgent]=React.useState('');return React.createElement(t.PlayerSummary,{key:uid,clubName:'Fixture',data:d,userId:uid,agent,setAgent,call,clubId:'test'})}
    const root=ReactDOM.createRoot(document.getElementById('root'));
    window.renderSummary=(d,uid)=>root.render(React.createElement(App,{d,uid}));
    window.renderSummary(data,'owner');
   });
   const row=n=>page.locator('tbody tr').filter({has:page.locator('th').filter({hasText:n})});
   await row('Casino Only').waitFor();
   assert.match(await row('Direct').innerText(),/123.45[\s\S]*100% · Club/);
   assert.match(await row('Assigned').innerText(),/Recorded cash rake 100/);
   assert.match(await row('Zero Share').innerText(),/Recorded cash rake 5/);
   assert.match(await row('Missing source').innerText(),/Poker rake source incomplete/);
   assert.match(await row('Casino Only').innerText(),/No poker rake record/);
   await page.getByRole('checkbox',{name:'Select Direct for exclusion',exact:true}).check();
   await page.getByRole('checkbox',{name:'Select Assigned for exclusion',exact:true}).check();
   await page.getByRole('checkbox',{name:'Select Casino Only for exclusion',exact:true}).check();
   await page.getByRole('button',{name:'Exclude selected',exact:true}).click();
   assert.equal(await page.evaluate(()=>writes.length),0);
   await page.getByRole('button',{name:'Confirm exclusion',exact:true}).click();
   await page.getByText('Some rows could not be saved.',{exact:false}).waitFor();
   assert.equal(await row('Direct').count(),0);
   assert.equal(await row('Casino Only').count(),0);
   assert.equal(await row('Assigned').count(),1);
   assert.equal(await page.getByRole('checkbox',{name:'Select Assigned for exclusion',exact:true}).isChecked(),true);
   assert.equal(await page.evaluate(()=>writes.length),3);
   assert.ok(await page.evaluate(()=>writes.every(w=>w.edit.excluded===true&&w.edit.cashBps===null&&w.edit.discount===0)));
   await page.getByRole('button',{name:'Exclude selected',exact:true}).click();
   await page.getByRole('button',{name:'Confirm exclusion',exact:true}).click();
   await page.getByText('Excluded 1 players from this report.',{exact:false}).waitFor();
   assert.equal(await row('Assigned').count(),0);
   await page.getByText('Excluded rows (3)',{exact:true}).click();
   await page.getByRole('button',{name:'Casino Only · Restore to report'}).click();
   await row('Casino Only').waitFor();
   assert.equal(await page.evaluate(()=>writes.at(-1).edit.excluded),false);
   assert.equal(await page.evaluate(()=>writes.at(-1).agentId),'casino-report-only');
   await page.evaluate(()=>showAgent());
   await page.waitForFunction(()=>!document.querySelector('.cc-bulk-actions'));
   assert.equal(await page.getByRole('checkbox',{name:/Select .* for exclusion/}).count(),0);
   assert.deepEqual(errors,[]);
   console.log('PASS', name, 'actual React UI, rake amounts, missing data, multi-select, cancellation gate, partial failure, retry, restore, manager permission');
   await page.close();
  }
 }finally{await apple.close();await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exit(1)});
