// Exercise real pointer events on the mounted game views with local-only table data.
const {chromium}=require('playwright-core'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), {mockClub}=require('./clubqa.cjs');
const dir=path.resolve('../site');

async function mount(page,club) {
  await page.route('**/*',route=>{
    const u=new URL(route.request().url()), file=path.resolve(dir,'.'+u.pathname);
    if(u.host!=='test.invalid'||!file.startsWith(dir+'/'))return route.abort();
    if(club&&u.pathname==='/review.js')return route.fulfill({
      contentType:'application/javascript',body:'('+mockClub.toString()+')("ofc",false);'
    });
    return fs.existsSync(file)&&fs.statSync(file).isFile()?route.fulfill({path:file}):route.abort();
  });
  await page.goto('https://test.invalid/review.html?world');
  if(club) {
    await page.locator('.ofc-own-board').waitFor();
    await page.evaluate(()=>{
      const fx=window.fb.fx, sent=[];
      window.qaMoves=()=>sent;
      window.fb.fx=async (name,data)=>{
        if(name==='pkCardGame'&&data.op==='confirm')sent.push(data.stage);
        return fx(name,data);
      };
    });
  } else {
    await page.locator('[data-category=OFC]').click();
    await page.locator('.x-row[data-kind=OFC]').first().click();
    await page.getByRole('button',{name:/Join table/}).click();
    await page.locator('.w491-pending button').first().waitFor();
    await page.evaluate(()=>{
      window.qaMoves=()=>window.calls.filter(c=>c.action==='place').map(c=>c.placements);
      window.showHand495('OFC');
      window.qaNextHand=()=>{
        table={...table,handId:'opening',version:'6',street:0,myDiscards:[],need:5,
          pending:['2♦','6♥','9♣','10♠','A♠'].map(id=>({id,suit:id.slice(-1),v:id==='A♠'?14:parseInt(id)})),
          players:table.players.map(p=>({...p,top:[],mid:[],bot:[]}))};
      };
    });
  }
  await page.waitForFunction(()=>document.querySelectorAll('.pt495-disc b').length===3);
}

async function gestures(page,club,touch) {
  const cdp=await page.context().newCDPSession(page);
  const hand=club?'.ofc-own-board button[aria-pressed]':'.w491-pending .w491-card';
  const row=k=>club?'[data-ofc-row='+k+']':'.own-board [data-row='+k+']';
  const rows=['top','mid','bot'].map(row);
  const face=club?'.ofc-card':'.w491-card';
  const from=rank=>hand+'[aria-label^="'+(club?'Select ':'')+rank+' "]';
  const at=(k,i)=>row(k)+' > :nth-child('+i+')';
  const confirm=club?'.pt495-controls button:first-child':'.w491-controls .primary';
  const reset=club?'.pt495-controls button:nth-child(2)':'.w491-controls button:first-child';
  const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const point=async (selector,edge)=>{
    const b=await page.locator(selector).boundingBox();
    assert.ok(b,'Missing target '+selector);
    return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+(edge?b.height-2:b.height/2))};
  };
  const tap=async selector=>{
    const {x,y}=await point(selector);
    // Use a real finger dwell. Back-to-back synthetic down/up can skip Chromium's click.
    if(touch){await send('touchStart',{x,y});await page.waitForTimeout(55);await send('touchEnd')}else await page.mouse.click(x,y);
    await settle();
  };
  const send=(type,pt)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pt?[{...pt,id:1}]:[]});
  async function drag(source,target,mode='') {
    const a=await point(source), b=await point(target,mode==='edge');
    if(touch)await send('touchStart',a);
    else {await page.mouse.move(a.x,a.y);await page.mouse.down()}
    const n=mode==='edge'?1:2;
    for(let i=1;i<=n;i++){
      const pt={x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n};
      if(touch)await send('touchMove',pt);else await page.mouse.move(pt.x,pt.y);
    }
    if(touch&&mode!=='edge')await page.waitForTimeout(45);
    if(touch)await send(mode==='cancel'?'touchCancel':'touchEnd');else await page.mouse.up();
    await settle();
  }
  let opening=false;
  async function check(board,pending) {
    const data=await page.evaluate(({hand,rows,face,confirm})=>{
      const list=sel=>[...document.querySelectorAll(sel)];
      const rank=e=>e.dataset.ofcRank||e.getAttribute('aria-label').replace(/^Select /,'').split(' ')[0];
      return {
        rows:rows.map(sel=>list(sel+' '+face).map(rank).join('')),
        hand:list(hand).map(rank).sort().join(''),
        disc:list('.pt495-disc b').map(e=>e.textContent),
        ready:!document.querySelector(confirm).disabled, moves:window.qaMoves().length
      };
    },{hand,rows,face,confirm});
    assert.deepEqual(data,{rows:board,hand:pending,disc:opening?[]:['2♠','5♦','J♠'],
      ready:opening?!pending:pending.length===1,moves:opening?1:0});
  }
  const end=(top,mid,rest)=>check(['QQ'+top,'KK66'+mid,'4810JA'],rest);
  const top=at('top',3),mid=at('mid',5);
  await page.waitForTimeout(400);
  await end('','','379');
  // Exercise native touch both with and without compatibility clicks.
  if(touch && page.viewportSize().width===360)await page.evaluate(()=>{
    window.addEventListener('click',e=>{
      if(e.detail>0&&e.target.closest('[data-movable], [data-ofc-stage], [data-ofc-tray] button, .w491-controls, .pt495-controls')){
        e.preventDefault();e.stopImmediatePropagation();
      }
    },true);
  });
  for(const target of [at('top',1),at('bot',1),'.pt495-disc',club?'.ofc-opponent:first-child':'.w491-opponents']) {
    await drag(from('3'),target);await end('','','379');
  }
  if(touch){await drag(from('3'),top,'cancel');await end('','','379')}
  await drag(from('3'),top);await end('3','','79');
  await drag(from('9'),top);await end('9','','37'); // already full row
  await drag(from('7'),mid);await end('9','7','3');
  await drag(from('3'),top);await end('3','7','9'); // placement quota met
  await tap(from('9'));await tap(mid);await end('3','9','7');
  await drag(top,mid);await end('9','3','7');
  await tap(top);await end('','3','79');
  await tap(reset);await end('','','379');
  await drag(from('3'),top);await drag(from('7'),mid);
  await drag(from('9'),top);await drag(top,mid);await end('7','9','3');
  await tap(confirm);
  await page.waitForFunction(()=>window.qaMoves().length>0);
  assert.deepEqual(await page.evaluate(()=>window.qaMoves()),[{'7♠':'top','9♦':'mid'}]);

  opening=true;
  await page.evaluate(()=>window.qaNextHand());
  await page.waitForFunction(sel=>document.querySelectorAll(sel).length===5,hand);
  await page.waitForTimeout(400);
  const positions=()=>page.evaluate(rows=>rows.map(sel=>document.querySelector(sel).getBoundingClientRect().top),rows);
  const before=await positions();
  await drag(from('10'),at('mid',1));
  await drag(from('A'),at('top',1),'edge'); // 2px inside TOP with a staged card immediately below
  await check(['A','10',''],'269');
  await drag(from('9'),at('bot',1));await drag(from('6'),at('bot',2));
  await drag(at('bot',1),at('bot',2));await check(['A','10','69'],'2');
  await drag(from('2'),at('top',2));await check(['A2','10','69'],'');
  await page.waitForTimeout(300);
  const after=await positions();
  assert.ok(after.every((y,i)=>Math.abs(y-before[i])<2),'Rows shifted '+JSON.stringify({before,after}));
  await tap(reset);await check(['','',''],'10269A');
  await cdp.detach();
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu']});
  try {
    for(const [width,height] of [[360,740],[412,915],[1440,900]]){
      for(const club of [true,false]){
        const touch=width<800, errors=[];
        console.log('Testing OFC swaps',club?'CLUB':'WORLD',width,height,touch?'touch':'mouse');
        const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
        page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
        try {await mount(page,club);await gestures(page,club,touch);assert.deepEqual(errors,[])}
        finally {if(errors.length)console.error(errors);await page.close()}
      }
    }
    console.log('OFC gesture checks passed');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
