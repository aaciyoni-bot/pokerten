// Read-only views on isolated, synthetic accounts. No connection to production.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),dir=path.resolve('../site');
const {mockClub}=require('./clubqa.cjs');
function viewer(){
 const actor=fb.auth.currentUser;
 Object.assign(actor,{email:'example@test.invalid',emailVerified:true});
 window.inputs=[];window.mode='ok';
 window.grant=(yes,generation=1)=>{
  fb.viewerGrant=yes?{uid:actor.uid,email:actor.email,god:true,generation,expiresAt:Date.now()+60000}:null;
  dispatchEvent(new Event('pokerten-access-changed'));
 };
 grant(false);
 const original=fb.fx;
 fb.fx=async(name,d)=>{
  if(d.op!=='cardPeek'&&name!=='pkCardPeek'){
   const result=await original(name,d);
   if(name==='pkWorld')result.worldFeatures={cards:1,cardPeek:1};
   return result;
  }
  inputs.push(d);
  if(mode==='deny')throw Error('no access');
  const faces=[{id:'K1',v:13,suit:'♠'},{id:'K2',v:13,suit:'♦'}];
  let reply;
  if(name==='pkWorld'){
   reply={...d,game:table.game,players:[{id:'other',pending:faces,cards:faces,top:[],mid:[],bot:[]}],deck:faces};
   if(mode==='stale')reply.version='old';
  }else{
   const players=structuredClone(qaClub.players);Object.assign(players.preview,qaPersonal,{disc:[]});
   if(qaClub.type==='ofc')players.river.pending=faces;else players.river.cards=faces;
   reply={seq:qaClub.seq,handN:qaClub.handN,players,deck:faces,pairs:qaClub.pairs};
   if(mode==='stale')reply.seq--;
  }
  if(mode==='delay')await new Promise(res=>window.flushPeek=res);
  return reply;
 };
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--no-sandbox']});
 try{
 for(const club of [true,false])for(const game of ['DURAK','OFC']){
  const p=await browser.newPage({viewport:{width:360,height:740},hasTouch:true,isMobile:true});
  const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});p.setDefaultTimeout(7500);
  const setup='('+viewer.toString()+')();';
  await p.route('**/*',r=>{
   const url=new URL(r.request().url()),file=path.resolve(dir,'.'+url.pathname);
   if(url.host!=='test.invalid'||!file.startsWith(dir+'/'))return r.abort();
   if(url.pathname==='/review.js'){
    let body=setup+fs.readFileSync(file,'utf8');
    if(club)body='('+mockClub.toString().replace(' const props=', ' window.qaClub=table;window.qaPersonal=personal;'+setup+' const props=')+')('+JSON.stringify(game.toLowerCase())+',false);';
    return r.fulfill({contentType:'application/javascript',body});
   }
   return fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file}):r.abort()
  });
  await p.goto('https://test.invalid/review.html?world');
  if(!club){
   await p.locator('[data-category='+game+']').click();
   await p.locator('.x-row[data-kind='+game+']').first().click();
   await p.getByRole('button',{name:/Join table/}).click();
   await p.locator('.w491-own .w491-card').first().waitFor();
   await p.evaluate(g=>showHand495(g),game);
   await p.locator(game==='OFC'?'.pt495-disc b':'.pt495-inhand:nth-child(6)').first().waitFor();
  }else await p.locator(game==='OFC'?'.ofc-hero-board':'.durak-hand').waitFor();
  const eye=p.locator('[aria-label="GOD MODE"]'),view=p.locator(!club?'.pt497-watch':game==='OFC'?'.ofc-opponent .space-y-0\\.5 .ofc-card':'.durak-face-up .card-face').first();
  const count=()=>p.evaluate(()=>inputs.length);
  assert.equal(await eye.count(),0);assert.equal(await count(),0);
  if(club&&game==='OFC')await p.locator('.ofc-options summary').click();
  await p.evaluate(()=>grant(true));await eye.waitFor();assert.equal(await count(),0);
  await eye.tap();await view.waitFor({state:'attached'});assert.equal(await count(),1);
  if(!club)assert.equal(await view.locator('.w491-card').count(),4);
  if(game==='OFC')assert.deepEqual(await p.locator('.pt495-disc b').allTextContents(),['2♠','5♦','J♠']);
  await eye.tap();await view.waitFor({state:'detached'});
  for(const mode of ['stale','deny','delay']){
   const before=await count();
   await p.evaluate(m=>{window.mode=m},mode);await eye.tap();
   await p.waitForFunction(n=>window.inputs.length===n+1,before);
   if(mode==='delay'){
    await p.evaluate(()=>{grant(false);flushPeek()});await eye.waitFor({state:'detached'});
    await p.evaluate(()=>grant(true,2));await eye.waitFor();
   }
   await p.waitForTimeout(150);assert.equal(await view.count(),0);
   if(club&&mode!=='delay')await eye.tap();
  }
  assert.equal(await eye.getAttribute('aria-pressed'),'false');
  assert.deepEqual(errors,[]);await p.close();console.log('Opt-in, deny, stale and revoke passed',club?'Club':'WORLD',game);
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
