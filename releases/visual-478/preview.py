"""Render the actual React component without any live accounts or backend writes."""
import sys,re,os,json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
base=Path(sys.argv[1]).resolve(); out=Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
fixture=r"""
const h=React.createElement;
const user={uid:'visual-test',username:'Alex Morgan',playerId:'P000000000',role:'player',status:'approved'};
window.fb={auth:{currentUser:{uid:user.uid}},fx:async()=>({}),db:{},doc:()=>({})};
window.PokerAppUpdate={version:478,check:async()=>{window.checked=true;return 'Already up to date';}};
const clubs=[{id:'visualclub1',name:'NETABEL',ownerUid:'demo',unionBadge:{id:'demo-union',role:'master'}},{id:'visualclub2',name:'Club Two',ownerUid:'demo',logo:'assets/brand/orbital-icon192.png'}];
const mems=clubs.map(c=>({clubId:c.id,uid:user.uid,status:'approved',balance:138855.305,role:'player'}));
const cards={visualclub1:{id:'demo-union',role:'master',playingNow:0,openTables:12,totalPlayers:99},visualclub2:{playingNow:3,openTables:2,totalPlayers:11}};
window.PokerUnions.useCards=()=>({data:cards,error:null,retry:()=>{}});
window.renderPicker=()=>root.render(h('div',{className:'h-full w-full flex flex-col relative overflow-hidden pt-theme'},h(ClubsView,{user,clubs,myMems:mems,directoryReady:true,onEnter:c=>{window.entered=c.name},onWorld:()=>{window.world=true},showToast:()=>{}})));
window.previewLaunch=()=>root.render(h(PokerLaunchBrand,{notice:'Connecting…'}));
window.renderPicker();
"""
def html(src,web):
    s=re.sub(r'<script type="module"(?: src="[^"]+")?>.*?</script>','',src,flags=re.S)
    s=re.sub(r'<script src="assets/js/(?:app|native)-update.js[^>]+></script>','',s)
    s=s.replace('<script src="https://cdn.tailwindcss.com"></script>','<link rel="stylesheet" href="vendor/tailwind.css"><script>window.tailwind={}</script>')
    s=s.replace('https://unpkg.com/react@18/umd/react.production.min.js','vendor/react.js').replace('https://unpkg.com/react-dom@18/umd/react-dom.production.min.js','vendor/react-dom.js').replace('https://cdnjs.cloudflare.com/ajax/libs/tone/14.8.49/Tone.js','vendor/tone.js').replace('https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css','vendor/fontawesome/css/all.min.css')
    assert s.count('root.render(React.createElement(PokerLaunch));')==1
    return s.replace('root.render(React.createElement(PokerLaunch));',fixture)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/google-chrome'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    for platform,w,h in [('android',360,640),('android',390,844),('ios',390,844),('ios',430,932)]:
        web=platform=='ios'
        ua='Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1' if web else 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Mobile Safari/537.36'
        pg=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,is_mobile=True,has_touch=True,user_agent=ua,reduced_motion='reduce')
        pg.add_init_script("Object.defineProperty(navigator,'standalone',{get:()=>true});")
        errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
        doc=html((base/('web-index.html' if web else 'index.html')).read_text(),web)
        def route(r):
            u=urlparse(r.request.url)
            if u.netloc!='preview.test':return r.abort()
            if u.path=='/':return r.fulfill(body=doc,content_type='text/html')
            f=base/u.path.lstrip('/')
            if f.is_file():return r.fulfill(path=f)
            r.abort()
        pg.route('**/*',route);pg.goto('https://preview.test/',wait_until='domcontentloaded')
        pg.locator('.pt478-wordmark img').wait_for(timeout=12000)
        pg.locator('.cl-card-active .pt478-club-face').wait_for(timeout=12000)
        pg.wait_for_timeout(450)
        shot=out/(f'{platform}-{w}x{h}.png');pg.screenshot(path=shot)
        measurements=pg.evaluate("""()=>{const rect=s=>{const e=document.querySelector(s),r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,b:r.bottom,scroll:e.scrollHeight,client:e.clientHeight}};return {logo:rect('.pt478-wordmark img'),wallet:rect('.pt478-wallet'),front:rect('.cl-card-active .blue-club-orb'),footer:rect('.pt478-footer'),picker:rect('.pt-picker-478'),loaded:document.querySelector('.pt478-wordmark img').naturalWidth,wide:document.documentElement.scrollWidth}}""")
        print(platform,w,h,json.dumps(measurements),flush=True)
        assert measurements['loaded']>0 and measurements['logo']['w']>=165,measurements
        assert measurements['front']['w']>=w*.68 and measurements['front']['h']>=150,measurements
        assert measurements['wide']<=w+1,measurements
        assert measurements['front']['b']<=measurements['footer']['y']+1,measurements
        assert measurements['footer']['b']<=h+5 or (h==640 and measurements['footer']['b']<=h+100),measurements
        assert pg.locator('.cl-card-active .pt478-club-brand').inner_text()=='NETABEL'
        pg.locator('.cl-card-active .blue-club-orb').click();assert pg.evaluate('window.entered')=='NETABEL'
        pg.get_by_role('button',name='Show Club Two',exact=True).click()
        pg.locator('.cl-card-active .pt478-club-brand').filter(has_text='Club Two').wait_for(timeout=5000)
        pg.get_by_role('button',name='Version 478. Check for updates').click()
        pg.get_by_text('Already up to date',exact=True).wait_for(timeout=3000)
        if web:
            pg.locator('.pt478-world').click();assert pg.evaluate('window.world')==True
        pg.evaluate('previewLaunch()');pg.locator('.launch-brand img').wait_for(timeout=5000)
        assert pg.locator('video').count()==0 and pg.locator('.launch-brand img').evaluate('(e)=>e.naturalWidth')>0
        pg.screenshot(path=out/f'{platform}-{w}x{h}-launch.png')
        assert not errors,errors
        pg.close()
    browser.close()
