'use strict';
// Mount the actual packaged picker and WORLD header with local React assets.
// Even when a prior session supplies every club, only eligible cards may render.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const {chromium} = require('playwright-core');
const dir = path.resolve(process.argv[2] || '../site');
const source = fs.readFileSync(path.join(dir,'index.html'),'utf8');
const out=path.join(__dirname,source.includes('name="app-version" content="478"')?'native-out':'web-out');
fs.mkdirSync(out,{recursive:true});
const from = source.indexOf('const pokerCommand='), to = source.indexOf('const root = ReactDOM.createRoot');
assert(from>=0 && to>from);

function services() {
  const user = {uid:'qa-player',name:'Nia',username:'Nia',role:'player',playerId:'P999999990',avatarSeed:'av3d:1'};
  const keys=['River','Meadow','Pavilion','Library','Mariner','Quarry','Woodland','Orchard','Cottage','Glacier'];
  const clubs = keys.map((name,i)=>({id:'qa-club-'+i,name,ownerUid:'other',archived:i===8,
    public:i===3,unionBadge:i===3?null:{id:i===2?'different':'same',role:'member'}}));
  const mem=(i,extra={})=>({uid:user.uid,clubId:clubs[i].id,status:'approved',balance:9000,...extra});
  const memberships=[mem(0,{balance:50}),mem(1,{balance:25}),mem(4,{status:'pending'}),
    mem(5,{removedFromClub:true}),mem(6,{status:'banned'}),mem(7,{uid:'previous-session'}),
    mem(8),mem(9,{status:'rejected'})];
  const calls=[],entries=[],toasts=[];
  window.qa={user,clubs,memberships,calls,entries,toasts};
  window.tailwind={};
  window.fb={
    auth:{currentUser:{...user,emailVerified:true,email:'qa@example.invalid'}},db:{},
    fx:async(name,data)=>{
      calls.push({name,data});
      if(name==='pkUnionView')return {cards:Object.fromEntries(data.clubIds.map(id=>[id,{id:'same',role:'member',totalPlayers:42,openTables:13,playingNow:3}]))};
      if(name==='pkWorld')return {balance:500,claims:{},serverNow:Date.now()};
      if(name==='pkFindClubByCode'){
        const hit=clubs.find(c=>!c.archived&&clubCode(c.id)===data.code);
        if(qa.hold)await new Promise(resolve=>{qa.release=resolve});
        return {clubId:hit?.id||null};
      }
      if(name==='pkJoinClub')return {ok:true};
      throw Error('Unexpected call '+name);
    }
  };
}
function mount(){
  const {clubs,user,entries,toasts,memberships}=window.qa;
  const root=ReactDOM.createRoot(document.getElementById('root'));
  const h=React.createElement;
  const identity=fb.auth.currentUser;
  qa.code=i=>clubCode(clubs[i].id);
  qa.show=(mode,ready=true)=>{
    const admin=['admin','expired','god'].includes(mode);
    fb.viewerGrant=admin?{god:true,oversight:mode!=='god',uid:identity.uid,email:identity.email,expiresAt:Date.now()+(mode==='expired'?-60000:60000)}:null;
    const list=mode==='empty'?[]:mode==='one'?memberships.filter(m=>m.clubId!==clubs[1].id):memberships;
    const props={key:mode==='world'?'world':'clubs',clubs:mode==='empty'?[]:clubs,myMems:list,members:list,user,uid:user.uid,
      profile:user,username:user.username,directoryReady:ready,confirmed:ready,ready,onWorld:()=>{},onClubs:()=>{},
      showToast:t=>toasts.push(t),onEnter:c=>entries.push(c.id)};
    root.render(h('div',{className:'h-full w-full flex flex-col relative overflow-hidden pt-theme'},
      h(mode==='world'?WorldRewards477:ClubsView,props)));
  };
  qa.show('member');
}

const head=source.split('</head>')[0].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link[^>]*https:[^>]*>/gi,'');
const css=[...source.slice(source.indexOf('</head>'),from).matchAll(/<link rel="stylesheet" href="assets\/[^"]+">/g)].map(x=>x[0]).join('');
const scripts=[...source.matchAll(/<script src="(assets\/js\/[^"]+)"/g)].map(m=>m[1])
  .filter(s=>!s.includes('update')&&!s.includes('sound')).map(s=>'<script src="'+s+'"></script>').join('');
const html=head+css+'<link rel="stylesheet" href="vendor/tailwind.css"><link rel="stylesheet" href="vendor/fontawesome/css/all.min.css"></head>'+
  '<body class="bg-slate-950 h-full w-full poker-theme"><div id="root" class="h-full w-full"></div>'+
  '<script src="vendor/react.js"></script><script src="vendor/react-dom.js"></script>'+
  '<script>('+services.toString()+')()</script>'+scripts+
  '<script>'+source.slice(from,to)+'</script><script>('+mount.toString()+')()</script></body></html>';

async function exercise(browser,mobile) {
  const page=await browser.newPage({viewport:mobile?{width:360,height:740}:{width:1366,height:900},isMobile:mobile,hasTouch:mobile,
    reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  page.setDefaultTimeout(8000);
  await page.route('**/*',r=>{
    const url=new URL(r.request().url()), file=path.resolve(dir,'.'+url.pathname);
    if(url.origin!=='https://fixture.invalid')return r.abort();
    if(url.pathname==='/')return r.fulfill({contentType:'text/html',body:html});
    return file.startsWith(dir+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file}):r.abort();
  });
  const tap=el=>mobile?el.tap():el.click();
  const snap=label=>page.screenshot({path:path.join(out,(mobile?'touch':'desktop')+'-'+label+'.png'),animations:'disabled'});
  const select=async (mode,ready=true)=>{
    await page.evaluate(([m,r])=>qa.show(m,r),[mode,ready]);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  };
  const check=async expected=>{
    const body=await page.evaluate(()=>[...document.body.children].filter(el=>el.tagName==='DIV').map(el=>el.outerHTML).join(''));
    assert(!body.includes('Discover clubs')&&!body.includes('Find a club or union'));
    assert.equal(await page.locator('.pu-directory,[aria-label^="Membership status for"]').count(),0);
    const names=await page.locator('[aria-label^="Enter "]').evaluateAll(els=>els.map(el=>el.getAttribute('aria-label').slice(6)));
    assert.deepEqual(names,expected);
    for(const name of await page.evaluate(()=>qa.clubs.map(c=>c.name)))if(!expected.includes(name))assert(!body.includes(name),'Unexpected disclosure: '+name);
  };
  try{
    await page.goto('https://fixture.invalid/');
    await page.locator(mobile?'.pc-rail':'.desktop-directory').waitFor();
    await check(['River','Meadow']);
    if(mobile)assert.equal(await page.locator('.pt478-wallet strong').innerText(),'75.00');
    else assert(await page.getByText('75 chips',{exact:true}).isVisible());
    await page.waitForFunction(()=>qa.calls.some(c=>c.name==='pkUnionView'));
    const ids=await page.evaluate(()=>qa.calls.filter(c=>c.name==='pkUnionView').flatMap(c=>c.data.clubIds));
    assert.deepEqual([...new Set(ids)].sort(),['qa-club-0','qa-club-1']);
    await snap('memberships');
    await tap(page.getByLabel('Enter River',{exact:true}));
    if(mobile){
      await tap(page.getByLabel('Show Meadow',{exact:true}));
      await page.locator('[aria-label="Enter Meadow"][aria-current=true]').waitFor();
      await page.waitForTimeout(360);
    }
    await tap(page.getByLabel('Enter Meadow',{exact:true}));
    assert.deepEqual(await page.evaluate(()=>qa.entries),['qa-club-0','qa-club-1']);
    await select('one');await check(['River']);
    await snap('one');
    const input=page.locator('#clubCodeIn');
    const result=page.locator('[aria-label="Club search result"]');
    const code=await page.evaluate(()=>qa.code(2));
    await input.fill(code.slice(0,5));await input.press('Enter');
    await check(['River']);
    assert.equal(await result.count(),0);
    assert.equal(await page.evaluate(()=>qa.calls.filter(c=>c.name==='pkFindClubByCode').length),0);
    await select('empty');await check([]);
    await page.evaluate(()=>{qa.hold=true});
    await input.fill(await page.evaluate(()=>qa.code(3)));
    await page.waitForFunction(()=>!!qa.release);
    await input.fill(code.slice(0,4));
    await page.evaluate(()=>{qa.hold=false;qa.release()});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    assert.equal(await result.count(),0);
    await input.fill(code);
    await result.waitFor();
    await check([]);
    assert((await result.innerText()).includes('Club '+code));
    assert.deepEqual(await page.evaluate(()=>qa.calls.filter(c=>c.name==='pkFindClubByCode').map(c=>c.data.code)),[await page.evaluate(()=>qa.code(3)),code]);
    assert.equal(await page.evaluate(()=>qa.calls.filter(c=>c.name==='pkJoinClub').length),0);
    await snap('code');
    await tap(result.getByRole('button',{name:/request to join/i}));
    await check([]);
    await tap(page.locator('body > div.fixed').getByRole('button',{name:'Request to join',exact:true}));
    await page.waitForFunction(()=>qa.calls.some(c=>c.name==='pkJoinClub'));
    assert.deepEqual(await page.evaluate(()=>qa.calls.filter(c=>c.name==='pkJoinClub').map(c=>c.data.clubId)),['qa-club-2']);
    assert.deepEqual(await page.evaluate(()=>qa.entries),['qa-club-0','qa-club-1']);
    await input.fill('');await check([]);
    await select('expired');await check(['River','Meadow']);
    await select('admin');
    await page.locator('[aria-label="Enter Pavilion"]').waitFor({state:'attached'});
    await select('god');await check(['River','Meadow']);
    await select('member');await check(['River','Meadow']);
    await select('world');
    await page.waitForFunction(()=>document.querySelectorAll('.ww-money.ww-blue').length===2);
    assert.deepEqual(await page.locator('.ww-money.ww-blue b').allTextContents(),['River','Meadow']);
    assert.deepEqual(errors,[]);
    console.log('Verified approved club list, stale sessions, revocation, switching, union reads, six-digit requests, privileged access and WORLD',mobile?'touch':'desktop');
  } catch(error) {
    await snap('failure').catch(()=>{});
    throw error;
  } finally {await page.close()}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
  try{await exercise(browser,true);await exercise(browser,false)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
