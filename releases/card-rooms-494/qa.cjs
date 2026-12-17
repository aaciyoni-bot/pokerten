const {chromium}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),dir=path.resolve('../site');
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
 try{
  for(const [width,height] of [[412,915],[360,740],[1440,900]]){
   for(const game of ['DURAK','OFC']){
    const p=await b.newPage({viewport:{width,height},hasTouch:width<800,isMobile:width<800});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
    await p.route('**/*',r=>{const u=new URL(r.request().url()),f=path.resolve(dir,'.'+u.pathname);return u.host==='test.invalid'&&f.startsWith(dir+'/')&&fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort()});
    await p.goto('https://test.invalid/review.html?world');
    await p.locator('[data-category='+game+']').click();
    await p.locator('.x-row[data-kind='+game+']').first().click();
    await p.getByRole('button',{name:/Join table/}).click();
    await p.locator('.w491-game').waitFor();
    // Joining fires the original versioned ready command without pressing READY.
    await p.waitForFunction(()=>window.calls.filter(x=>x.action==='ready').length===1);
    await p.locator('.w491-own .w491-card').first().waitFor();
    if(game==='DURAK'){
     await p.locator('.w491-own .w491-card').first().click();
     await p.getByRole('button',{name:'PLAY',exact:true}).click();
     await p.waitForFunction(()=>window.calls.some(x=>x.action==='play'&&x.cardId==='6♠'));
    }else{
     await p.locator('.w491-pending .w491-card').first().click();
     await p.getByRole('button',{name:'Place in top',exact:true}).first().click();
     assert.equal(await p.locator('.w491-pending .w491-card').count(),4);
     for(let i=0;i<4;i++){
      await p.locator('.w491-pending .w491-card').first().click();
      await p.getByRole('button',{name:'Place in bottom',exact:true}).first().click();
     }
     await p.getByRole('button',{name:'CONFIRM 5/5',exact:true}).click();
     await p.waitForFunction(()=>window.calls.some(x=>x.action==='place'&&Object.keys(x.placements).length===5));
    }
    await p.waitForTimeout(600);
    assert.equal(await p.evaluate(()=>window.calls.filter(x=>x.action==='ready').length),1);
    const dimensions=await p.locator('.w491-felt').evaluate(f=>({width:f.clientWidth,scroll:f.scrollWidth}));
    assert.ok(dimensions.scroll<=dimensions.width+2,JSON.stringify(dimensions));
    assert.deepEqual(errors,[]);
    await p.evaluate(g=>window.showHand495(g),game);
    await p.waitForFunction(g=>g==='OFC'?document.querySelectorAll('.pt495-disc b').length===3:document.querySelectorAll('.pt495-inhand').length===6,game);
    await p.waitForTimeout(850);
    await p.evaluate(async()=>{const image=new Image();image.src='assets/design/poker-deck-ivory.webp';await image.decode();if(image.naturalWidth===0)throw Error('Missing poker sheet')});
    assert.equal(await p.locator('.w491-card:disabled').first().evaluate(el=>getComputedStyle(el).opacity),'1');
    await p.screenshot({path:'out/'+game+'-'+width+'.png'});
    assert.ok(await p.locator('[data-printed-face]').first().evaluate(el=>getComputedStyle(el,'::after').backgroundImage.includes('poker-deck-ivory')));
    if(game==='OFC'){
      const box=p.locator('.pt495-disc');
      assert.equal(await box.count(),1);
      assert.deepEqual(await box.locator('b').allTextContents(),['2♠','5♦','J♠']);
      const bounds=await box.boundingBox();
      assert.ok(Math.abs(bounds.width-bounds.height)<2);assert.ok(bounds.x>0&&bounds.x+bounds.width<=width+1&&bounds.y>0&&bounds.y+bounds.height<=height);
      await p.evaluate(()=>window.showHand495('OFC',true));
      await p.locator('.pt495-rainbow').waitFor();
      await p.waitForTimeout(430);
      await p.screenshot({path:'out/RAINBOW-'+width+'.png'});
      assert.equal(await box.locator('b').count(),4);
    }
    assert.deepEqual(errors,[]);
    await p.close();
    console.log('Verified card-room mock:',game,width,height);
   }
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
