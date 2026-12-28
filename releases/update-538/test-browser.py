from playwright.sync_api import sync_playwright
from pathlib import Path
import os,sys,re
root=Path(sys.argv[1]); safety=Path(__file__).with_name('update-safety.js').read_text()
web=(root/'app-update.js').read_text()
html=(root/'index.html').read_text()
css=re.search(r'<style>\s*html\[data-pk-playing-538\].*?</style>',html,re.S).group()
def run(browser,options,name):
 for scenario in ['fresh','table','world','stale','live']:
  print(name,scenario,flush=True)
  context=browser.new_context(service_workers='block',**options)
  page=context.new_page()
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  start='' if scenario=='fresh' else f'<div id="room" class="{"poker-room" if scenario=="table" else "not-playing"}"></div>'
  mock='''window.fb={auth:{authStateReady:async()=>{},currentUser:USER},db:{},collection(){},where(){},query(){},doc(){},getDocs:async()=>({metadata:{fromCache:false},docs:[{data:()=>({status:'approved',clubId:'c'})}]}),fx:async()=>({allowed:true,uid:'u',clubId:'c'}),getDocFromServer:async()=>({exists:()=>LIVE,data:()=>({players:{u:{}}})})};
  '''.replace('USER','null' if scenario=='fresh' else "{uid:'u'}").replace('LIVE','true' if scenario=='live' else 'false')
  if scenario in ['stale','live']:mock+="localStorage.setItem('pkResume','old-table');"
  init="PokerAppUpdate.setView('"+('poker-table' if scenario=='table' else 'world' if scenario=='world' else 'lobby')+"');"
  body=f'<meta name="app-version" content="538">{css}<body>{start}<button class="pk-update-control-538">Check update</button><script>{mock}</script><script>{safety}</script><script>{web}</script><script>{init}</script>'
  def route(r):
   u=r.request.url
   if 'release.json' in u:r.fulfill(json={'version':539})
   elif 'sw.js' in u:r.fulfill(status=404)
   elif 'appVersion=539' in u:r.fulfill(content_type='text/html',body='<meta name="app-version" content="539"><h1>Updated</h1>')
   else:r.fulfill(content_type='text/html',body=body)
  page.route('**/*',route)
  page.goto('https://test.pokerten.invalid/')
  if scenario=='table':
   page.wait_for_timeout(1100)
   assert 'appVersion=539' not in page.url
   assert not page.locator('.pk-update-control-538').is_visible()
   assert not page.locator('.app-update-notice:visible').count()
   page.evaluate("document.querySelector('#room').remove();PokerAppUpdate.setView('lobby')")
  if scenario=='world':
   page.wait_for_timeout(1100)
   assert 'appVersion=539' not in page.url
   page.evaluate("PokerUpdateSafety538.setWorld({uid:'u',safe:true})")
  if scenario=='live':
   page.wait_for_timeout(1600);assert 'appVersion=539' not in page.url
   assert page.evaluate("localStorage.getItem('pkResume')")=='old-table'
  else:
   try:page.wait_for_url(re.compile(r'appVersion=539'),timeout=12000)
   except Exception:
    print('failed scenario',scenario,'url',page.url,'errors',errors,'state',page.evaluate("({safe:PokerUpdateSafety538.localSafe(undefined,true),active:PokerUpdateSafety538.active(),stamp:PokerUpdateSafety538.stamp(),notice:document.querySelector('.app-update-notice')?.textContent,hidden:document.hidden})"),flush=True);raise
   if scenario=='stale':assert page.evaluate("localStorage.getItem('pkResume')") is None
  assert not errors,errors
  context.close()
 print(name,'automatic update, safe table hiding, WORLD, stale resume, active seat passed',flush=True)
with sync_playwright() as p:
 if os.environ.get('LOCAL'):
  b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
  run(b,{},'Desktop Chromium');run(b,p.devices['Pixel 7'],'Android Chromium');b.close()
 else:
  b=p.chromium.launch();run(b,{},'Desktop Chromium');run(b,p.devices['Pixel 7'],'Android Chromium');b.close()
  b=p.webkit.launch();run(b,p.devices['iPhone 13'],'iPhone WebKit');b.close()
