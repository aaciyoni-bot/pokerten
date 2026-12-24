"""Exercise only synthetic tables from the exact release. All network requests
are intercepted. Test WebKit under iPhone UA/touch and Chromium on Android/desktop."""
from pathlib import Path
from urllib.parse import urlsplit
import sys,re,json,os
from playwright.sync_api import sync_playwright
HERE=Path(__file__).resolve().parent
base=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2]);out.mkdir(exist_ok=True,parents=True)
mock=(HERE/'mock.js').read_text()
def fixture(index):
 s=index.read_text();s=s[:s.index('function PokerLaunchBrand(')]+mock+'\n</script></body></html>'
 s=re.sub(r'<script type="module".*?</script>','',s,flags=re.S)
 s=re.sub(r'<script src="assets/js/(?:app|native)-update[^>]+></script>','',s)
 s=re.sub(r'<link [^>]*href="https://fonts[^>]*>','',s)
 for url,local in [('https://unpkg.com/react@18/umd/react.production.min.js','vendor/react.js'),('https://unpkg.com/react-dom@18/umd/react-dom.production.min.js','vendor/react-dom.js'),('https://cdnjs.cloudflare.com/ajax/libs/tone/14.8.49/Tone.js','vendor/tone.js'),('https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css','vendor/fontawesome/css/all.min.css')]:
  s=s.replace(url,local)
 s=s.replace('<script src="https://cdn.tailwindcss.com"></script>','<link rel="stylesheet" href="vendor/tailwind.css"><script>window.tailwind={}</script>')
 return s
def open_page(browser,filename,ua,w,h,touch,opts):
 c=browser.new_context(viewport={'width':w,'height':h},device_scale_factor=1,is_mobile=touch,has_touch=touch,service_workers='block',user_agent=ua)
 html=fixture(filename)
 def serve(r):
  u=urlsplit(r.request.url)
  if u.netloc!='qa.invalid':return r.abort()
  if u.path=='/':return r.fulfill(content_type='text/html; charset=utf-8',body=html)
  for root in ([base.parent/'native',base] if filename.parent==base.parent/'native' else [base,base.parent/'native']):
   f=(root/u.path.lstrip('/')).resolve()
   if f.is_relative_to(root) and f.is_file():return r.fulfill(path=f)
  r.abort()
 c.route('**/*',serve);p=c.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script('localStorage.setItem("pkUiLanguage","en");window.qaOptions='+json.dumps(opts))
 p.goto('https://qa.invalid/',wait_until='domcontentloaded')
 p.locator('.poker-seat[data-player-uid]').first.wait_for(timeout=15000)
 p.locator('.poker-seat-hero .poker-hole-cards .card-face').first.wait_for(state='visible',timeout=15000)
 p.wait_for_timeout(400)
 return c,p,errors
def available(p):
 return p.locator('.poker-table-tools').first.evaluate("""tools=>{
 const row=tools.firstElementChild, badge=row.querySelector('.poker-menu-wait-count'), add=row.querySelector('.multi-add'), god=row.querySelector('[aria-label="Toggle GOD view"]'), menu=row.querySelector('[aria-label="Table menu"]');
 const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
 const hit=e=>{if(!e)return true;const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
 const boxes=[...row.children].filter(e=>e!==badge).map(e=>({name:e.className,rect:rect(e)}));
 return {badge:rect(badge),count:badge?.textContent?.trim(),mode:badge&&getComputedStyle(badge).position,
 visibility:badge&&getComputedStyle(badge).visibility,opacity:badge&&getComputedStyle(badge).opacity,
 menu:rect(menu),add:rect(add),god:rect(god),menuHit:hit(menu),addHit:hit(add),godHit:hit(god),
 row:rect(row),tools:rect(tools),boxes,width:innerWidth,height:innerHeight};
 }""")
def overlap(a,b):
 if not a or not b:return 0
 return max(0,min(a['right'],b['right'])-max(a['x'],b['x']))*max(0,min(a['bottom'],b['bottom'])-max(a['y'],b['y']))
def assert_layout(g,expected,god):
 assert g['badge'] and g['count']==str(expected),g
 a=g['badge']
 assert g['mode']=='static' and g['visibility']=='visible' and float(g['opacity'])==1,g
 assert a['w']>=26 and a['h']>=22 and a['x']>=0 and a['right']<=g['width']+.5 and a['y']>=0 and a['bottom']<=g['height']+.5,g
 assert a['x']>=g['row']['x']-.5 and a['right']<=g['row']['right']+.5,g
 assert all(overlap(a,b['rect'])<1 for b in g['boxes']),g
 assert g['menuHit'] and g['addHit'] and (not god or g['god'] and g['godHit']),g
 assert g['menu']['w']>=32 and g['add']['w']>=32,g
 assert g['row']['right']<=g['width']+.5,g
def tap(p,rect,touch):
 x=rect['x']+rect['w']/2;y=rect['y']+rect['h']/2
 if touch:p.touchscreen.tap(x,y)
 else:p.mouse.click(x,y)
def game_geometry(p):
 return p.locator('.poker-table').first.evaluate("""t=>[...t.querySelectorAll('.poker-seat-plaque,.poker-hole-cards,.poker-board-primary,.poker-action-dock')].map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})""")
def check(browser,filename,ua,w,h,touch,label,god,other,count):
 opts={'world':False,'count':2,'seats':6,'cap':6,'god':god,'otherCount':other,'otherTurns':other>1,'waitCount':count}
 c,p,errors=open_page(browser,filename,ua,w,h,touch,opts)
 try:
  p.locator('.poker-waitlist-inline-count').wait_for(state='visible',timeout=6000)
  g=available(p);assert_layout(g,count,god)
  print('GEOMETRY',label,g,flush=True)
  before=game_geometry(p)
  # Verify the real plus button dispatches only its existing callback.
  tap(p,g['add'],touch);p.wait_for_timeout(100)
  assert p.evaluate("qa.calls.filter(c=>c.name==='add-table').length") == 1
  # With the largest table switcher, ensure the queue remains outside it.
  if other:
   p.locator('.multi-strip').evaluate('e=>{e.scrollLeft=e.scrollWidth}')
   p.wait_for_timeout(100);assert_layout(available(p),count,god)
  # Actual menu hit test and open/close.
  tap(p,available(p)['menu'],touch)
  p.get_by_role('dialog',name='Table menu').wait_for(state='visible',timeout=4000)
  p.get_by_role('button',name='Close table menu').click()
  p.locator('.poker-waitlist-inline-count').wait_for(state='visible',timeout=6000)
  assert_layout(available(p),count,god)
  # Queue update must not reposition player hands or the game controls.
  p.evaluate('qa.setWaitCount(0)');p.locator('.poker-waitlist-inline-count').wait_for(state='detached',timeout=6000)
  p.evaluate('qa.setWaitCount(12)');p.locator('.poker-waitlist-inline-count').wait_for(state='visible',timeout=6000)
  p.wait_for_timeout(120);assert_layout(available(p),12,god)
  after=game_geometry(p)
  assert len(before)==len(after) and all(abs(a-b)<=2 for x,y in zip(before,after) for a,b in zip(x,y)),(before,after)
  assert not errors,errors
  unexpected=p.evaluate("qa.calls.filter(c=>c.name==='pkAct'||(c.name==='pkSeat'&&c.data?.op!=='heartbeat'))")
  assert not unexpected,unexpected
  p.screenshot(path=out/(label+'.png'))
  print('PASS',label,'real menu and + clicks, visible count, scroll, dynamic queue, game geometry unchanged',flush=True)
 except Exception:
  p.screenshot(path=out/(label+'-failure.png'))
  print('FAIL',label,errors,p.locator('body').inner_text()[:800],flush=True);raise
 finally:c.close()

with sync_playwright() as p:
 iphone=p.devices['iPhone 13']['user_agent'];android=p.devices['Pixel 7']['user_agent'];desktop=p.devices['Desktop Chrome']['user_agent']
 b=p.webkit.launch()
 try:
  for w,h,god,other,count in [(320,568,True,4,123),(375,667,True,0,1),(390,844,False,3,25),(430,932,True,2,1)]:
   check(b,base/'candidate.html',iphone,w,h,True,'iphone-'+str(w),god,other,count)
 finally:b.close()
 b=p.chromium.launch()
 try:
  for filename,pre in [(base/'candidate.html','android-web'),(base.parent/'native'/'candidate.html','android-native')]:
   for w,h,god,other,count in [(320,568,True,4,123),(393,851,True,0,1),(430,932,False,3,25)]:
    check(b,filename,android,w,h,True,pre+'-'+str(w),god,other,count)
  check(b,base/'candidate.html',desktop,1440,900,False,'desktop',True,3,1)
 finally:b.close()
