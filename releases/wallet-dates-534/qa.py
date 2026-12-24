from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,re
root=Path(__file__).resolve().parent
base=Path(sys.argv[1]).read_text()
react=Path(sys.argv[2])
original=re.search(r'function playerHistoryDayStart\(.*?\n}\n',base,re.S)
assert original
html='''<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;background:#07121f;color:white;font:16px Arial} main{padding:12px;max-width:800px;margin:auto;box-sizing:border-box}.glass-panel{background:#142034;padding:16px;border-radius:12px}.btn-gold{border:0;border-radius:10px;background:#e4c35f;color:#182128;font-size:16px}.text-slate-400{color:#aabbd1}label{display:block}button:disabled{opacity:.45}</style></head><body><main><div id="balance">Current balance: 1,234.56</div><div id="root"></div></main></body></html>'''
fixture="""
window.CLUB_ID='club-test';window.fb={auth:{currentUser:{uid:'me'}}};
window.PokerAuthUI={withTimeout:p=>p};window.requests=[];
const {useState,useEffect,useRef}=React;
const formatMoney=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const canOpenBackoffice=u=>u.role==='manager';
const pokerCommand=async(name,args)=>{
  requests.push({name,args});
  if(name!=='pkSettlementReport'||args.clubId!=='club-test')throw Error('Unexpected request');
  if(window.failNext){window.failNext=false;throw Error('Synthetic failure')}
  return {readOnly:true,dateRange:{fromAt:args.fromAt,toAt:args.toAt},legacyReport:{players:[{uid:'me',result:-12325},{uid:'other',result:1000000}]}};
};
"""
(react.parent/'qa-fixture.html').write_text(html)
with sync_playwright() as p:
 for engine,kind,width,height in [(p.chromium,'Android mobile',360,800),(p.webkit,'iPhone WebKit',375,812),(p.webkit,'Compact iPhone',320,568),(p.chromium,'Desktop',1280,850)]:
    browser=engine.launch()
    page=browser.new_page(viewport={'width':width,'height':height},device_scale_factor=2,has_touch=width<500,is_mobile=width<500)
    page.on('pageerror',lambda error: print('PAGE ERROR:',error,flush=True))
    page.on('console',lambda message: print('CONSOLE:',message.type,message.text,flush=True) if message.type=='error' else None)
    page.set_default_timeout(10000)
    page.goto('http://127.0.0.1:8765/qa-fixture.html')
    page.add_script_tag(path=str(react/'react.production.min.js'))
    page.add_script_tag(path=str(react/'react-dom.production.min.js'))
    page.add_script_tag(content=fixture+'\n'+original.group(0)+'\n'+(root/'wallet-period.js').read_text()+"\nReactDOM.createRoot(document.querySelector('#root')).render(React.createElement(WalletPeriod534,{user:{uid:'me',role:'player'},clubId:'club-test'}));")
    try:
        page.get_by_role('heading',name='My results by date').wait_for()
    except Exception:
        print('BODY:',page.locator('body').inner_text(),flush=True)
        print('RUNTIME:',page.evaluate('({react:typeof React,reactDom:typeof ReactDOM,component:typeof WalletPeriod534,day:typeof playerHistoryDayStart})'),flush=True)
        raise
    f=page.get_by_label('From date');t=page.get_by_label('To date')
    f.fill('2026-12-01');t.fill('2026-12-02')
    page.get_by_role('button',name='Show results').click()
    page.get_by_text('-123.25',exact=True).wait_for()
    assert page.locator('#balance').inner_text()=='Current balance: 1,234.56'
    assert page.evaluate('requests.length')==1
    assert page.evaluate('requests[0].args')=={'clubId':'club-test','fromAt':1796076000000,'toAt':1796248800000}
    assert page.get_by_text('10,000.00',exact=True).count()==0
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert page.get_by_role('button',name='Show results').bounding_box()['height']>=44
    assert all(x.bounding_box()['height']>=44 for x in (f,t))
    f.fill('2026-12-03');assert page.get_by_role('button',name='Show results').is_disabled()
    assert page.get_by_text('-123.25',exact=True).count()==0
    f.fill('2026-12-01')
    page.evaluate('window.failNext=true')
    page.get_by_role('button',name='Show results').click()
    page.get_by_text('Your results could not be loaded. Please try again.',exact=True).wait_for()
    assert page.get_by_text('-123.25',exact=True).count()==0
    page.get_by_role('button',name='Show results').click()
    page.get_by_text('-123.25',exact=True).wait_for()
    assert page.evaluate('requests.every(r=>r.name==="pkSettlementReport")')
    assert page.evaluate('Object.keys(localStorage).filter(k=>k.startsWith("pt.wallet.period.v1:")).length')==1
    print('PASS',kind,': date fields, read-only result, account scoping, unchanged balance, invalid range, retry, no overflow')
    browser.close()
