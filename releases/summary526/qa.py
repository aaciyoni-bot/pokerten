from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
import os, sys, tempfile

NS={'x':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
def read_xlsx(path):
    with ZipFile(path) as z:
        assert z.testzip() is None
        sheet=ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
        out={}
        for c in sheet.findall('.//x:c',NS):
            value=c.find('x:v',NS)
            out[c.attrib['r']]=(c.attrib.get('t'),float(value.text) if value is not None else ''.join(t.text or '' for t in c.findall('.//x:t',NS)))
        assert not sheet.findall('.//x:f',NS),'Formula injection'
        return out

HTML="""<meta charset="utf-8"><meta name="viewport" content="width=device-width"><div id="cc-player-summary"><div id="controls"></div><div class="cc-paper"><header><span>2026-12-08 – 2026-12-15</span></header><table><thead><tr><th>Player</th><th>Cash</th><th>Total result</th><th>Total rake<small> (20%)</small></th><th>CASINO</th></tr></thead><tbody><tr><th><bdi>יוסי כהן</bdi><button>Editing</button></th><td><bdi>1,279.16</bdi></td><td><bdi>+1,784.16</bdi></td><td><bdi>120.00</bdi><small>Custom rate</small></td><td><bdi>45.00</bdi></td></tr><tr><th><bdi>=NOT_A_FORMULA()</bdi></th><td><bdi>−200.00</bdi></td><td><bdi>−200.00</bdi></td><td><bdi>0.00</bdi></td><td><bdi>—</bdi></td></tr></tbody><tfoot><tr><th colspan="2">Total</th><td><bdi>1,584.16</bdi></td><td><bdi>120.00</bdi></td><td><bdi>45.00</bdi></td></tr></tfoot></table><div class="cc-settlement-total"><bdi>1,704.16</bdi></div></div></div>"""
def integration(browser,root,width,casino):
    page=browser.new_page(viewport={'width':width,'height':810},is_mobile=width<500,accept_downloads=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('https://report.test/',lambda r:r.fulfill(body=HTML,content_type='text/html; charset=utf-8'))
    page.goto('https://report.test/')
    vendor=root if (root/'vendor/react.js').is_file() else Path('native')
    for file in ('vendor/react.js','vendor/react-dom.js'):
        page.add_script_tag(path=str(vendor/file))
    source=(root/'assets/js/clubculation-summary-excel-526.js').read_text()
    target='// Keep only offsets in memory.'
    assert source.count(target)==1
    # Expose only the report action in the isolated synthetic browser test.
    source=source.replace(target,'window.__summaryTest={SummaryDownload,ccSummaryExcelReport,ccSummaryClipboard};\n'+target)
    page.add_script_tag(content=source)
    page.evaluate('''casino=>{
      window.fb={auth:{currentUser:{uid:'test-owner'}}};
      Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>false});
      window.copied='';
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async s=>{window.copied=s}}});
      ReactDOM.createRoot(document.getElementById('controls')).render(React.createElement(__summaryTest.SummaryDownload,
        {clubId:'952226',clubName:'Test club',userId:'test-owner',agent:'Selected agent',casino:{owner:true,busy:false,book:casino?{complete:true}:null},ready:true,period:'2026-12-08 – 2026-12-15'}));
    }''',casino)
    button=page.get_by_role('button',name='Download Excel',exact=True)
    with page.expect_download(timeout=10000) as d:button.click()
    with tempfile.TemporaryDirectory() as td:
        f=Path(td)/'report.xlsx';d.value.save_as(str(f))
        assert d.value.suggested_filename.endswith('.xlsx')
        cells=read_xlsx(f)
        assert cells['A7']==('inlineStr','יוסי כהן'),cells
        assert cells['B7']==('n',1279.16),cells
        assert cells['C7']==('n',1784.16) and cells['D7']==('n',120),cells
        assert cells['C8']==('n',-200),cells
        assert cells['A8']==('inlineStr','=NOT_A_FORMULA()'),cells
        assert cells['C9']==('n',1584.16) and cells['D9']==('n',120),cells
        assert 'Selected agent' in cells['A3'][1]
        assert any(v[1]==1704.16 for v in cells.values())
        if casino:assert cells['E7']==('n',45) and 'CASINO' in cells['E6'][1]
        else:assert all('CASINO' not in str(v[1]) for k,v in cells.items() if k.endswith('6'))
        assert any('Custom rate' in str(v[1]) for v in cells.values())
        assert all('Editing' not in str(v[1]) for v in cells.values())
    page.get_by_role('button',name='Copy for Excel',exact=True).click()
    page.wait_for_function("window.copied.includes('1784.16')")
    assert page.evaluate("window.copied.includes(\"'=NOT_A_FORMULA()\")")
    page.evaluate("window.fb.auth.currentUser.uid='different-user'; window.copied=''")
    page.get_by_role('button',name='Copy for Excel',exact=True).click()
    page.get_by_text('Unable to save the report.',exact=False).wait_for()
    assert page.evaluate("window.copied===''")
    assert not errors,errors
    print('PASS',root,width,'casino',casino,flush=True)
    page.close()

if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('SUMMARY_CHROME','/usr/bin/chromium'),args=['--no-sandbox'])
        for root in map(Path,sys.argv[1:]):
            for w,casino in [(1200,True),(375,False)]:
                integration(browser,root,w,casino)
        browser.close()
