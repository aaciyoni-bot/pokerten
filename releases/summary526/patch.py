from pathlib import Path
import re
def change(s,a,b):
    assert s.count(a)==1, ('Unexpected summary code',a[:100])
    return s.replace(a,b,1)
def report(s):
    pattern=r'global\.ClubculationWorkbook=\{([^{};]+)\};'
    hits=re.findall(pattern,s)
    assert len(hits)==1 and 'downloadReport' in hits[0] and 'function createFile(report)' in s,hits
    if not re.search(r'\bcreateFile\b',hits[0]):
        s,n=re.subn(pattern,lambda m:'global.ClubculationWorkbook={'+m.group(1)+',createFile};',s)
        assert n==1
    start='function SummaryDownload('
    end='// Keep only offsets in memory.'
    assert s.count(start)==s.count(end)==1
    a,b=s.index(start),s.index(end)
    assert a<b and 'ccSummaryFile(paper' in s[a:b]
    return s[:a]+Path(__file__).with_name('excel.js').read_text()+'\n'+s[b:]
def index(s):
    refs=re.findall(r'src="(assets/js/clubculation[^" ]*\.js)(?:\?[^"]*)?"',s)
    assert len(refs)==1,refs
    path=refs[0]
    new='assets/js/clubculation-summary-excel-526.js'
    assert path!=new
    s,n=re.subn(r'src="'+re.escape(path)+r'(?:\?[^"]*)?"','src="'+new+'"',s)
    assert n==1
    return s,path,new
