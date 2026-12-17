const {chromium}=require('playwright-core'), fs=require('node:fs'), path=require('node:path');
const assert=require('node:assert/strict'), dir=path.resolve('../site');
const original=fs.readFileSync(path.join(dir,'review.js'),'utf8');
// Serve a private copy of the offline props. Do not change the normal fixtures.
const fixture=original.replace(/let el\s*switch\(key\)/, `
window.resumeCalls=[];
props.onJoinPoker=t=>window.resumeCalls.push(['join',t.docId]);
const mockFx=window.fb.fx;
window.fb.fx=async(name,args)=>{
 if(name==='pkWorld' && location.search.includes('worldSeat')){
   const res=await mockFx(name,args);
   if(args.op==='lobby')return {...res,seat:{id:'world42',pool:'PLO62',table:'PLO6',stack:100}};
   if(args.op==='table')window.resumeCalls.push(['table',args.seatId]);
   return res;
 }
 if(name!=='pkLeave')return mockFx(name,args);
 window.resumeCalls.push(['leave',args.tableId]);
 return {};
};
const me={uid:user.uid,name:user.name,seat:4,stack:100};
tables[1].players[user.uid]={...me};
if(location.search.includes('multi')){
 tables[2].players[user.uid]={...me};
 tables[2].tournamentId='tour1';
 props.tournaments.push({id:'tour1',clubId:'main',status:'running',name:'Test tournament',players:{[user.uid]:{tableId:'t2'}}});
}
let el
switch(key)`);
assert.notEqual(fixture,original,'Missing offline props insertion point');
(async()=>{
 fs.mkdirSync('out',{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.BROWSER || '/usr/bin/google-chrome'});
 try{
  for(const [width,height] of [[320,680],[360,740],[412,915],[1440,900]]){
   const touch=width<800, p=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch});
   p.setDefaultTimeout(7000);
   const errors=[];
   p.on('pageerror',e=>{console.log('Page error',e.message);errors.push(e.message)});
   await p.route('**/*',r=>{
    const u=new URL(r.request().url()),f=path.resolve(dir,'.'+u.pathname);
    if(u.host!=='test.invalid'||!f.startsWith(dir+'/'))return r.abort();
    if(u.pathname==='/review.js')return r.fulfill({body:fixture,contentType:'text/javascript; charset=utf-8'});
    return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort();
   });
   const press=el=>touch?el.tap():el.click();
   const calls=()=>p.evaluate(()=>window.resumeCalls);
   for(const multi of [false,true]){
    await p.goto('https://test.invalid/review.html?lobby'+(multi?'&multi':''));
    const cards=p.locator('[data-resume-table]'), card=p.locator('[data-resume-table="t1"][role="group"]');
    const go=card.locator('button.pt-resume-go'), exit=card.locator('button.pt-resume-exit');
    await go.waitFor({state:'visible'});
    await p.evaluate(()=>document.fonts.ready);
    await card.scrollIntoViewIfNeeded();
    await p.screenshot({path:'out/return-'+width+(multi?'-multi':'')+'.png'});
    assert.equal(await cards.count(),multi?2:1);
    assert.match(await card.locator('.pt-resume-title').textContent(),/PLO6\s*·\s*2\/4/);
    assert.match(await card.locator('.pt-resume-meta').textContent(),/Seat reserved\s*·\s*Stack\s+100\b/i);
    assert.ok(await exit.isVisible());
    const issues=await cards.evaluateAll(nodes=>{
     const problems=[];
     const intersects=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;
     for(const [i,node] of nodes.entries()){
      const r=node.getBoundingClientRect();
      if(r.left< -1||r.right>innerWidth+1||node.scrollWidth>node.clientWidth+1)problems.push(['card overflow',i]);
      if(i&&intersects(r,nodes[i-1].getBoundingClientRect()))problems.push(['cards overlap',i]);
      const parts=[...node.querySelectorAll('.pt-resume-title,.pt-resume-meta,.pt-resume-go,.pt-resume-exit')];
      for(const [j,el] of parts.entries()){
       const b=el.getBoundingClientRect();
       if(!b.width||!b.height||b.left<r.left-1||b.right>r.right+1||b.top<r.top-1||b.bottom>r.bottom+1)problems.push(['outside card',i,el.className]);
       if(!i&&el.clientWidth&&el.scrollWidth>el.clientWidth+1)problems.push(['clipped',el.className]);
       if(parts.slice(j+1).some(x=>intersects(b,x.getBoundingClientRect())))problems.push(['overlap',i,el.className]);
      }
     }
     return problems;
    });
    assert.deepEqual(issues,[],width+'px '+JSON.stringify(issues));
    await press(go);
    assert.deepEqual(await calls(),[['join','t1']]);
    await press(exit);
    await p.waitForFunction(()=>window.resumeCalls.length>=2);
    const expected=[['join','t1'],['leave','t1']];
    if(multi){
     const tour=p.locator('[data-resume-table="t2"][role="group"]');
     assert.equal(await tour.locator('.pt-resume-exit').count(),0);
     await press(tour.locator('button.pt-resume-go'));
     expected.push(['join','t2']);
    }
    assert.deepEqual(await calls(),expected);
    assert.deepEqual(errors,[]);
   }
   await p.goto('https://test.invalid/review.html?world&worldSeat');
   const world=p.locator('[data-resume-table="world42"]');
   await world.waitFor();
   assert.equal(await world.locator('.pt-resume-title').innerText(),'PLO6 · 2/4');
   assert.equal(await world.locator('.pt-resume-exit').count(),0);
   await world.scrollIntoViewIfNeeded();
   await p.screenshot({path:'out/return-'+width+'-world.png'});
   await press(world.locator('.pt-resume-go'));
   assert.deepEqual(await calls(),[['table','world42']]);
   assert.deepEqual(errors,[]);
   await p.close();
   console.log('Return to table OK',width);
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
