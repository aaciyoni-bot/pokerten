from playwright.sync_api import sync_playwright
from pathlib import Path
import fitz
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-gpu'])
 for w in [1200,375]:
  p=b.new_page(viewport={'width':w,'height':810},is_mobile=w<500)
  p.set_default_timeout(4500)
  p.on('pageerror',lambda e:print(e,e.stack[:260]))
  p.route('https://localhost/**',lambda r:r.fulfill(body='<meta name="viewport" content="width=device-width"><div id="root"></div>',content_type='text/html'))
  p.goto('https://localhost/')
  p.clock.install()
  for f in ['vendor/react.js','vendor/react-dom.js','assets/js/clubculation-names-47823.js']:p.add_script_tag(path='p/'+f)
  p.add_style_tag(path='p/assets/css/clubculation.css')
  p.evaluate("""()=>{
   const a={uid:'one',name:'צפון',agentPct:60},b={uid:'two',name:'South',agentPct:40}
   window.requests=0;
   const amt={stakeCents:100,payoutCents:140,netCents:40,houseCents:-40,hands:1};
   window.fb={auth:{currentUser:{uid:'owner'}},fx:async(n,d)=>{
    if(n==='pkClubDirectory')return {members:[{uid:'other',username:'Wrong'},{uid:'p400',username:'שם בדיקה'}]};
    if(d.op!=='periodPlayers')throw Error();
    const row={uid:'p0',name:'Player',...amt,games:[{...amt,game:'blackjack'}]};
    return {clubId:'952226',fromAt:d.fromAt,toAt:d.toAt+(window.mismatch?1:0),nextCursor:d.cursor?null:'next',players:d.cursor?[row]:[row,{...row,uid:'p400',name:'Player'}]}
   }};
   const call=async(n,d)=>{
    if(n==='pkSettlementTerms')return {role:'owner',members:[a,b]};
    requests++;return {role:'owner',supportsDateRange:true,active:true,cycle:{id:'test',startAt:1796104800000},agents:[a,b],dateRange:d.fromAt?d:null,readOnly:!!d.fromAt,
     details:Array.from({length:29},(_,i)=>({agentId:i%2?'two':'one',playerId:'p'+i,playerName:i===0?'יוסי כהן':'Player '+(100+i),totals:{result:i%2?-41780:39979,rake:1000}})),
     tournamentSettlement:{percent:30,rows:[]}}
   };
   ReactDOM.createRoot(document.querySelector('#root')).render(React.createElement(PokerClubculation.Office,{clubName:'Netabel',clubId:'952226',initialSummary:true,user:{uid:'owner',role:'owner'},call}))
  }""")
  button=lambda s:p.get_by_role('button',name=s,exact=True)
  def save(k,count):
   with p.expect_download() as file:button('Download PDF').click()
   f=f'{w}-{k}.pdf';file.value.save_as(f)
   doc=fitz.open(f);assert len(doc)==count
   doc[-1].get_pixmap().save(f+'.png')
  p.locator('.cc-paper').wait_for()
  print(p.locator('body').inner_text()[:270]);p.locator('summary').first.click() if p.locator('summary').count() else None
  p.locator('input[type=date]').nth(0).fill('2026-12-08')
  p.locator('input[type=date]').nth(1).fill('2026-12-15')
  button('View date range').click()
  p.get_by_text('Back to current cycle').wait_for()
  p.get_by_text('שם בדיקה',exact=True).wait_for()
  assert p.locator('tfoot td').first.inner_text()=='1.2'
  save('all',3)
  p.locator('.cc-summary-filter select').select_option('one')
  p.get_by_text('Combined result',exact=True).wait_for()
  assert p.locator('.cc-settlement-total > bdi').inner_text()=='6,087.65'
  assert p.locator('tfoot td').first.inner_text()=='0.8'
  p.evaluate("window.scrollTo(0,620);document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('focus'))")
  p.clock.fast_forward(130000)
  assert p.evaluate('requests===2 && scrollY===620 && document.querySelector(".cc-summary-filter select").value==="one"')
  save('agent',2)
  p.evaluate('window.scrollTo(0,590);window.dispatchEvent(new Event("scroll"));document.querySelector(".cc-period button").click()')
  p.wait_for_function('requests===3')
  p.locator('.cc-paper').wait_for()
  assert p.evaluate('scrollY===590'),p.evaluate('scrollY')
  p.evaluate("window.mismatch=true")
  button('Refresh report').click()
  button('Retry Casino').wait_for()
  assert p.locator('.cc-settlement-total > bdi').inner_text()=='6,086.85'
  save('fallback',2)
  print('PASS',w)
  p.close()
