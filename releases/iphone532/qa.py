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
def geometry(p):
 return p.locator('.poker-table').first.evaluate("""f=>{
 const r=f.getBoundingClientRect(),rect=e=>{let b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height}};
 const seats=Array.from(f.querySelectorAll('.poker-seat[data-player-uid]')).map(s=>{
 const a=s.querySelector('.poker-seat-plaque'),h=s.querySelector('.poker-hole-cards');
 return {raw:h?[...h.querySelectorAll('.card-face,.card-back')].map(e=>({w:e.offsetWidth,h:e.offsetHeight})):[],uid:s.dataset.playerUid,hero:s.classList.contains('poker-seat-hero'),seat:rect(s),plaque:rect(a),hand:h?rect(h):null,cards:h?[...h.querySelectorAll('.card-face,.card-back')].map(rect):[]};
 });return {field:rect(f),seats,board:rect(f.querySelector('.poker-board-primary')),android:f.hasAttribute('data-pt-android-uniform'),locked:!!f.closest('[data-iphone-locked]')};
 }""")
def close(a,b,tol=3):return abs(a-b)<=tol
def assert_anchor(g,n):
 assert g['locked'] and len(g['seats'])==n,g
 f=g['field'];hero=next((s for s in g['seats'] if s['hero']),None)
 if hero:
  assert hero['hand'] and hero['raw'],hero
  assert hero['plaque']['x']+hero['plaque']['w']/2 < f['x']+.35*f['w'],hero
  opp=[c for s in g['seats'] if not s['hero'] for c in s['raw']]
  assert opp and max(x['w'] for x in opp)-min(x['w'] for x in opp)<=1,opp
  assert min(x['w'] for x in hero['raw'])>max(x['w'] for x in opp),(hero,opp)
  for card in hero['cards']:
   assert card['x']>=f['x']-2 and card['x']+card['w']<=f['x']+f['w']+2,(card,f)
  for s in g['seats']:
   if s['hero']:continue
   a=s['plaque']
   for card in hero['cards']:
    overlap=max(0,min(a['x']+a['w'],card['x']+card['w'])-max(a['x'],card['x']))*max(0,min(a['y']+a['h'],card['y']+card['h'])-max(a['y'],card['y']))
    assert overlap<=4,(card,a,overlap)
 for s in g['seats']:
  a=s['plaque'];assert a['w']>25 and a['h']>15,(s,g)
  assert a['x']>=f['x']-3 and a['x']+a['w']<=f['x']+f['w']+3,(s,f)
  if s['hand']:
   h=s['hand'];assert close(a['x']+a['w']/2,h['x']+h['w']/2,8),s
   assert h['y']+h['h']<=a['y']+6,s
   assert abs(s['cards'][0]['w']-s['cards'][-1]['w'])<12,s
def tap_check(p,world):
 b=p.locator('.poker-action-dock .btn-call').first
 b.wait_for(state='visible',timeout=5000)
 # Tap the actual rendered button, not a DOM click. The game runs a live timer
 # so a generic automation stability waiter can outlast the turn.
 pos=b.evaluate("e=>{const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(x,y)),top:document.elementFromPoint(x,y)?.outerHTML.slice(0,250),disabled:e.disabled}}")
 print('TAP TARGET',pos,flush=True)
 assert pos['hit'] and not pos['disabled'] and pos['w']>=40 and pos['h']>=32,pos
 p.touchscreen.tap(pos['x'],pos['y'])
 p.wait_for_timeout(120)
 calls=p.evaluate("qa.calls.filter(c=>c.name==='pkAct'||c.name==='world-move')")
 assert len(calls)==1 and calls[0]['data']['action']=='call',calls
def matrix(browser,ua,mode):
 for count,n,cap,w,h in [(2,5,6,375,667),(6,5,5,390,844),(4,6,6,430,932),(7,5,5,320,568),(2,8,8,390,844)]:
  for world in [False,True]:
   opts={'world':world,'count':count,'seats':n,'cap':cap}
   c,p,errors=open_page(browser,base/'candidate.html',ua,w,h,True,opts)
   name=f'{mode}-{"world" if world else "club"}-{count}-{w}'
   try:
    before=geometry(p);assert_anchor(before,n)
    p.wait_for_timeout(700)
    hero_paint=p.locator('.poker-seat-hero .poker-hole-cards .card-face').evaluate_all("""cards=>cards.map(e=>{let opacity=1,visible=true;for(let p=e;p;p=p.parentElement){const cs=getComputedStyle(p);opacity*=Number(cs.opacity);visible=visible&&cs.visibility==='visible'&&cs.display!=='none'}return {opacity,visible,top:document.elementFromPoint(e.getBoundingClientRect().x+e.getBoundingClientRect().width*.3,e.getBoundingClientRect().y+e.getBoundingClientRect().height*.3)?.className}})""")
    assert len(hero_paint)==count and all(c['visible'] and c['opacity']>.95 for c in hero_paint),hero_paint
    print('HERO PAINT',name,hero_paint,flush=True)
    p.screenshot(path=out/(name+'.png'))
    p.evaluate("qa.change('turn',true)");p.wait_for_timeout(200)
    after=geometry(p);assert_anchor(after,n)
    for a,b in zip(before['seats'],after['seats']):
     assert a['uid']==b['uid'] and close(a['plaque']['x'],b['plaque']['x']) and close(a['plaque']['y'],b['plaque']['y']), (a,b)
    tap_check(p,world)
    assert not errors,errors
    print('PASS',name,flush=True)
   except Exception:
    p.screenshot(path=out/(name+'-failure.png'));print('ERROR',name,errors,p.locator('body').inner_text()[:450],flush=True);raise
   finally:c.close()
def regression(browser,ua,w,h,touch,label):
 for world in [False,True]:
  opt={'world':world,'count':6,'seats':5,'cap':5}
  snapshots=[]
  for name in ['index.html','candidate.html']:
   source=base.parent/'native' if label=='Android native' else base
   c,p,errors=open_page(browser,source/name,ua,w,h,touch,opt)
   try:
    g=geometry(p);assert not g['locked'];assert not errors,errors
    snapshots.append(g)
    if label.startswith('Android') and name=='candidate.html':
     assert g['android'],g
     opp=[c for s in g['seats'] if not s['hero'] for c in s['raw']]
     hero=[c for s in g['seats'] if s['hero'] for c in s['raw']]
     assert opp and hero,(opp,hero)
     assert max(x['w'] for x in opp)-min(x['w'] for x in opp)<=1,opp
     assert max(x['h'] for x in opp)-min(x['h'] for x in opp)<=1,opp
     assert min(x['w'] for x in hero)>max(x['w'] for x in opp), (hero,opp)
   finally:c.close()
  for a,b in zip(snapshots[0]['seats'],snapshots[1]['seats']):
   for k in (['w','h'] if label.startswith('Android') else ['x','y','w','h']):assert close(a['plaque'][k],b['plaque'][k]),(label,a,b)
  print('PASS unchanged',label,'WORLD' if world else 'Club',flush=True)
with sync_playwright() as p:
 iphone=p.devices['iPhone 13']['user_agent']
 b=p.webkit.launch()
 try:matrix(b,iphone,'webkit-iphone')
 finally:b.close()
 b=p.chromium.launch()
 try:
  regression(b,p.devices['Pixel 7']['user_agent'],393,851,True,'Android')
  regression(b,p.devices['Pixel 7']['user_agent'],393,851,True,'Android native')
  regression(b,p.devices['Desktop Chrome']['user_agent'],1440,900,False,'desktop')
 finally:b.close()
