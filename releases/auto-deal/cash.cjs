'use strict';
// Exercise the production WORLD React table and dispatcher against an offline test double.
// Only files from the supplied client are served; no real accounts, balances or game requests.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const dir=path.resolve(process.argv[2]||'../site');
const source=fs.readFileSync(path.join(dir,'index.html'),'utf8');
const begin=source.indexOf('const pokerCommand='), end=source.indexOf('const root = ReactDOM.createRoot');
assert(begin>=0&&end>begin,'Packaged React client missing');
const head=source.split('</head>')[0].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link[^>]*https:[^>]*>/gi,'');
const assets=[...source.matchAll(/<script src="(assets\/js\/[^"]+)"/g)].map(m=>m[1])
  .filter(s=>!s.includes('update')&&!s.includes('sound')).map(s=>'<script src="'+s+'"></script>').join('');

function install(){
  const profile={uid:'test-player',name:'Ari',username:'Ari',avatarSeed:'av3d:1',role:'player'};
  const qa=window.qa={profile,moves:[],unexpected:[],errors:[],hidden:false};
  window.__pkMuted=true;
  window.tailwind={};
  Object.defineProperty(document,'hidden',{get:()=>qa.hidden});
  Object.defineProperty(document,'visibilityState',{get:()=>qa.hidden?'hidden':'visible'});
  qa.visible=visible=>{qa.hidden=!visible;document.dispatchEvent(new Event('visibilitychange'))};
  window.fb={auth:{currentUser:profile},fx:async(name,req)=>{
    if(name!=='pkWorld'||!['table','mtt','lobby'].includes(req.op)){
      qa.unexpected.push([name,req.op]);throw Error('Unexpected request');
    }
    if(req.op==='table'&&req.seatId!==qa.seat.id)qa.errors.push('Wrong seat');
    if(req.action){
      qa.moves.push({action:req.action,version:req.version,at:Date.now()});
      if(document.hidden||qa.tour||qa.sitOut||qa.alone||req.op!=='table'||req.amount!=null)qa.errors.push('Unsafe action');
      if(req.version!==qa.version)qa.errors.push('Stale action');
      if(req.action==='ready'&&qa.phase==='idle'&&qa.stack>0){
        if(qa.hold){qa.hold=false;await new Promise(resolve=>{qa.resume=resolve})}
        if(qa.race){
          qa.race=false;qa.version='new-seat';
          throw Object.assign(Error('Table updated'),{code:'functions/failed-precondition'});
        }
        qa.phase='Preflop';qa.version='hand-'+(++qa.round);
      }else if(req.action==='fold'&&qa.phase==='Preflop'){
        qa.phase='idle';qa.version='result';qa.review=Date.now();
      }else qa.errors.push('Unexpected table action '+req.action);
    }
    return qa.view(req.op);
  }};
  qa.view=op=>{
    const live=qa.phase==='Preflop',result=qa.version==='result',other=qa.game==='PLO4';
    const cards=[{r:14,s:'♠'},{r:13,s:'♦'},{r:9,s:'♥'},{r:7,s:'♣'}];
    const table={phase:qa.phase,version:qa.version,deadline:live?Date.now()+25000:0,turn:live?0:null,
      board:[],button:live||result?0:null,pot:live||result?6:0,bb:4,
      options:live?{min:8,max:12,canRaise:true,call:2}:null,
      seats:[
        {index:0,me:true,stack:qa.stack-(live||result?2:0),ready:false,waiting:qa.waiting&&!live,sitOut:qa.sitOut,
          bet:live?2:0,won:0,fold:result,country:'IL',label:result?'Fold':'',cards:live||result?cards.slice(0,other?4:2):[]},
        {index:1,me:false,stack:live?196:result?202:200,ready:!live,waiting:false,
          automated:other,alias:other?'Sofia':'',bet:live?4:0,won:result?6:0,fold:false,cards:[]}
      ]};
    if(qa.alone)table.seats.pop();
    return {playVersion:1,balance:1500,claims:{},serverNow:Date.now(),registered:qa.tour,
      seat:qa.tour?null:qa.seat,table:op==='table'?table:null,tables:[],
      eventInfo:qa.tour?{game:'NLH',table}:null};
  };
}
function mount(){
  const q=window.qa;
  const root=ReactDOM.createRoot(document.getElementById('root'));
  let id=0;
  q.start=opts=>{
    Object.assign(q,{round:0,phase:'idle',version:'first',game:'PLO4',hidden:false,waiting:false,
      stack:100,hold:false,race:false,tour:false,alone:false,sitOut:false},opts);
    q.seat={table:'cash-'+(++id),id:'seat-'+id,pool:q.game+'-2',index:0};
    const wallet=q.view(q.tour?'mtt':'table');
    root.render(React.createElement('div',{className:'ww-root w13','data-layout':'list'},
      React.createElement(WorldPlay,{key:id,uid:q.profile.uid,profile:q.profile,initial:wallet,
        wallet,layout:'list',paused:false,onClubs:()=>{},onBalance:()=>{}})));
  };
}
const html=head+'<link rel="stylesheet" href="vendor/tailwind.css"></head>'+
  '<body class="bg-slate-950 h-full w-full poker-theme"><div id="root" class="h-full w-full"></div>'+
  '<script src="vendor/react.js"></script><script src="vendor/react-dom.js"></script>'+
  '<script>('+install.toString()+')()</script>'+assets+
  '<script>'+source.slice(begin,end)+'</script><script>('+mount.toString()+')()</script></body></html>';

async function exercise(browser,scenario){
  const mobile=scenario==='resume';
  const page=await browser.newPage({viewport:mobile?{width:375,height:812}:{width:1920,height:895},
    isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
  const faults=[];
  page.on('pageerror',e=>faults.push(e.message));
  page.setDefaultTimeout(10000);
  await page.route('**/*',r=>{
    const u=new URL(r.request().url()),file=path.resolve(dir,'.'+u.pathname);
    if(u.origin!=='https://fixture.invalid')return r.abort();
    if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:html});
    return file.startsWith(dir+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file}):r.abort();
  });
  const start=async opts=>{
    await page.evaluate(opts=>qa.start(opts),opts);
    await page.locator('.world-club .world-between').waitFor();
  };
  const history=()=>page.evaluate(()=>qa.moves.map(m=>[m.action,m.version]));
  const noConfirm=async()=>{
    assert.equal(await page.getByRole('button',{name:/^(Ready|Next hand)/i}).count(),0,'Remove manual ready controls');
    assert.doesNotMatch(await page.locator('.poker-action-meta').innerText(),/tap ready|two ready players|another ready player/i);
  };
  const playable=async()=>{
    await page.locator('.world-club .btn-call').waitFor();
    for(const k of ['fold','call','raise'])assert(await page.locator('.world-club .btn-'+k).isEnabled(),k+' should remain a player choice');
  };
  try{
    await page.goto('https://fixture.invalid/');
    if(scenario==='cash'){
      await start({hold:true});
      await noConfirm();
      await page.waitForFunction(()=>!!qa.resume);
      await page.waitForTimeout(2200); // span one full silent poll while the action is in flight
      assert.deepEqual(await history(),[['ready','first']]);
      await page.evaluate(()=>qa.resume());
      await playable();
      assert.deepEqual(await history(),[['ready','first']]);
      await page.locator('.world-club .btn-fold').click();
      await page.locator('.world-club .world-between').waitFor();
      await noConfirm();
      await playable();
      assert.deepEqual(await history(),[['ready','first'],['fold','hand-1'],['ready','result']]);
      const delay=await page.evaluate(()=>qa.moves[2].at-qa.review);
      assert(delay>=4400&&delay<9500,'Unexpected result review time '+delay);
    }else if(scenario==='resume'){
      await start({game:'NLH',waiting:true,hidden:true,race:true});
      await page.waitForTimeout(2200);
      assert.deepEqual(await history(),[]);
      await noConfirm();
      await page.evaluate(()=>qa.visible(true));
      await playable();
      await page.waitForTimeout(2200);
      assert.deepEqual(await history(),[['ready','first'],['ready','new-seat']]);
      await page.locator('.world-club .btn-fold').tap();
      await page.getByRole('button',{name:'Lobby',exact:true}).tap();
      await page.locator('.ww-home').waitFor();
      await page.waitForTimeout(5400);
      assert.deepEqual(await history(),[['ready','first'],['ready','new-seat'],['fold','hand-1']]);
      assert.equal(await page.locator('.world-club').count(),0);
    }else if(scenario==='arrival'){
      await start({alone:true});
      await noConfirm();
      await page.waitForTimeout(2200);
      assert.deepEqual(await history(),[]);
      // A later poll can change the roster while retaining the same revision.
      await page.evaluate(()=>{qa.alone=false});
      await playable();
      assert.deepEqual(await history(),[['ready','first']]);
    }else{
      await start({game:'PLO7',stack:0});
      await page.waitForTimeout(2300);
      await noConfirm();
      assert.deepEqual(await history(),[]);
      await start({game:'NLH',sitOut:true});
      await page.waitForTimeout(2200);
      await noConfirm();
      assert.deepEqual(await history(),[]);
      await start({game:'NLH',tour:true});
      await page.locator('[data-tournament-table=true]').waitFor();
      await page.waitForTimeout(1500);
      await noConfirm();
      assert.deepEqual(await history(),[]);
    }
    assert.deepEqual(await page.evaluate(()=>[...qa.errors,...qa.unexpected]),[]);
    assert.deepEqual(faults,[]);
    console.log('Verified WORLD '+scenario);
  }catch(e){
    console.error(scenario,faults,await history().catch(()=>[]),await page.locator('.poker-action-meta').allTextContents().catch(()=>[]));
    throw e;
  }finally{await page.close()}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
  try{
    const results=await Promise.allSettled(['cash','resume','arrival','exclusions'].map(s=>exercise(browser,s)));
    for(const r of results)if(r.status==='rejected')throw r.reason;
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
