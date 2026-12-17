const {chromium,webkit}=require('playwright-core'),fs=require('fs'),path=require('path'),dir=path.resolve('../site');
(async()=>{
for(const [engine,w,h] of [[chromium,360,800],[chromium,1440,900],[webkit,390,844]]){
 const mobile=w<800, b=await engine.launch(engine===chromium?{executablePath:'/usr/bin/google-chrome'}:{})
 const p=await b.newPage({viewport:{width:w,height:h},hasTouch:mobile,isMobile:mobile})
 p.setDefaultTimeout(3000)
 await p.route('**/*',r=>{const u=new URL(r.request().url()),f=path.resolve(dir,'.'+u.pathname);return u.host==='test.invalid'&&f.startsWith(dir+'/')&&fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort()})
 try{
 for(const page of ['world','lobby']){
 await p.goto('https://test.invalid/review.html?'+page)
 await p.locator('.pt-genres button').first().waitFor()
 await p.waitForTimeout(360)
 console.log('CHECK',w,page,await p.evaluate(()=>{
 const boxes=s=>Array.from(document.querySelectorAll(s),x=>x.getBoundingClientRect())
 const rows=boxes('.x-row,.tbl-row')
 return JSON.stringify({cols:new Set(rows.map(r=>Math.round(r.x))).size,width:document.body.scrollWidth,clubs:boxes('.tbl-seats').length,bonus:boxes('.x-rewards').length,labels:document.querySelector('.pt-genres').innerText,visible:rows.every(r=>r.right<=innerWidth+1&&r.left>=-1),hasSeats:/Max players|seats open/i.test(document.body.innerText)})
 }))
 if(engine===webkit)await p.screenshot({path:'out/'+page+'-ios.jpg',quality:90})
 if(page==='lobby'){for(const k of ['DURAK','OFC','lobby']){await p.locator('[data-category='+k+']').click();await p.locator('[data-category='+k+'][aria-pressed=true]').waitFor();console.log('CLUB',w,k)}}
 if(page==='world')for(const [k,s] of [['DURAK','.pt-open'],['OFC','.pt-open'],['mtt','.xt-card'],['casino','.wc-game'],['lobby','.x-row']]){
 const c=p.locator('[data-category="'+k+'"]');if(mobile)await c.tap();else await c.click()
 await p.locator(s).first().waitFor();console.log('OPEN',w,k)
 }
 }
 }catch(err){console.log('PROBLEM',w,err.message.slice(0,156))}
 await b.close()
}
})()
