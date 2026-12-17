'use strict';
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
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
    await p.goto(kind==='standalone'?'file://'+path.resolve('preview/POKERTEN-FIVE-O.html'):'https://test.invalid/review.html?'+(kind==='fiveo'?'lobby':kind));
    const l=q=>p.locator(q).first();
    if(kind!=='standalone'){
     if(kind==='world')await l('[data-category=lobby]').click();
     await l('[data-category=FIVEO]').click();
    }
    await l('.fo-lobby').waitFor();await p.waitForTimeout(400);
    assert.equal(await p.locator('[data-category=FIVEO][aria-pressed=true]').count(),1);
    await l('.fo-row').scrollIntoViewIfNeeded();
    await shot('lobby');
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
