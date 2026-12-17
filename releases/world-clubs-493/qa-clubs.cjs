const {chromium}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),dir=path.resolve('../site');
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});
 try{
  for(const [width,height] of [[320,680],[360,740],[412,915],[1440,900]]){
   const p=await b.newPage({viewport:{width,height},hasTouch:width<800,isMobile:width<800});
   p.setDefaultTimeout(10000);
   p.on('pageerror',e=>console.log('PAGE ERROR',e.message));
   await p.route('**/*',r=>{const u=new URL(r.request().url()),f=path.resolve(dir,'.'+u.pathname);return u.host==='test.invalid'&&f.startsWith(dir+'/')&&fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort()});
   const rows=p.locator('.x-card .ww-balances > button.ww-blue');
   await p.goto('https://test.invalid/review.html?world');
   await rows.first().waitFor({state:'visible'});
   await p.waitForFunction(()=>document.querySelector('.ww-gold strong')?.textContent.trim()==='12,500');
   assert.equal(await rows.count(),3);
   assert.deepEqual(await rows.locator('b').allTextContents(),['Silver Bay','Royal Nights','Missing balance']);
   const balances=await rows.locator('strong').allTextContents();
   assert.match(balances[0],/^1,234(?:\.00?)?$/);
   assert.match(balances[1],/^0(?:\.00?)?$/);
   assert.equal(balances[2],'—');
   assert.equal(await rows.locator('.reference-blue-chip').count(),3);
   for(const row of await rows.all()){
    const r=await row.boundingBox(), chip=await row.locator('.reference-blue-chip').boundingBox();
    assert(r&&r.width>100&&r.x>=0&&r.x+r.width<=width+1,'row fits viewport');
    assert(chip&&chip.width>=24&&chip.height>=24,'blue chip visible');
   }
   await rows.nth(1).click();
   assert.equal(await p.evaluate(()=>window.enteredClub),'2','opens selected club');
   await p.evaluate(()=>window.testMembershipUpdate(4321));
   await p.waitForFunction(()=>/^4,321(?:\.00?)?$/.test(document.querySelector('.ww-blue strong')?.textContent));
   assert.equal(await p.locator('.ww-gold strong').innerText(),'12,500','WORLD unaffected');
   await p.getByRole('button',{name:'Lobby menu',exact:true}).click();
   assert.equal(await p.locator('.x-dropdown .ww-blue').count(),0);
   assert.equal(await rows.count(),3);
   for(const flag of ['empty','notready']){
    await p.goto('https://test.invalid/review.html?world&'+flag);
    await p.locator('.ww-gold strong').waitFor();
    assert.equal(await rows.count(),0);
   }
   console.log('Separate club balances, correct club navigation, live membership update, no unauthorized or stale rows, responsive chip layout',width);
   await p.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
