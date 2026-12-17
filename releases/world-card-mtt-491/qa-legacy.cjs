const {chromium}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),dir=path.resolve('../site');
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});
 try{
  for(const [width,height] of [[360,740],[412,915],[1440,900]]){
   const p=await b.newPage({viewport:{width,height},hasTouch:width<800,isMobile:width<800});p.setDefaultTimeout(10000);
   await p.route('**/*',r=>{const u=new URL(r.request().url()),f=path.resolve(dir,'.'+u.pathname);return u.host==='test.invalid'&&f.startsWith(dir+'/')&&fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort()});
   p.on('pageerror',e=>console.log('PAGE ERROR',e.message));
   await p.goto('https://test.invalid/review.html?world');
   await p.locator('[data-category=DURAK]').click();await p.getByRole('button',{name:/Durak.*Practice/i}).waitFor().catch(async e=>{console.log('Durak fallback DOM', (await p.locator('body').innerText()).slice(0,2500));throw e});
   await p.locator('[data-category=OFC]').click();await p.getByRole('button',{name:/Chinese.*Practice/i}).waitFor().catch(async e=>{console.log('OFC fallback DOM', (await p.locator('body').innerText()).slice(0,2500));throw e});
   await p.locator('[data-category=mtt]').click();await p.getByText('WORLD Freeroll',{exact:true}).waitFor();
   assert.equal(await p.locator('.xt-card').count(),1);assert.equal(await p.locator('.w491-game').count(),0);
   await p.waitForFunction(()=>window.legacyCalls.some(x=>x.op==='mtt'));const calls=await p.evaluate(()=>window.legacyCalls);assert(calls.some(x=>x.op==='mtt'));assert(calls.every(x=>x.op!=='mttList'&&x.cardVersion===undefined&&x.eventKey===undefined));
   console.log('Legacy server contract preserved',width);await p.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
