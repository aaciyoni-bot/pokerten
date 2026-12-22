"""Isolated summary-export update from the successful 525 snapshot."""
from pathlib import Path
from hashlib import sha256
import json,re,shutil,subprocess,zipfile
import patch

WEB=Path('site')
NATIVE=Path('native')
CHANNEL='mobile-updates/android-13/'
MANIFEST=CHANNEL+'latest.json'
OLD,NEW='0.478.61','0.478.62'
BASE={
'index.html':'6add4107326af65ab7043775bfd6f3dcd79cba7184110e3655db7fa30d9f67a3',
'assets/release.json':'15735d81b462ed067eb3d2711c90300685c755f4fde50bc2f328e874ab3e8737',
'assets/js/app-update.js':'b55fd8b250dbfc61192bd22a68561e237fd13ca3f50ed63964c91e83cf7a4b58',
MANIFEST:'dc74c1cea26eeb8e109d424b5d8b1e4fe3aead0b11d3c60dffff4418222dce43',
}
OLDZIP='9abed73416971fa6681a1e48723d97ee40f0da1084e0a998a870a38b1095c7d5'
NATIVE_INDEX='b520642de00c29011ce35594c4a4118670418ef72b2b55442e9ab6e0dfc9e8e8'
MANIFEST_OLD={'checksum':OLDZIP,'maxNativeBuild':16,'minNativeBuild':13,'runtime':'android-13','size':31223744,'url':'https://pokerten.com/'+CHANNEL+OLD+'-'+OLDZIP[:16]+'.zip','version':OLD}
ASSET='assets/js/clubculation-summary-excel-526.js'

def sha(p):return sha256(p.read_bytes()).hexdigest()
def snapshot(root):return {f.relative_to(root).as_posix():sha(f) for f in root.rglob('*') if f.is_file()}
def once(s,a,b):
    assert s.count(a)==1,(a,s.count(a))
    return s.replace(a,b,1)
def check_js(s,kind='commonjs'):
    subprocess.run(['node','--input-type='+kind,'--check','-'],input=s.encode(),check=True)
def stage(root,is_web):
    index=root/'index.html'
    assert sha(index)==(BASE['index.html'] if is_web else NATIVE_INDEX)
    original=index.read_text()
    s,old,new=patch.index(original);assert new==ASSET
    assert not (root/new).exists()
    source=(root/old).read_text()
    updated=patch.report(source)
    assert source!=updated and 'function SummaryDownload(' in updated
    check_js(updated)
    (root/new).write_text(updated)
    if is_web:
        s=once(s,'name="app-version" content="525"','name="app-version" content="526"')
        s=once(s,'assets/js/app-update.js?v=525','assets/js/app-update.js?v=526')
        rel=root/'assets/release.json'
        raw=rel.read_text();assert json.loads(raw)['version']==525
        rel.write_text(once(raw,'"version": 525','"version": 526'))
    else:
        native=root/'assets/js/native-update.js'
        raw=native.read_text();updated_native=once(raw,OLD,NEW)
        check_js(updated_native);native.write_text(updated_native)
    # Nothing in the game scripts changes.
    def inline(html):
        return [(a,b) for a,b in re.findall(r'<script\b([^>]*)>(.*?)</script\s*>',html,re.S|re.I) if b.strip()]
    assert inline(original)==inline(s)
    index.write_text(s)
    return old
def main():
    assert __debug__
    original=snapshot(WEB)
    for k,v in BASE.items():assert original[k]==v,k
    m=json.loads((WEB/MANIFEST).read_text());assert m==MANIFEST_OLD,m
    prior=WEB/CHANNEL/(OLD+'-'+OLDZIP[:16]+'.zip')
    assert prior.stat().st_size==m['size'] and sha(prior)==OLDZIP
    NATIVE.mkdir()
    with zipfile.ZipFile(prior) as z:
        names=z.namelist()
        assert len(names)==len(set(names))
        assert all(not p.startswith('/') and '..' not in Path(p).parts and chr(92) not in p for p in names)
        z.extractall(NATIVE)
    native_before=snapshot(NATIVE)
    web_old=stage(WEB,True)
    native_old=stage(NATIVE,False)
    assert web_old==native_old
    native_after=snapshot(NATIVE)
    assert set(native_after)==set(native_before)|{ASSET}
    assert {k for k in native_before if native_before[k]!=native_after[k]}=={'index.html','assets/js/native-update.js'}
    out=Path('update.zip')
    with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for f in sorted(NATIVE.rglob('*')):
            if f.is_file():
                key=f.relative_to(NATIVE).as_posix()
                z.writestr(zipfile.ZipInfo(key,date_time=(2026,12,22,0,0,0)),f.read_bytes(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
    with zipfile.ZipFile(out) as z:
        assert z.testzip() is None
        assert set(z.namelist())==set(native_after)
        assert all(sha256(z.read(k)).hexdigest()==v for k,v in native_after.items())
    size=out.stat().st_size;assert size<50_000_000
    checksum=sha(out);bundle=CHANNEL+NEW+'-'+checksum[:16]+'.zip'
    assert not (WEB/bundle).exists()
    shutil.copyfile(out,WEB/bundle)
    m.update(version=NEW,size=size,checksum=checksum,url='https://pokerten.com/'+bundle)
    (WEB/MANIFEST).write_text(json.dumps(m,indent=2)+'\n')
    total=sum(p.stat().st_size for p in WEB.rglob('*') if p.is_file())
    candidates=[]
    for f in (WEB/CHANNEL).glob('0.*.zip'):
        if f in [prior,WEB/bundle] or not re.fullmatch(r'0\.\d+\.\d+-[a-f0-9]{16}\.zip',f.name):continue
        candidates.append((tuple(map(int,f.name.split('-')[0].split('.'))),f))
    removed=set()
    for version,f in sorted(candidates)[:-2]:
        if total<970_000_000:break
        if version>=tuple(map(int,OLD.split('.'))) or sha(f)[:16]!=f.stem.split('-')[-1]:continue
        total-=f.stat().st_size;removed.add(f.relative_to(WEB).as_posix());f.unlink()
    assert total<990_000_000
    after=snapshot(WEB)
    assert set(after)==set(original)-removed|{ASSET,bundle}
    assert {k for k in original if k not in removed and original[k]!=after[k]}=={'index.html','assets/release.json',MANIFEST}
    before={**BASE,web_old:original[web_old]}
    checks={k:after[k] for k in [*BASE,ASSET,bundle,web_old]}
    report={'before':before,'checks':checks,'manifest':m,'android':native_after['index.html'],'pruned':sorted(removed)}
    Path('report.json').write_text(json.dumps(report,sort_keys=True))
    print('Verified changes isolated to export asset and release metadata',json.dumps(report),flush=True)
if __name__=='__main__':main()
