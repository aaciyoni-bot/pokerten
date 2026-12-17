'use strict';
// Exercise real client components with synthetic snapshots, no live calls.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(process.argv[2]||'../site');
const source=fs.readFileSync(process.argv[3]||path.join(dir,'index.html'),'utf8');
const from=source.indexOf('const pokerCommand='),to=source.indexOf('const root = ReactDOM.createRoot');
assert(from>=0&&to>from);
function mount(){
 const noop=()=>{},actor={uid:'me',name:'Test',username:'Test',role:'player',avatarSeed:'av3d:1'};
 const newSeat=(uid,seatIndex)=>({uid,name:uid,seatIndex,cards:[],left:false,out:false,inHand:false,cardCount:0});
 const table={id:'test500',clubId:'test',hostUid:'host',cardGameVersion:1,type:'durak',handN:0,seq:0,
   status:'setup',players:{me:newSeat('me',0)},deckCount:0,pairs:[],chat:[],waitlist:[],
   settings:{buyIn:10,deckSize:36,maxPlayers:4,variant:'classic'}};
 let notify;
 window.qa={table,calls:[],toasts:[],newSeat,
   set(patch){Object.assign(table,patch);table.seq++;notify()},
   two(){return{me:newSeat('me',0),other:newSeat('other',1)}}};
 window.fb={
   auth:{currentUser:{...actor}},db:{},onIdTokenChanged:()=>noop,
   doc:(_,...parts)=>parts,
   onSnapshot(parts,...args){
     if(parts[0]!=='tables'||parts[1]!==table.id||parts[2]==='priv')return noop;
     const fn=args.find(a=>typeof a==='function');
     notify=()=>fn({id:table.id,exists:()=>true,data:()=>structuredClone(table),metadata:{fromCache:false}});
     queueMicrotask(notify);
     return noop;
   },
   async fx(name,data){
     if(name!=='pkCardGame')throw Error('Unexpected service '+name);
     qa.calls.push(data);
     if(data.op==='start'&&qa.reject)throw Error(qa.reject);
     return {ok:true};
   }
 };
 ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(DurakTable,{
   user:actor,tableDocId:table.id,clubSettings:{},onLeave:noop,showToast:t=>qa.toasts.push(t)}));
}
const scripts=[...source.matchAll(/<script src="(assets\/js\/[^"]+)"/g)].map(m=>m[1])
 .filter(s=>!s.includes('update')&&!s.includes('sound')).map(s=>'<script src="'+s+'"></script>').join('');
const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>'+
 '<div id="root"></div><script src="vendor/react.js"></script><script src="vendor/react-dom.js"></script>'+
 '<script>window.fb={};window.tailwind={};</script>'+scripts+'<script>'+source.slice(from,to)+'</script><script>('+mount.toString()+')()</script></body></html>';
async function test(browser,mobile){
 const page=await browser.newPage({viewport:mobile?{width:360,height:740}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
 page.setDefaultTimeout(7500);
 await page.route('**/*',r=>{
   const u=new URL(r.request().url()),file=path.resolve(dir,'.'+u.pathname);
   if(u.origin!=='https://durak.invalid')return r.abort();
   if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:html});
   return file.startsWith(dir+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file}):r.abort();
 });
 try{
   await page.goto('https://durak.invalid/');
   await page.getByText('Starts with two players',{exact:true}).waitFor();
   const calls=()=>page.evaluate(()=>qa.calls.map(c=>c.op));
   const pause=()=>page.waitForTimeout(180);
   await pause();
   assert.deepEqual(await calls(),[]);
   await page.evaluate(()=>qa.set({players:qa.two()}));
   await page.waitForFunction(()=>qa.calls.length===1);
   assert.equal(await page.getByRole('button',{name:'Start game'}).count(),0);
   await page.evaluate(()=>qa.set({chat:[]}));
   await pause();
   assert.deepEqual(await calls(),['start']);
   assert(await page.evaluate(()=>qa.calls[0].tableId===qa.table.id&&qa.calls[0].requestId.length>=16));
   await page.evaluate(()=>{
     let players=qa.two();
     Object.values(players).forEach(p=>p.inHand=true);
     qa.set({status:'showdown',handN:1,players,showdownAt:Date.now()-6000,lastResults:{winners:['me'],share:18.8}});
   });
   await page.getByText(/New game · /).waitFor();
   await pause();
   assert.deepEqual(await calls(),['start']);
   await page.evaluate(()=>qa.set({players:qa.two()}));
   await page.waitForFunction(()=>qa.calls.length===2);
   assert.deepEqual(await calls(),['start','start']);
   await page.evaluate(()=>qa.set({status:'setup',players:{other:qa.newSeat('other',1),third:qa.newSeat('third',2)}}));
   await page.getByText('Spectating',{exact:true}).waitFor();
   await pause();
   for(const condition of ['tournamentId','closeRequested','archived','sitOut','left','noLogin','offline']){
     await page.evaluate(flag=>{
       const players=qa.two();
       if(['left','sitOut'].includes(flag))players.other[flag]=true;
       fb.auth.currentUser.uid=flag==='noLogin'?'other':'me';
       window.dispatchEvent(new Event(flag==='offline'?'offline':'online'));
       qa.set({players,tournamentId:flag==='tournamentId'?'tour':null,closeRequested:flag==='closeRequested',archived:flag==='archived'});
     },condition);
     await pause();
     assert.deepEqual(await calls(),['start','start'],condition);
   }
   await page.evaluate(()=>{
     qa.reject='Insufficient chips';
     window.dispatchEvent(new Event('online'));
   });
   await page.getByText(/Retry · /).waitFor();
   await pause();
   assert.deepEqual(await calls(),['start','start','start']);
   assert.deepEqual(await page.evaluate(()=>qa.toasts),['Insufficient chips']);
   await page.evaluate(()=>{
     qa.reject='Game already running';
     const players=qa.two();players.me.seatIndex=2;qa.set({handN:2,players});
   });
   await page.waitForFunction(()=>qa.calls.length===4);
   await pause();
   assert.deepEqual(await page.evaluate(()=>qa.toasts),['Insufficient chips']);
   assert.deepEqual(await calls(),['start','start','start','start']);
   assert.deepEqual(errors,[]);
   console.log('Club Durak auto-deal passed',mobile?'mobile':'desktop');
 }finally{await page.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
 try{await Promise.all([test(browser,false),test(browser,true)])}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
