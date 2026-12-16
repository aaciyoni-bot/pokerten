const fs=require('fs'),assert=require('node:assert/strict'),{chromium}=require('playwright-core'),{execFileSync}=require('node:child_process')
const files=new Map();
function read(name){
 if(!files.has(name)){
 let data=fs.existsSync('casino/'+name)?fs.readFileSync('casino/'+name):execFileSync('curl',['-fsS','https://pokerten.com/casino/'+name])
 files.set(name,data)
 }
 return files.get(name)
}
(async()=>{
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'}),p=await b.newPage();
p.on('pageerror',e=>console.log('ERR',e.message))
await p.route('**/*',route=>{
 const uri=new URL(route.request().url()),name=uri.pathname.slice(8);
 if(uri.hostname!=='example.test')return route.abort();
 if(!uri.pathname.startsWith('/casino/'))return route.fulfill({contentType:'text/html',body:'<body style="margin:0"><iframe style="border:0;width:100%;height:100%"></iframe></body>'});
 if(!/^[\w./-]+\.(css|js|html)$/.test(name))return route.abort();
 let body=read(name).toString();
 if(name==='world14.js')body+='\nwindow.testEnd=()=>{lobbySeat=false;count=1;lastBet=25;dealKey="qa";room.phase="settled";room.players[0].stack=80;document.querySelector(".az-felt").insertAdjacentHTML("beforeend","<div class=shared-own>old</div>");afterResult()}';
 return route.fulfill({body,contentType:name.endsWith('js')?'application/javascript':name.endsWith('css')?'text/css':'text/html'})
})
await p.goto('https://example.test/');
for(let [width,height] of [[1920,946],[1366,625],[390,844],[360,740],[412,915]]){
 await p.setViewportSize({width,height});
 for(let game of ['ultimate','novo','russian','three','blackjack','caribbean','holdem','baccarat']){
 await p.evaluate(game=>{
 let el=document.querySelector('iframe'); window.calls=[];el.world={snapshot:{balance:20000,casinoBets:[1,5,10,25,100,1000],token:'qa'},request:data=>{calls.push(data);return new Promise(()=>{})}};
 el.src='/casino/world14.html?game='+game
 },game)
 const view=p.frameLocator('iframe')
 await view.locator('.world-deal').waitFor({timeout:4000})
 const frame=p.frames()[1]
 const target=view.locator('button[data-wager="'+(game==='baccarat'?'bankerBet':game==='blackjack'?'wager':'ante')+'"]').first()
 try{
 await view.locator('[data-wager-world="25"]').click({timeout:1500})
 await target.click({timeout:1500})
 assert.equal(await target.locator('.casino-chip').count(),1)
 if(game==="ultimate")assert.equal(await view.locator("button[data-wager=ante] .casino-chip").count(),2)
 if(game==="baccarat"){for(let side of ["playerBet","tieBet","bankerBet"]){await view.locator("button[data-wager="+side+"]").click({timeout:1500});assert.equal(await view.locator(".bc-field .casino-chip").count(),1)}}
 assert.equal(await p.evaluate(()=>calls.length),0)
 const overlaps=await frame.evaluate(()=>{
 const box=e=>e.getBoundingClientRect(),list=Array.from(document.querySelectorAll('button[data-wager]:not(:disabled) .ring,.az-felt .dealing-shoe,.az-felt button[data-wager]:not(:disabled) b,.az-felt .az-session,.az-felt .shared-prompt'));
 let found=[];
 for(let a of list)for(let b of list.slice(list.indexOf(a)+1)){
 const x=box(a),y=box(b)
 if(Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>3&&Math.min(x.right,y.right)-Math.max(x.left,y.left)>3)found.push([a.parentElement.className,b.parentElement.className])
 }
 return found
 })
 console.log('layout',width,game,JSON.stringify(overlaps))
 if(width===1920||width===390){
 await frame.evaluate(()=>window.testEnd());assert.equal(await view.locator(".shared-own").count(),1)
 await view.locator('.shared-own').waitFor({state:'hidden',timeout:4600})
 assert.equal(await view.locator('.az-felt .casino-chip').count(),0)
 await view.locator('[data-wager-world="25"]').click({timeout:1500})
 await target.click({timeout:1500})
 }
 await view.locator('.world-deal').click({timeout:1500})
 const calls=await p.evaluate(()=>window.calls)
 assert.equal(calls.length,1);assert.equal(calls[0].amount,25);assert.equal(calls[0].action,'deal')
 if(game==='baccarat')assert.equal(calls[0].side,'bankerBet')
 assert(!overlaps.length)
 }catch(e){console.log('FAIL',game,width,e.message.slice(0,300));process.exitCode=1}
 await frame.goto('about:blank')
 }}
await b.close()
})().catch(e=>{console.error(e);process.exit(1)})
