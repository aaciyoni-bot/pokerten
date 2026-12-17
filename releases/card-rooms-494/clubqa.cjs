// Local-only QA. Intercept review.js in the offline fixture; mount the actual
// club views and useCardGame. The isolated page never reaches a real backend.
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=path.resolve('../site');

function mockClub(game,watching){
 const h=React.createElement,noop=()=>{};
 const actor={...demoUser,uid:watching?'viewer':'preview',role:'player',name:'Alex',username:'Alex'};
 const cards=s=>s.split(' ').filter(Boolean).map(x=>{
  const suit=x.slice(-1),val=x.slice(0,-1),v=({A:14,K:13,Q:12,J:11})[val]||Number(val);
  return {id:x,suit,val,v};
 });
 const hidden=n=>Array.from({length:n},(_,i)=>({id:'back'+i,hidden:true}));
 const player=(uid,seatIndex,name,portrait,top,mid,bot)=>({
  uid,seatIndex,name,photo:'assets/avatars/av-'+portrait+'.webp',stack:500+50*seatIndex,
  status:'playing',inHand:true,top:cards(top),mid:cards(mid),bot:cards(bot),pending:[],disc:[],flC:0
 });
 const players={
  preview:player('preview',0,'Alex','designer','Q♠ Q♥','K♥ K♣ 6♠ 6♦','4♥ 8♥ 10♥ J♥ A♥'),
  river:player('river',1,'Maya','asia-woman','7♦ 7♣ 3♠','A♦ A♠ 2♦ 2♣','9♣ 10♣ J♣ Q♣'),
  coast:player('coast',2,'Leo','young-man','8♦ 8♠','K♦ K♠ 5♣ 5♠','3♦ 4♦ 8♣ 10♦ J♦')
 };
 const table={id:'club-qa',docId:'club-qa',type:game,clubId:'main',hostUid:'river',cardGameVersion:1,seq:37,handN:6,
  status:'playing',street:4,players,turnUid:'preview',turnStartedAt:Date.now()-8000,chat:[],waitlist:[],
  settings:{stake:50,buyIn:500,maxPlayers:3,variant:'classic',jokers:false,deckSize:52},deckCount:7};
 let personal={seq:table.seq,handN:table.handN,top:players.preview.top,mid:players.preview.mid,bot:players.preview.bot,
   pending:cards('3♣ 9♦ 7♠'),disc:cards('2♠ 5♦ J♠')};
 players.preview.pending=hidden(3);
 if(game==='durak'){
  delete players.coast;
  for(const p of Object.values(players)){
   p.top=[];p.mid=[];p.bot=[];p.pending=[];p.cards=hidden(p.uid==='preview'?6:4);p.cardCount=p.cards.length;
  }
  Object.assign(table,{deckCount:23,defenderUid:'preview',attackerUid:'river',trumpSuit:'♦',trumpCard:cards('8♦')[0],
   discard:0,pot:1000,pairs:[{a:cards('9♣')[0],d:cards('J♣')[0]},{a:cards('9♥')[0],d:null}]});
  Object.assign(table.settings,{deckSize:36,maxPlayers:2});
  personal={seq:table.seq,handN:table.handN,cards:cards('7♣ 10♥ Q♠ K♥ A♣ J♦')};
 }
 const watchers=new Map();
 function notify(key){
  const fn=watchers.get(key);if(!fn)return;
  const data=key==='priv'?personal:table;
  fn({id:key==='priv'?actor.uid:table.id,exists:()=>true,data:()=>structuredClone(data),metadata:{fromCache:false}});
 }
 window.qaPrivateReads=[];
 window.fb.auth.currentUser=actor;
 window.fb.onIdTokenChanged=window.fb.onAuthStateChanged=()=>noop;
 window.fb.doc=(db,...parts)=>parts;
 window.fb.onSnapshot=(parts,...args)=>{
  if(!Array.isArray(parts)||parts[0]!=='tables'||parts[1]!==table.id)return noop;
  const key=parts[2]==='priv'?'priv':'pub';
  if(key==='priv'){window.qaPrivateReads.push(parts[3]);if(watching||parts[3]!==actor.uid)throw Error('Unauthorized private subscription')}
  watchers.set(key,args.find(a=>typeof a==='function'));queueMicrotask(()=>notify(key));
  return ()=>watchers.delete(key);
 };
 window.qaNextHand=()=>{
  table.seq++;table.handN++;table.street=0;
  for(const p of Object.values(players)){p.top=[];p.mid=[];p.bot=[];p.pending=hidden(p.uid==='preview'?5:0)}
  personal={seq:table.seq,handN:table.handN,disc:[],pending:cards('2♦ 6♥ 9♣ 10♠ A♠'),top:[],mid:[],bot:[]};
  notify('pub');notify('priv');
 };
 const props={tableDocId:table.id,user:actor,clubSettings:demoClub,onLeave:noop,showToast:noop};
 ReactDOM.createRoot(document.getElementById('root')).render(h('div',{className:'h-full w-full flex flex-col relative overflow-hidden pt-theme'},h(game==='ofc'?OFCTable:DurakTable,props)));
}

module.exports={mockClub};
if(require.main===module)
(async()=>{
 fs.mkdirSync('out',{recursive:true});
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--no-sandbox']});
 try{
  for(const [width,height] of [[412,915],[360,740],[1440,900]]){
   for(const [game,watch] of [['ofc',false],['durak',false],['ofc',true]]){
    const p=await b.newPage({viewport:{width,height},hasTouch:width<800,isMobile:width<800});
    const errors=[],name='CLUB-'+game.toUpperCase()+(watch?'-WATCH':'')+'-'+width;
    p.on('pageerror',e=>{errors.push(e.message);console.error(name,e.message,e.stack)});p.setDefaultTimeout(7500);
    await p.route('**/*',r=>{
     const u=new URL(r.request().url()),file=path.resolve(dir,'.'+u.pathname);
     if(u.host!=='test.invalid'||!file.startsWith(dir+'/'))return r.abort();
     if(u.pathname==='/review.js')return r.fulfill({contentType:'application/javascript',body:'('+mockClub.toString()+')('+JSON.stringify(game)+','+watch+');'});
     return fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file}):r.abort();
    });
    await p.goto('https://test.invalid/review.html?clubtest');
    const box=p.locator('.pt495-disc');
    await p.locator(game==='durak'?'.durak-hand button':'.ofc-opponent').first().waitFor();
    await p.waitForTimeout(700);
    await p.screenshot({path:'out/'+name+'.png'});
    if(game==='durak')assert.equal(await p.locator('.durak-hand button').count(),6);
    else if(watch){
     assert.equal(await p.locator('.ofc-opponent').count(),3);assert.equal(await box.count(),0);
     assert.deepEqual(await p.evaluate(()=>window.qaPrivateReads),[]);
    }else{
     assert.equal(await p.locator('.ofc-opponent').count(),2);
     const ok=await p.locator('.pt495-controls button').first().boundingBox();
     const playfield=await p.locator('.ofc-playfield').boundingBox();
     console.log('Confirm',ok,playfield);
     assert.ok(ok.y+ok.height<=playfield.y+playfield.height+1,'Confirm clipped');
     assert.ok((await p.locator('.ofc-playfield').textContent()).includes('/52)'));
     assert.equal(await box.count(),1);assert.equal(await box.isVisible(),true);
     assert.equal(await p.locator('.ofc-opponent .pt495-disc').count(),0);
     assert.deepEqual(await box.locator('b').evaluateAll(nodes=>nodes.map(x=>x.textContent)),['2♠','5♦','J♠']);
     assert.deepEqual(await p.evaluate(()=>window.qaPrivateReads),['preview']);
     const bounds=await box.boundingBox();
     console.log(name,'discard region',bounds);
     assert.ok(Math.abs(bounds.width-bounds.height)<2);assert.ok(bounds.width>0&&bounds.x>=-1&&bounds.x+bounds.width<=width+1&&bounds.y>=0&&bounds.y+bounds.height<=height+1);
     await p.evaluate(()=>window.qaNextHand());
     await p.waitForFunction(()=>document.querySelector('.pt495-disc')&&!document.querySelector('.pt495-disc b'));
    }
    assert.deepEqual(errors,[]);await p.close();console.log('Verified',name);
   }
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
