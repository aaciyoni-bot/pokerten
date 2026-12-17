const {chromium}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),dir=path.resolve('../site');
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});
 try {
  for(const [width,height] of [[360,740],[412,915],[1440,900]]){
   const p=await b.newPage({viewport:{width,height},hasTouch:width<800,isMobile:width<800});
   p.setDefaultTimeout(10000);
   await p.route('**/*',r=>{const u=new URL(r.request().url()),f=path.resolve(dir,'.'+u.pathname);return u.host==='test.invalid'&&f.startsWith(dir+'/')&&fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort()});
   await p.goto('https://test.invalid/review.html?world');
   await p.locator('.x-rewards img').first().waitFor();
   const results=await p.locator('.x-rewards img').evaluateAll(async images=>{
    const out=[];
    for(const im of images){
     await im.decode();
     const can=document.createElement('canvas');can.width=im.naturalWidth;can.height=im.naturalHeight;
     const ctx=can.getContext('2d');ctx.drawImage(im,0,0);
     const rgba=ctx.getImageData(0,0,can.width,can.height).data;
     let clear=0,opaque=0;for(let i=3;i<rgba.length;i+=4){if(rgba[i]===0)clear++;if(rgba[i]===255)opaque++}
     const rect=im.getBoundingClientRect(),button=im.closest('button');
     out.push({src:im.getAttribute('src'),clear,opaque,corner:rgba[3],visible:rect.width>1&&rect.height>1&&rect.left>=0&&rect.right<=innerWidth+1,bg:getComputedStyle(button).backgroundColor,blend:getComputedStyle(im).mixBlendMode});
    }return out;
   });
   console.log(width,JSON.stringify(results));
   assert.equal(results.length,3);
   for(const r of results){assert.match(r.src,/world490-(daily|spin|scratch)\.png$/);assert(r.clear>300&&r.opaque>100&&r.corner===0&&r.visible);assert.equal(r.bg,'rgba(0, 0, 0, 0)');assert.equal(r.blend,'normal')}
   // No wallet calls are sent to production (all requests are intercepted).
   await p.screenshot({path:'out/world-'+width+'.png'});
   await p.goto('https://test.invalid/review.html?lobby');
   await p.locator('.pt-genres button').first().waitFor();
   assert.equal(await p.locator('.x-rewards').count(),0);
   await p.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
