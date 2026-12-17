const {chromium}=require('playwright-core'),fs=require('fs'),path=require('path')
;(async()=>{
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome'}),dir=path.resolve('../site')
fs.mkdirSync('out',{recursive:true})
const errors=new Set()
async function shot(name,width,height){
 const page=await browser.newPage({viewport:{width,height}})
 page.on('pageerror',e=>{if(!errors.has(e.message))console.log('ERR',name,e.message.slice(0,110),e.stack?.split('\n')[1]);errors.add(e.message)})
 await page.route('**/*',async r=>{
 const u=new URL(r.request().url()),f=path.resolve(dir,'.'+u.pathname)
 if(u.host!=='test.invalid'||!f.startsWith(dir+'/')||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.abort()
 return r.fulfill({path:f})
 })
 try{
 await page.goto('https://test.invalid/review.html?'+name)
 if(['casino','mtt','buyin'].includes(name))await page.locator({casino:'[data-category=casino]',mtt:'[data-category=mtt]',buyin:'.x-row'}[name]).first().click({timeout:1600})
 if(name.startsWith('study'))await page.locator('[data-category='+name.slice(5)+']').click()
 if(demo.includes(name)){
 await page.locator('[data-category=casino]').click({timeout:1600})
 await page.locator('[data-game="'+name+'"]').click({timeout:1600})
 await page.frameLocator('iframe').locator('.world-deal').waitFor({timeout:2200})
 }
 await page.waitForTimeout(400)
 console.log('SHOT',name,width,await page.evaluate(()=>[document.body.innerText.trim().slice(0,68).replaceAll('\n',' '),document.body.scrollWidth,document.querySelectorAll('iframe').length].join('|')))
 await page.screenshot({path:'out/'+name+'-'+width+'.jpg',quality:89})
 }catch(e){console.log('MISS',name,e.message.slice(0,96))}finally{await page.close()}
}
const demo=['ultimate','novo','russian','blackjack','caribbean','holdem','three','baccarat']
for(let n of ['world','login','clubs','pending','lobby','mtt','buyin','daily','spin','scratch','casino','profile','wallet','manage','cashier','report','ranks','create','ofc','durak','tours',...demo])await shot(n,390,844)
for(const n of ['world','lobby','casino','studyDURAK','studyOFC'])await shot(n,1440,900)
for(const w of [360,430])await shot('world',w,850)
await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
