const {chromium}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),dir=path.resolve('../site');
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});
 try{
  for(const [width,height] of [[360,740],[412,915],[1440,900]]){
   const mobile=width<800,p=await b.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile});
   p.setDefaultTimeout(10000);p.on('pageerror',e=>console.log('PAGE ERROR',e.message));
   await p.route('**/*',r=>{const u=new URL(r.request().url()),f=path.resolve(dir,'.'+u.pathname);return u.host==='test.invalid'&&f.startsWith(dir+'/')&&fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort()});
   const count=()=>p.evaluate(()=>window.scratchCalls.filter(x=>x==='scratch').length);
   const open=async(preview=false)=>{
    await p.goto('https://test.invalid/review.html?world'+(preview?'&previewScratch':''));
    await p.getByRole('button',{name:'Scratch & Win',exact:true}).click();
    const c=p.locator('.wb-panel.scratch canvas');await c.waitFor();
    await p.getByText('Rub the silver strip to reveal',{exact:true}).waitFor();
    assert.equal(await p.getByRole('button',{name:'START SCRATCHING',exact:true}).count(),0);
    assert.equal(await count(),0);return c;
   };
   const drag=async(c,mobile)=>{
    const r=await c.boundingBox();assert(r&&r.width>100);
    const pt=(x,y)=>({x:r.x+x*r.width/790,y:r.y+y*r.height/518});
    // Click outside the foil first: no reward consumed.
    let o=pt(20,20);if(mobile)await p.touchscreen.tap(o.x,o.y);else await p.mouse.click(o.x,o.y);
    assert.equal(await count(),0,'outside tap must not start the reward');
    const coords=[];
    for(const off of [-34,0,34])for(let x=200;x<=620;x+=18)coords.push(pt(x,282-(x-410)*.168+off));
    if(mobile){
     const cdp=await p.context().newCDPSession(p);
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[coords[0]]});
     for(const q of coords.slice(1))await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[q]});
     await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
    }else{
     await p.mouse.move(coords[0].x,coords[0].y);await p.mouse.down();
     for(const q of coords.slice(1))await p.mouse.move(q.x,q.y);await p.mouse.up()
    }
   };
   let c=await open();await drag(c,mobile);
   await p.locator('.wb-panel.scratch[data-stage=done]').waitFor();
   assert.equal(await count(),1);assert.equal((await p.locator('.wb-prize').innerText()).trim(),'1,500');
   await p.getByText('WORLD chips added',{exact:true}).waitFor();
   await p.waitForFunction(()=>document.querySelector('.x-head')?.innerText.includes('14,000'));
   // Preview after a cooldown is still scratchable but cannot claim.
   c=await open(true);await p.getByText('Preview only | No chips awarded',{exact:true}).waitFor();
   await drag(c,mobile);await p.locator('.wb-panel.scratch[data-stage=done]').waitFor();assert.equal(await count(),0);
   await p.getByText('Preview result',{exact:true}).waitFor();
   // A keyboard user can scratch via the card itself, not an extra start button.
   c=await open();await c.focus();await c.press('Enter');await p.locator('.wb-panel.scratch[data-stage=done]').waitFor();assert.equal(await count(),1);
   await p.getByRole('button',{name:'Done',exact:true}).click();
   await p.getByRole('button',{name:'Daily gift',exact:true}).click();await p.getByRole('button',{name:'OPEN GIFT',exact:true}).waitFor();await p.getByRole('button',{name:'Close',exact:true}).click();
   await p.getByRole('button',{name:'Daily spin',exact:true}).click();await p.getByRole('button',{name:/^(TRY SPIN|SPIN)$/i}).waitFor();
   console.log('Direct scratch, no premature claim, one credit, preview, keyboard, gift/spin retained',width);await p.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
