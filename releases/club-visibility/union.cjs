'use strict';
// Run from this folder with node union.cjs ../site. All RPCs and the origin are local fixtures.
const assert = require('node:assert/strict');
const {existsSync} = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright-core');
const site = path.resolve(process.argv[2] || '../site');

function mount() {
  const h = React.createElement, root = ReactDOM.createRoot(document.getElementById('app'));
  const Dialog = ({title,children})=>h('div',{role:'dialog','aria-label':title},children);
  const qa = window.qa = {calls:[],opened:[]};
  const union = {id:'92314',name:'North Network',masterClubId:'host',clubCount:2,playerCount:32,
    clubs:[{clubId:'host',name:'Cobalt Club',role:'master'},{clubId:'home',name:'Ivy Club',role:'member'}]};
  qa.show = (who,location='lobby')=>{
    const solo = who === 'solo', host = who !== 'player', owner = who === 'owner' || solo;
    const user = {uid:owner?'owner':who,status:'approved',role:owner?'club_owner':'player',balance:125};
    const club = {id:host?'host':'home',ownerUid:'owner',name:host?'Cobalt Club':'Ivy Club',
      unionBadge:solo?null:{id:union.id,name:union.name,role:host?'master':'member'}};
    qa.permissions = {clubOwner:owner,masterOwner:owner&&!solo,manageUnion:who==='owner'||who==='delegate'};
    const call = async (method,args)=>{
      qa.calls.push({method,args});
      // Supply the entire legacy response even to players. No hidden DOM may contain its roster.
      if(method==='pkUnionView')return {role:club.unionBadge?.role,union:solo?null:union,permissions:qa.permissions};
      if(method==='pkUnionPlay' && args.op==='lobby')return {nextCursor:null,tables:[
        {id:'green',clubId:'host',hostClubName:'Cobalt Club',settings:{tableName:'Green'}},
        {id:'red',clubId:'host',clubName:'Cobalt Club',viewerSeated:true,settings:{tableName:'Red'}}]};
      if(method==='pkSeat' && args.op==='join')return {ok:true};
      throw Error('Unexpected fixture call '+method);
    };
    const props={club,user,call,Dialog,location};
    root.render(h('div',{key:who+location},
      h(PokerUnions.Hub,props),
      h(PokerUnionTables.Tables,{...props,buyInMin:()=>10,buyInMax:()=>100,money:String,
        onOpen:row=>qa.opened.push([row.docId,row.homeClubId,row.shared]),
        tables:[{id:'blue',type:'poker',authorityVersion:2,settings:{serverEngine:true},unionShareEligible:true}]})));
  };
}

async function check(page) {
  const errors = [];
  page.setDefaultTimeout(4000);
  page.on('pageerror', e=>errors.push(e.message));
  await page.route('**/*', r=>r.request().url()==='https://fixture.invalid/' ?
    r.fulfill({contentType:'text/html',body:'<!doctype html><main id="app"></main>'}) : r.abort());
  await page.goto('https://fixture.invalid/');
  // The production web page uses CDN React. Use the same major version from the native package offline.
  const react = existsSync(path.join(site,'vendor/react.js')) ? site : path.join(site,'../native/site');
  for(const file of ['vendor/react.js','vendor/react-dom.js','assets/js/poker-unions.js','assets/js/poker-union-tables.js'])
    await page.addScriptTag({path:path.join(file.startsWith('vendor/')?react:site,file)});
  await page.evaluate(mount);
  const button = name=>page.getByRole('button',{name,exact:true});
  const hub = page.locator('.pu-hub button[aria-haspopup="dialog"]');
  const privateDOM = async ()=>{
    assert.equal(await hub.count(),0,'Player can open union management');
    assert.doesNotMatch(await page.locator('#app').innerHTML(),/Cobalt Club|North Network|92314|pu-roster/);
  };
  for(const location of ['admin','lobby']){
    await page.evaluate(loc=>qa.show('player',loc),location);
    await button('Buy in').waitFor();
    await privateDOM();
    assert.equal(await page.locator('.pu-tables small').filter({hasText:'Union Master'}).count(),2);
  }
  await button('Resume').click();
  await button('Buy in').click();
  await button('Confirm buy-in').waitFor();
  await privateDOM();
  assert.match(await page.getByRole('dialog').innerText(),/Ivy Club balance of 125/);
  await button('Confirm buy-in').click();
  await page.waitForFunction(()=>qa.opened.length===2);
  assert.deepEqual(await page.evaluate(()=>qa.opened),[['red','home',true],['green','home',true]]);
  assert.deepEqual(await page.evaluate(()=>qa.calls.filter(c=>c.method==='pkSeat')
    .map(({args:a})=>[a.tableId,a.homeClubId,a.amount])),[['green','home',10]]);
  for(const who of ['delegate','owner']){
    await page.evaluate(w=>qa.show(w,w==='owner'?'admin':'lobby'),who);
    await hub.click();
    await button('Reports').waitFor();
    await page.locator('.pu-roster summary').click();
    assert.match(await page.locator('.pu-roster').innerText(),/Ivy Club/);
    assert.equal(await button('Assign manager').count(),who==='owner'?1:0);
    assert.equal(await page.locator('.pu-tables details').count(),who==='owner'?1:0);
    if(who==='delegate'){
      await page.evaluate(()=>{qa.permissions={};PokerUnions.signal()});
      await hub.waitFor({state:'detached'});
      assert.equal(await page.locator('.pu-roster,[role=dialog]').count(),0);
    }
  }
  await page.evaluate(()=>qa.show('solo','admin'));
  await hub.click();
  await button('Create union').waitFor();
  await button('Find union').waitFor();
  assert.equal(await page.locator('.pu-roster,.pu-tables').count(),0);
  await page.evaluate(()=>qa.show('player'));
  await button('Buy in').waitFor();
  await privateDOM();
  assert.deepEqual(errors,[]);
  console.log('Verified player privacy, anonymous shared tables, resume, home-club buy-in, delegated management, revocation and owner tools.');
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||
    ['/usr/bin/google-chrome','/usr/lib/chromium/chromium',path.join(__dirname,'../clubdrag/work/testchrome')].find(existsSync),
    args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking']});
  try{await check(await browser.newPage({serviceWorkers:'block'}))}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
