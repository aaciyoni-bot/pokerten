const {chromium}=require('playwright-core'), fs=require('node:fs'), path=require('node:path');
const assert=require('node:assert/strict'), dir=path.resolve('../site');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.BROWSER || '/usr/bin/google-chrome'});
 try {
  for(const [width,height] of [[360,740],[412,915],[1440,900]]) {
   const touch=width<800;
   const p=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch});
   const cdp=await p.context().newCDPSession(p);
   p.setDefaultTimeout(7000);
   const errors=[];
   p.on('pageerror',e=>{console.log('Page error',e.message);errors.push(e.message)});
   await p.route('**/*', r=>{
    const u=new URL(r.request().url()), f=path.resolve(dir,'.'+u.pathname);
    // A tab change normally navigates the review harness to a new document.
    // Hold this fixture in place to count the real click on the current page.
    if (u.host==='test.invalid' && u.pathname==='/review.js') {
      const body=fs.readFileSync(f,'utf8').replace('let el\nswitch(key)', 'props.setTab=()=>{};let el\nswitch(key)');
      return r.fulfill({body,contentType:'text/javascript; charset=utf-8'});
    }
    return u.host==='test.invalid' && f.startsWith(dir+'/') && fs.existsSync(f) && fs.statSync(f).isFile()
      ?r.fulfill({path:f}):r.abort();
   });
   const load=s=>p.goto('https://test.invalid/'+s);
   const point=async el=>{
    await el.scrollIntoViewIfNeeded();
    const r=await el.boundingBox();
    assert(r && r.width>0 && r.height>0);
    return {x:r.x+r.width/2,y:r.y+r.height/2};
   };
   const dispatch=(type,pt)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pt?[pt]:[]});
   const down=async pt=>{
    if(touch)return dispatch('touchStart',pt);
    await p.mouse.move(pt.x,pt.y);
    return p.mouse.down();
   };
   const up=()=>touch?dispatch('touchEnd'):p.mouse.up();
   const marks=()=>p.locator('[data-pt-down]').count();
   async function press(el,cancel=false) {
    const pt=await point(el);
    await el.evaluate(node=>{
     window.clicks=0; window.paint=null;
     if(!node.hasAttribute('data-test-count')) {
      node.setAttribute('data-test-count','');
      node.addEventListener('click',()=>window.clicks++,true);
     }
     node.addEventListener('pointerdown',()=>requestAnimationFrame(()=>{
      const css=getComputedStyle(node);
      window.paint=[node.hasAttribute('data-pt-down'),css.transitionDuration,css.transitionDelay,css.outlineStyle];
     }),{once:true});
    });
    await down(pt);
    await p.waitForFunction(()=>window.paint!==null);
    assert.deepEqual(await p.evaluate(()=>window.paint),[true,'0s','0s','solid'],String(el));
    assert.equal(await p.evaluate(()=>window.clicks),0,'down must not activate');
    if(cancel)await dispatch('touchCancel');else await up();
    assert.equal(await marks(),0,'stuck feedback');
    assert.equal(await p.evaluate(()=>window.clicks),cancel?0:1,String(el));
   }
   await load('review.html?world');
   const my=p.locator('.ww-my-clubs').first();
   if(touch)await press(my,true);
   await press(my);
   await my.focus();await my.press('Enter');
   assert.equal(await p.evaluate(()=>window.clicks),2,'keyboard click');
   const scratch=p.getByRole('button',{name:'Scratch & Win',exact:true});
   await press(scratch);
   const canvas=p.locator('.wb-panel.scratch canvas');
   await canvas.waitFor();
   assert.equal(await canvas.evaluate(e=>getComputedStyle(e).touchAction),'none');
   assert.equal(await p.evaluate(()=>window.scratchCalls.filter(x=>x==='scratch').length),0);
   console.log('WORLD first frame, release, keyboard, scratch',width);
   await load('review.html?lobby');
   const tab=p.locator('.pt-club-genres button').first();
   await press(tab);
   console.log('Club lobby button',width);
   await load('review.html?login');
   await p.locator('button.login-button').first().waitFor();
   if(touch)await press(p.locator('button.login-button').first(),true);
   // Use isolated controls to exercise pending, drag, scroll and game action styles.
   await p.evaluate(()=>{
    const box=document.createElement('section');
    box.id='test-panel';
    box.style='position:fixed;inset:0;z-index:2147483647;background:black;overflow:auto;touch-action:pan-y';
    box.innerHTML='<div class="poker-action-buttons"><button class="btn-fold transition-transform" id="fold">FOLD</button></div>'+
     '<button disabled>Off</button><button aria-busy="true">Busy</button>'+
     '<button style="touch-action:none">Card</button><input type="range" style="touch-action:none">'+
     '<div class="tbl-row" style="height:75px">Table</div><div style="height:1600px"></div>';
    document.body.append(box);
   });
   const field=s=>p.locator('#test-panel '+s);
   await press(field('#fold'));
   for(const sel of [':disabled','[aria-busy]','button[style]','input']) {
    const item=field(sel);
    await down(await point(item));
    assert.equal(await marks(),0,sel);
    await up();
   }
   if(touch){
    const row=field('.tbl-row'), pt=await point(row);
    await row.evaluate(e=>{window.entries=0;e.onclick=()=>window.entries++});
    await down(pt);assert.equal(await marks(),1);
    for(const distance of [10,25,40,60])await dispatch('touchMove',{x:pt.x,y:pt.y-distance});
    assert.equal(await marks(),0);await up();
    await p.waitForFunction(()=>document.querySelector('#test-panel').scrollTop>0);
    assert.equal(await p.evaluate(()=>window.entries),0,'scroll must not join a table');
   }
   console.log('Pending, card, slider, scroll and action guard checks',width);
   for(const name of ['index','world483','table']){
    const page='casino/test-'+name+'.html';
    if(!fs.existsSync(path.join(dir,page))) continue;
    await load(page);
    await press(p.locator('#action'));
    console.log('Casino document styles and feedback',name,width);
   }
   assert.deepEqual(errors,[]);
   await p.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
