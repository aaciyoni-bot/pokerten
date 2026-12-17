'use strict';
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
async function verifyCarousel(page,label){
 const rail=page.locator('.pt-genres:has(button[data-category=FIVEO][aria-pressed=true])');
 await rail.scrollIntoViewIfNeeded();
 const info=await rail.evaluate(async node=>{
  const buttons=Array.from(node.querySelectorAll('button[data-category]'));
  const cards=buttons.map(b=>{
   const {left,right,top,bottom}=b.getBoundingClientRect();
   return {id:b.dataset.category,left,right,top,bottom};
  });
  const active=buttons.find(b=>b.dataset.category==='FIVEO');
  const src=getComputedStyle(active).backgroundImage.match(/url\(["']?(data:image\/webp;base64,[A-Za-z0-9+/=]+)["']?\)/i)?.[1];
  if(!src)throw Error('FIVE-O logo missing from the game selector');
  const img=new Image();
  img.src=src;
  await img.decode();
  const otherUses=buttons.filter(b=>b!==active&&[getComputedStyle(b),getComputedStyle(b,'::before')].some(s=>s.backgroundImage.includes(src)));
  const {left,right}=node.getBoundingClientRect();
  return {cards,left,right,unique:!otherUses.length,size:[img.naturalWidth,img.naturalHeight]};
 });
 const triple=['OFC','FIVEO','DURAK'];
 const neighbors=cards=>{
  const i=cards.findIndex(c=>c.id==='FIVEO');
  return cards.slice(i-1,i+2);
 };
 const cards=neighbors(info.cards);
 assert.deepEqual(cards.map(c=>c.id),triple,'DOM order');
 assert.deepEqual(neighbors([...info.cards].sort((a,b)=>a.left-b.left)).map(c=>c.id),triple,'Visible order');
 assert(info.unique&&info.size.every(v=>v>0),'FIVE-O needs its own decoded logo');
 const [prev,game,next]=cards;
 assert(prev.right<=game.left+1&&game.right<=next.left+1,'Games must not overlap');
 assert(cards.every(c=>c.bottom>game.top&&c.top<game.bottom&&c.right>info.left&&c.left<info.right),'All three games should be visible on one row');
 assert(game.left>=info.left-1&&game.right<=info.right+1,'FIVE-O must be fully visible');
 console.log(label,'FIVE-O logo',info.size.join('x'),'between Chinese Poker and Durak');
 await rail.screenshot({path:'out/'+label+'-carousel.png'});
}
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage']});
 const failed=[];
 try{
  for(const [width,height,kind,client='site'] of [[390,844,'world'],[1440,900,'world'],[360,740,'fiveo'],[1366,768,'fiveo'],[375,667,'standalone'],[1280,800,'standalone'],[320,568,'world'],[844,390,'world'],[412,915,'world','native'],[393,852,'fiveo','native']]){
   const dir=path.resolve(client);
   const p=await b.newPage({viewport:{width,height},isMobile:width<900,hasTouch:width<900});
   const errors=[],label=kind+'-'+width; p.setDefaultTimeout(6500);
   const shot=async k=>p.screenshot({path:'out/'+label+'-'+k+'.png'});
   p.on('pageerror',e=>{errors.push(e.message);console.log(label,'pageerror',e.stack?.slice(0,420))});
   p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource|CSP|Blocked/.test(m.text()))console.log(label,m.text().slice(0,170))});
   await p.route('**/*',r=>{const u=new URL(r.request().url()),f=path.resolve(dir,'.'+u.pathname);return u.protocol==='file:'?r.continue():u.host==='test.invalid'&&f.startsWith(dir+'/')&&fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort()});
   try{
    await p.addInitScript(()=>{
     const old=window.setInterval; window.setInterval=(f,ms,...args)=>old(f,ms===1200||ms===1800?110:ms,...args);
    });
    // The club fixture changes location on tab selection. Simulate the
    // outage before rendering on both sides of that navigation.
    if([390,360,412,393].includes(width)){
     const disconnected=()=>{
       const orig=window.fb.fx;
       window.restoreFive=()=>{window.fb.fx=orig};
       window.probes=[];
       window.fb.fx=async function(name,...args){
        if(name!=='fiveO')return orig.call(this,name,...args);
        window.probes.push(args[0].action);
        throw Error('Test server unavailable');
       };
      };
     await p.route('**/demo.js',r=>r.fulfill({contentType:'text/javascript',
      body:fs.readFileSync(path.join(dir,'demo.js'),'utf8')+'\n;('+disconnected.toString()+')();'}));
    }
    await p.goto(kind==='standalone'?'file://'+path.resolve('preview/POKERTEN-FIVE-O.html'):'https://test.invalid/review.html?'+(kind==='fiveo'?'lobby':kind));
    const l=q=>p.locator(q).first();
    if(kind!=='standalone'){
     if(kind==='world')await l('[data-category=lobby]').click();
     await l('[data-category=FIVEO]').click();
     if([390,360,412,393].includes(width)){
      await l('.fo-offline button').waitFor();
      assert.equal(await p.locator('.fo-row,.fo-buy,.fo-admin-toggle').count(),0);
      assert.deepEqual(await p.evaluate(()=>Array.from(new Set(window.probes))),['list']);
      await shot('unavailable');
      await p.evaluate(()=>window.restoreFive());
      await l('.fo-offline button').click();
      await l('.fo-row').waitFor();
      console.log(label,'Unavailable tables cannot be joined, confirmed recovery after a valid server response');
     }
    }
    await l('.fo-lobby').waitFor();await p.waitForTimeout(400);
    assert.equal(await p.locator('[data-category=FIVEO][aria-pressed=true]').count(),1);
    await verifyCarousel(p,label);
    await l('.fo-row').scrollIntoViewIfNeeded();
    await shot('lobby');
    if(kind!=='standalone'){
     assert.equal(await p.locator('.fo-admin-toggle').count(),0,'Regular accounts cannot access GOD MODE');
    }else if(width===375){
     await l('.fo-admin-toggle').click();
     await l('.fo-observe').click();
     const observer=p.locator('.ft-table[data-observing=true]');
     await observer.waitFor();
     assert.equal(await observer.locator('.ft-column').count(),10,'Observer should see both boards');
     assert.equal(await observer.locator('.ft-column:not(:disabled), .ft-decide, .ft-legal').count(),0,'Observer must have no moves or votes');
     await p.waitForTimeout(450);await shot('observer');
     await observer.locator('.ft-back').click();
     await observer.waitFor({state:'detached'});
     await l('.fo-row').waitFor();
    }else if(width===1280){
     await l('.ww-my-clubs').click();
     await l('.fo-preview-clubs button[aria-label="Silver Bay"]').click();
     await l('.fo-club').waitFor();await p.waitForTimeout(420);
     await verifyCarousel(p,label+'-club');
     await l('.fo-admin-toggle').click();
     await l('.fo-observe').waitFor();await shot('club-list');
     await l('.fo-observe').click();
     const observer=p.locator('.ft-table[data-observing=true]');
     await observer.waitFor();
     await p.waitForTimeout(480);await shot('club-watch');
     assert.equal(await observer.locator('.ft-column:enabled, .ft-decide, .ft-legal').count(),0);
     await p.evaluate(()=>{window.fb.viewerGrant=null;window.dispatchEvent(new Event('pokerten-access-changed'))});
     await observer.waitFor({state:'detached'});
     assert.equal(await p.locator('.fo-admin-toggle,.fo-observe,.ft-overlay').count(),0);
     await p.waitForFunction(()=>!history.state?.ptFiveMonitor);
     await l('button[aria-label="Back to WORLD"]').click();
     await l('.ww-my-clubs').waitFor();
    }
    if(kind==='fiveo'){
     const seats=await l('.fo-row .pt-occupancy').boundingBox(),star=await l('.fo-pool .pt-star').boundingBox();
     assert(seats.width>0&&seats.x+seats.width<=star.x,'Seat count must clear the favorite button');
    }
    if(width===390||width===360||width===1440){
     for(const name of ['2 Jokers','3rd + 5th'])await p.getByRole('button',{name,exact:true}).click();
     if(width===360)await p.getByRole('button',{name:'Best of 3',exact:true}).click();
    }
    await l('.fo-row').click();await l('.fo-buy button:enabled').click();await l('.ft-table').waitFor();
    await p.waitForTimeout(450);await shot('table');
    if(width!==360&&width!==390&&width!==375&&width!==1440&&width!==412)continue;
    if(width===390){
     await l('.ft-back').click();
     await l('.fo-resume button').click();await l('.ft-table').waitFor();
    }
    for(let i=0;i<20;i++){
     const target=l('.ft-home .ft-column.ft-legal:enabled');
     await target.waitFor();
     if(i===18||i===13){await p.waitForTimeout(410);await shot('move'+i)}
     await target.evaluate(el=>el.click());
     await p.waitForFunction(n=>document.querySelectorAll('.ft-home .ft-tile:not(.ft-target)').length>=6+n||document.querySelectorAll('.ft-rank').length>0,i,{timeout:2500});
    }
    await l('.ft-rank').waitFor();await p.waitForTimeout(1050);await shot('reveal');
    assert.equal(await p.locator('.ft-rank').count(),10);
    assert.equal(await p.locator('.ft-card[aria-label="Hidden card"]').count(),0);
    if(width===360)await l('.ft-table[data-phase=play]').waitFor({timeout:12000});
    else{
     await l('.ft-decide .ft-main').click();await l('.ft-table[data-phase=play]').waitFor();
    }
   }catch(e){console.log(label,String(e).slice(0,550),await p.locator('body').innerText().catch(()=>'' ).then(t=>t.slice(-240)));failed.push(label);await shot('failure')}
   finally{if(errors.length)failed.push(label+' errors');await p.close()}
  }
 }finally{await b.close()}
 assert.deepEqual(failed,[]);
})().catch(e=>{console.error(e);process.exit(1)});
