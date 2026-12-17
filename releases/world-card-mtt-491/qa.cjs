const {chromium}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),dir=path.resolve('../site')
;(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});
 try{
  for(const [width,height] of [[360,740],[412,915],[1440,900]]){
   const p=await b.newPage({viewport:{width,height},hasTouch:width<800,isMobile:width<800});
   p.setDefaultTimeout(10000);
   p.on('pageerror',e=>console.log('PAGE ERROR',e.message));
   await p.route('**/*',r=>{const u=new URL(r.request().url()),f=path.resolve(dir,'.'+u.pathname);return u.host==='test.invalid'&&f.startsWith(dir+'/')&&fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort()});
   await p.goto('https://test.invalid/review.html?world');
   await p.locator('[data-category=DURAK]').click();
   await p.getByText('Classic · 36 cards · 100',{exact:true}).first().waitFor();
   const row=p.locator('.x-row[data-kind=DURAK]').first();await row.click();
   await p.getByRole('button',{name:/Join table/}).click();
   await p.locator('.w491-game').waitFor();await p.getByRole('button',{name:'READY',exact:true}).click();
   await p.locator('.w491-own .w491-card').first().waitFor();await p.locator('.w491-own .w491-card').first().click();await p.getByRole('button',{name:'PLAY',exact:true}).click();
   await p.waitForFunction(()=>window.calls.some(x=>x.action==='play'&&x.cardId==='6♠'));
   await p.getByRole('button',{name:'Lobby',exact:true}).click();
   await p.locator('[data-category=OFC]').click();
   await p.getByText('Chinese · 5 / point',{exact:true}).first().waitFor();
   await p.locator('.x-row[data-kind=OFC]').first().click();
   // Test an independent signed-in session; no production operations occur.
   await p.goto('https://test.invalid/review.html?world');
   await p.locator('[data-category=OFC]').click();await p.locator('.x-row[data-kind=OFC]').first().click();await p.getByRole('button',{name:/Join table/}).click();
   await p.locator('.w491-game').waitFor();await p.getByRole('button',{name:'READY',exact:true}).click();
   await p.locator('.w491-own .w491-card').first().waitFor();
   await p.locator('.w491-own .w491-card').first().click();await p.getByRole('button',{name:'PLACE',exact:true}).first().click();
   assert.equal(await p.locator('.w491-own .w491-card').count(),4);
   await p.goto('https://test.invalid/review.html?world');await p.locator('[data-category=mtt]').click();
   await p.getByText('WORLD Omaha 100',{exact:true}).waitFor();assert.equal(await p.locator('.xt-card').count(),2);
   await p.locator('.xt-card').filter({hasText:'WORLD Omaha 100'}).getByRole('button',{name:/Register/}).click();
   await p.waitForFunction(()=>window.calls.some(x=>x.action==='register'&&x.eventKey==='plo4-100'));
   console.log('WORLD UI verified',width);await p.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
