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
 if(name==='world14.js')body+='\nwindow.testEnd=()=>{room.phase="settled";room.players[0].stack=80;document.querySelector(".az-felt").insertAdjacentHTML("beforeend","<div class=shared-own>old</div>");afterResult()}';
 return route.fulfill({body,contentType:name.endsWith('js')?'application/javascript':name.endsWith('css')?'text/css':'text/html'})
})
await p.goto('https://example.test/');
for(let [width,height] of [[1920,946],[390,844]]){
 await p.setViewportSize({width,height});
 for(let game of ['ultimate','novo','russian','three','blackjack','caribbean','holdem','baccarat']){
 await p.evaluate(game=>{
 let el=document.querySelector('iframe'); window.calls=[];el.world={snapshot:{balance:20000,casinoBets:[1,5,10,25,100,1000],token:'qa'},request:data=>{calls.push(data);return new Promise(()=>{})}};
 el.src='/casino/world14.html?game='+game
 },game)
 const view=p.frameLocator('iframe')
 await view.locator('.world-deal').waitFor({timeout:4000})
 const frame=p.frames()[1]
 console.log(game,width,await frame.evaluate(()=>Array.from(document.querySelectorAll('[data-wager],.bj-own,.az-felt,.shared-prompt,.dealing-shoe'),el=>{
 let {x,y,width:w,height:h}=el.getBoundingClientRect();return [el.dataset.wager||el.className,...[x,y,w,h].map(Math.round),el.contains(document.elementFromPoint(x+w/2,y+h/2))].join(':')
 }).join(' ')))
 await frame.goto('about:blank')
 }}
await b.close()
})().catch(e=>{console.error(e);process.exit(1)})
