const {chromium,webkit}=require('playwright-core'),fs=require('fs'),path=require('path'),dir=path.resolve('../site');
(async()=>{
for(const [engine,w,h] of [[chromium,360,800],[chromium,1440,900],[webkit,390,844]]){
 const mobile=w<800, b=await engine.launch(engine===chromium?{executablePath:'/usr/bin/google-chrome'}:{})
 const p=await b.newPage({viewport:{width:w,height:h},hasTouch:mobile,isMobile:mobile})
 p.setDefaultTimeout(7000)
 await p.route('**/*',r=>{const u=new URL(r.request().url()),f=path.resolve(dir,'.'+u.pathname);return u.host==='test.invalid'&&f.startsWith(dir+'/')&&fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort()})
 try{
 for(const mode of ['login','guest','recovery']){
 await p.goto('https://test.invalid/review.html?'+mode+(mode==='recovery'?'&account=recovery':''))
 if(mode==='guest')await p.locator('.login-button--code').click()
 await p.locator(mode==='login'?'.login-button--google':'.login-code-panel input').first().waitFor()
 await p.waitForTimeout(200)
 if(engine===webkit)await p.screenshot({path:'out/'+mode+'-ios.jpg',quality:90})
 console.log('AUTH',w,mode,await p.evaluate(()=>[document.querySelector('.login-screen').scrollWidth,document.querySelector('.login-screen').scrollHeight,document.querySelector('button[type=submit],.login-button--code').getBoundingClientRect().bottom]))
 }
 await p.goto('https://test.invalid/review.html?avatars')
 await p.locator('[aria-controls=profile-avatar-picker]').click()
 await p.evaluate(()=>{window.saved=[];const fx=window.fb.fx;window.fb.fx=(name,arg)=>{if(name==="pkProfile")window.saved.push(arg.patch);return fx(name,arg)}})
 for(const [label,n] of [['Portraits',64],['Dealers',16],['Fantasy',16],['Wildlife',32],['3D Avatars',129]]){
  await p.getByRole('button',{name:label,exact:true}).click()
  const imgs=p.locator('.profile-avatar-option img')
  if(await imgs.count()!==n)throw Error('Avatar count '+label)
  if(n!==129)await imgs.evaluateAll(els=>Promise.all(els.map(img=>{img.loading='eager';return img.decode()})))
  if(n!==129){const src=await imgs.first().getAttribute("src");await p.locator(".profile-avatar-option").first().click();await p.waitForFunction(src=>window.saved.some(x=>"assets/avatars/av-"+x.avatarSeed.slice(6)+".webp"===src&&x.photo===""),src)}
 }
 console.log('PICKER',w,'OK')
 for(const page of ['world','lobby']){
 await p.goto('https://test.invalid/review.html?'+page)
 await p.locator('.pt-genres button').first().waitFor()
 await p.waitForTimeout(360)
 const summary=await p.evaluate(()=>{
 const boxes=s=>Array.from(document.querySelectorAll(s),x=>x.getBoundingClientRect())
 const rows=boxes('.x-row,.tbl-row')
 return JSON.stringify({cols:new Set(rows.map(r=>Math.round(r.x))).size,width:document.body.scrollWidth,clubs:boxes('.tbl-seats').length,bonus:boxes('.x-rewards').length,labels:document.querySelector('.pt-genres').innerText,visible:rows.every(r=>r.right<=innerWidth+1&&r.left>=-1),hasSeats:/Max players|seats open/i.test(document.body.innerText)})
 })
 const info=JSON.parse(summary)
 console.log('CHECK',w,page,summary)
 if(info.width>w||!info.visible||info.cols!==(mobile?1:3)||info.bonus!==(page==='world'?1:0))throw Error('Unexpected layout')
 const menu=p.locator(page==='world'?'.x-menu':'.reference-lobby-menu summary')
 await menu.click()
 await p.locator(page==='world'?'.x-dropdown':'.reference-lobby-menu[open]>div').waitFor()
 await menu.click()
 if(engine===webkit)await p.screenshot({path:'out/'+page+'-ios.jpg',quality:90})
 if(page==='lobby'){for(const k of ['DURAK','OFC','lobby']){await p.locator('[data-category='+k+']').click();await p.locator('[data-category='+k+'][aria-pressed=true]').waitFor();console.log('CLUB',w,k)}}
 if(page==='world')for(const [k,s] of [['DURAK','.pt-open'],['OFC','.pt-open'],['mtt','.xt-card'],['casino','.wc-game'],['lobby','.x-row']]){
 const c=p.locator('[data-category="'+k+'"]');if(mobile)await c.tap();else await c.click()
 await p.locator(s).first().waitFor();console.log('OPEN',w,k)
 }
 }
 }catch(err){console.log('PROBLEM',w,err.message.slice(0,200));process.exitCode=1}
 await b.close()
}
})()
