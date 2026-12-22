"""Run actual client WorldPlay with isolated local table fixtures. All routes intercepted."""
from pathlib import Path
import json,re,os,sys,shutil
from urllib.parse import urlsplit
from contextlib import contextmanager
from playwright.sync_api import sync_playwright
HERE=Path(__file__).resolve().parent
BASE=(Path('native') if (Path('native')/'vendor/react.js').is_file() else HERE.parent/'release525/compiled/native').resolve()
OUT=Path('watch-qa') if Path('watch-qa').exists() else HERE/'watch-qa'
DEFAULT=BASE/'index.html'
def fixture(index):
    html=Path(index).read_text()
    html=html[:html.index('function PokerLaunchBrand(')]+(HERE/'mock.js').read_text()+'\n</script></body></html>'
    html=re.sub(r'<script type="module".*?</script>', '',html,flags=re.S)
    html=re.sub(r'<script src="assets/js/(?:app|native)-update[^>]+></script>', '',html)
    html=re.sub(r'<link [^>]*href="https://fonts[^>]*>', '',html)
    html=html.replace('https://unpkg.com/react@18/umd/react.production.min.js','vendor/react.js').replace('https://unpkg.com/react-dom@18/umd/react-dom.production.min.js','vendor/react-dom.js').replace('https://cdnjs.cloudflare.com/ajax/libs/tone/14.8.49/Tone.js','vendor/tone.js').replace('https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css','vendor/fontawesome/css/all.min.css')
    html=html.replace('<script src="https://cdn.tailwindcss.com"></script>','<link rel="stylesheet" href="vendor/tailwind.css"><script>window.tailwind={}</script>').replace('poker-auth-481-l518.js','poker-auth-l518.js')
    return html
@contextmanager
def chromium():
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.environ.get('WATCH_CHROME') or shutil.which('google-chrome') or shutil.which('chromium'),args=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync','--disable-dev-shm-usage'])
        try: yield b
        finally: b.close()
def mount(b,index=DEFAULT,width=390,height=844,lang='en',**opts):
    ctx=b.new_context(viewport={'width':width,'height':height},device_scale_factor=1,is_mobile=width<600,has_touch=width<600,service_workers='block',user_agent=('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36' if width < 600 else None))
    html=fixture(index)
    def intercept(r):
        u=urlsplit(r.request.url)
        if u.netloc!='qa.invalid':return r.abort()
        if u.path=='/':return r.fulfill(content_type='text/html; charset=utf-8',body=html)
        for base in [Path(index).resolve().parent,BASE]:
            f=(base/u.path[1:]).resolve()
            if f.is_relative_to(base) and f.is_file():return r.fulfill(path=f)
        r.abort()
    ctx.route('**/*',intercept)
    page=ctx.new_page()
    page.errors=[]
    page.on('pageerror',lambda e:(print('PAGE ERROR',e.stack[:700]),page.errors.append(str(e))))
    page.add_init_script('localStorage.setItem("pkUiLanguage",'+json.dumps(lang)+');window.testOptions='+json.dumps(opts))
    page.set_default_timeout(6000)
    page.goto('https://qa.invalid/',wait_until='domcontentloaded')
    page.locator('.pt-pool').first.wait_for(state='attached')
    page.wait_for_timeout(80)
    return page

def check(value,message):
    if not value:raise AssertionError(message)

def suite(b,index):
    version=Path(index).parent.name
    ident=lambda tag: OUT/(version+'-'+tag+'.png')
    def calls(p,op):
        return p.evaluate('op=>qa.calls.filter(c=>c.op===op)',op)
    def no_write(p):
        check(p.evaluate("""qa.calls.filter(c=>c.name==='pkWorld').every(c=>['lobby','watch','pokerView524','flags'].includes(c.op))"""),'spectator mutated state or triggered player endpoint')
        check(not p.evaluate("qa.seat"),'Watching consumed a seat')
    def private(p):
        return p.locator('.poker-god-future-card,.poker-god-best-badge,.watch-felt524.is-god-view').count()
    def control(p,s):
        x=p.locator(s).first
        x.wait_for(state='visible')
        rect=x.bounding_box()
        check(rect and rect['width']>10 and rect['height']>10 and rect['x']>=-1 and rect['x']+rect['width']<=p.viewport_size['width']+2 and rect['y']>=-1 and rect['y']+rect['height']<=p.viewport_size['height']+2,('unreachable',s,rect))
        return x
    def clean_list(p):
        check(p.locator('.pt-pool .x-row').count()>0,'empty list')
        check(not p.locator('.watch-enter524,.watch-join524,.wr-stakes,.wg501-open:not(.pt-view506),.watch-sheet524').count(),'a watch or seating prompt remains in the lobby')
        check(not p.locator('.pt-pool button:not(.x-row):not(.pt-star)').count(),'cash rows should only contain a room and a star')
    def open_room(p,game='NLH',second=False,legacy=False):
        clean_list(p)
        x=p.locator('.pt-pool').filter(has=p.locator('.x-row[data-kind="'+game+'"]'))
        item=x.last if second else x.first
        item.locator('.x-row').click()
        p.locator('.watch-felt524 .poker-table').first.wait_for(state='visible')
        p.wait_for_timeout(380)
        check(not p.locator('.wr-stakes,.watch-sheet524').count(),'buy-in offered before selecting sit')
        check(not calls(p,'join'),'tapping a row joined the table')
        check(not p.errors,p.errors)
        expected=game+'-5-'+('1' if second else '2')
        if legacy:
            check(not calls(p,'watch'),'unsupported op on older server')
            requests=p.evaluate("qa.calls.filter(c=>c.action==='worldWatch')")
            check(requests and requests[-1]==dict(name='fiveO',scope='world',action='worldWatch',family='poker',id=expected),('wrong legacy room',requests))
        else:
            request=calls(p,'watch')[-1]
            check(request==dict(name='pkWorld',op='watch',roomId=expected,pool=game+'-5'),('wrong room',request))
        check(p.locator('.watch-felt524 .poker-seat-hero,.watch-felt524 .poker-action-buttons').count()==0,'player tools visible')
        control(p,'.watch-back524')
        check(not private(p),'privileged view on entry')
        no_write(p)
        return expected
    def masked(p,count):
        check(p.locator('.watch-felt524 .poker-seat .card-back').count()==count,('unexpected number of hidden cards',count))
        check(not private(p),'privileged data remained visible')
    def enter(p,expected,amount=200):
        control(p,'.watch-space524:enabled').click()
        check(not calls(p,'join'),'buy-in screen itself posted join')
        if amount!=200:
            slider=control(p,'.watch-sheet524 input[type="range"]')
            slider.press('End')
        confirm=control(p,'.watch-confirm524')
        confirm.click()
        p.locator('.world-club.is-seated .poker-table').wait_for()
        joins=calls(p,'join')
        check(len(joins)==1 and joins[0].get('roomId')==expected and joins[0].get('pool')==expected.rsplit('-',1)[0],('wrong join target',joins))
        check(joins[0]['amount']==amount and bool(joins[0].get('requestId')),'invalid buy-in')
        check(p.evaluate('qa.balance')==6000-joins[0]['amount'],'debit inconsistent with join amount')
        check(not p.locator('.watch-felt524').count(),'stale spectator layer on join')
    @contextmanager
    def scenario(name,**opts):
        p=mount(b,index,**opts)
        try:
            yield p
            check(not p.errors,p.errors)
            print('PASS',version,name,flush=True)
        except Exception:
            print('FAILED',name,p.evaluate('qa.calls.map(c=>[c.name,c.op,c.roomId])'),p.locator('body').inner_text()[:480],flush=True)
            p.screenshot(path=ident('failure-'+name))
            raise
        finally:p.context.close()
    with scenario('open-and-join',width=390,height=844) as p:
        clean_list(p)
        p.screenshot(path=ident('lobby-390'))
        favorite=control(p,'.pt-star')
        for expected_value in ('true','false'):
            favorite.click()
            check(favorite.get_attribute('aria-pressed')==expected_value,'favorite is not independent')
            check(not calls(p,'watch') and not calls(p,'join'),'favorite opened a table')
            clean_list(p)
        expected=open_room(p)
        masked(p,4)
        check(not p.locator('.pt-view524').count(),'ordinary player saw private switch')
        p.screenshot(path=ident('nlh-390'))
        enter(p,expected)
        check(not p.locator('.pt-view524').count() and not calls(p,'pokerView524'),'private endpoint for regular account')
    with scenario('continuing-live-watch',progress=True,placeholder=True) as p:
        before=len(calls(p,'lobby'))
        target=open_room(p)
        check(p.locator('.watch-space524:enabled').count()==4,'vacancy should show four real chairs')
        check(p.locator('.watch-space524 svg').count()==4 and p.locator('.watch-plus527').count()==4,'chair or plus absent')
        check(not p.locator('.watch-felt524').get_by_text('Seat 1',exact=True).count(),'placeholder leaked into occupant label')
        check(p.locator('.watch-felt524').get_by_text('Player',exact=True).count()==1,'unavailable public alias shown as vacant or fabricated')
        check(len(calls(p,'lobby'))>before,'lobby heartbeat stopped on watch entry')
        p.wait_for_function("qa.calls.filter(c=>c.op==='watch').length>=2")
        p.locator('.watch-felt524 .poker-turn-clock').first.wait_for()
        check(p.evaluate("qa.phase")== 'Turn','mock server did not advance on lobby heartbeat')
        p.wait_for_timeout(300)
        check(p.locator('.watch-felt524').get_by_text('5',exact=True).count()>0,'new turn card was not rendered')
        check(p.evaluate('qa.balance')==6000,'watching changed balance')
        no_write(p)
        control(p,'.watch-space524:enabled').click()
        control(p,'.watch-sheet524 button:not(.watch-confirm524)').click()
        p.locator('.watch-sheet524').wait_for(state='detached')
        no_write(p)
        p.screenshot(path=ident('watch-527'))
        enter(p,target)
    with scenario('recover-watch',watchError=True) as p:
        p.locator('.x-row[data-kind="NLH"]').first.click()
        p.locator('.watch-status524').wait_for(state='visible')
        p.evaluate("qa.watchError=false")
        p.locator('.watch-felt524 .poker-table').wait_for(state='visible', timeout=10000)
        no_write(p)
    with scenario('second-room-he',width=320,height=700,lang='he') as p:
        p.screenshot(path=ident('lobby-he-320'))
        expected=open_room(p,second=True)
        masked(p,4)
        p.screenshot(path=ident('nlh-he-320'))
        enter(p,expected,amount=1000)
    with scenario('cancel-and-back') as p:
        open_room(p)
        control(p,'.watch-sit524').click()
        control(p,'.watch-sheet524 button:not(.watch-confirm524)').click()
        p.locator('.watch-sheet524').wait_for(state='detached')
        control(p,'.watch-back524').click()
        p.locator('.watch-room524').wait_for(state='detached')
        clean_list(p)
        no_write(p)
        open_room(p,second=True)
        p.go_back()
        p.locator('.watch-room524').wait_for(state='detached')
        clean_list(p)
        no_write(p)
    with scenario('empty',empty=True) as p:
        target=open_room(p)
        masked(p,0)
        check(control(p,'.watch-sit524').is_enabled(),'empty table should permit sitting down')
        no_write(p)
    with scenario('public-variants',width=1280,height=850) as p:
        for game in ('PLO4','PLO5','PLO6','PLO7'):
            open_room(p,game)
            masked(p,2*int(game[-1]))
            if game=='PLO7':p.screenshot(path=ident('plo7-desktop'))
            control(p,'.watch-back524').click()
            p.locator('.watch-felt524').wait_for(state='detached')
            p.wait_for_timeout(80)
            clean_list(p)
        no_write(p)
        check(not calls(p,'pokerView524'),'private request by public viewer')
    for tag,kwargs in [('full',{'full':True}),('insufficient',{'balance':0}),('registered',{'registered':True})]:
        with scenario(tag,**kwargs) as p:
            open_room(p)
            masked(p,12 if tag=='full' else 4)
            check(not p.locator('.watch-space524:enabled').count(),'blocked watcher can select a chair')
            if p.locator('.watch-sit524:enabled').count():
                p.locator('.watch-sit524').click()
                p.wait_for_timeout(100)
            check(not p.locator('.watch-confirm524:enabled').count(),'cannot buy into blocked table')
            no_write(p)
    with scenario('cards') as p:
        for kind,room in [('OFC','OFCC-5-2'),('DURAK','DURAK36C-100-2')]:
            p.locator('.pt-genres button[data-category="'+kind+'"]').click()
            row=p.locator('.x-row[data-kind="'+kind+'"]').first
            row.wait_for(state='visible')
            clean_list(p)
            row.click()
            p.locator('.watch-side524').wait_for(state='visible')
            check(calls(p,'watch')[-1]['roomId']==room,'different card table')
            check(not p.locator('.watch-sheet524').count(),'premature buy-in')
            check(p.locator('.watch-side524 .card-back').count()==(4 if kind=='OFC' else 10),'incorrectly masked hand')
            control(p,'.watch-return524').click()
            p.locator('.watch-room524').wait_for(state='detached')
            clean_list(p)
        no_write(p)
    with scenario('verified-toggle',admin=True,game='PLO7') as p:
        target=open_room(p,'PLO7')
        masked(p,14)
        control(p,'.pt-view524').click()
        p.locator('.poker-god-best-badge').first.wait_for(state='attached')
        check(p.locator('.poker-god-future-card').count()==2,'missing final board')
        check(p.locator('.watch-felt524 .poker-seat .card-back').count()==0,'authorized hands not shown')
        check(calls(p,'pokerView524')[-1].get('roomId')==target,'stale room view')
        p.screenshot(path=ident('authorized-plo7-390'))
        p.evaluate("qa.grant(false)")
        p.locator('.pt-view524').wait_for(state='detached')
        masked(p,14)
        no_write(p)
    with scenario('seated-toggle',admin=True) as p:
        enter(p,open_room(p))
        control(p,'.pt-view524').click()
        p.locator('.poker-god-best-badge').first.wait_for(state='attached')
        check(calls(p,'pokerView524')[-1].get('seatId')=='qa-seat','seated view used wrong scope')
        control(p,'.pt-view524').click()
        p.locator('.poker-god-best-badge').first.wait_for(state='detached')
        check(not private(p),'stale privileged view')
    with scenario('late-response',admin=True,viewDelay=400) as p:
        open_room(p)
        control(p,'.pt-view524').click()
        p.wait_for_function("qa.calls.some(c=>c.op==='pokerView524')")
        p.evaluate("qa.grant(false)")
        p.wait_for_timeout(520)
        masked(p,4);no_write(p)
    with scenario('resume',resume=True) as p:
        clean_list(p)
        p.locator('.x-row[data-kind="NLH"]').first.click()
        p.locator('.world-club.is-seated .poker-table').wait_for()
        check(not calls(p,'join') and not calls(p,'watch'),'existing player was charged or duplicated')
        check(calls(p,'table')[0].get('seatId')=='qa-seat','wrong seat on return')
    with scenario('legacy',legacy=True) as p:
        target=open_room(p,legacy=True)
        masked(p,4)
        enter(p,target)
    with scenario('invalid-room') as p:
        p.evaluate("() => { qa.watchOverride=t=>{t.id='unrelated'} }")
        p.locator('.x-row[data-kind="NLH"]').first.click()
        p.locator('.watch-status524').wait_for(state='visible')
        p.wait_for_timeout(200)
        check(not p.locator('.watch-felt524,.watch-sit524:enabled,.watch-confirm524').count(),'bad table projection enabled a seat')
        no_write(p)
    print('PASS WORLD browser scenarios',version,flush=True)

if __name__=='__main__':
    OUT.mkdir(exist_ok=True)
    with chromium() as b:
        for index in sys.argv[1:] or [DEFAULT]:
            suite(b,index)

