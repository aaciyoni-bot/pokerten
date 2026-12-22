"""Isolated WORLD spectator update from verified release 526."""
from pathlib import Path
from hashlib import sha256
import json,re,shutil,subprocess,zipfile
import patch

WEB=Path('site')
NATIVE=Path('native')
CHANNEL='mobile-updates/android-13/'
MANIFEST=CHANNEL+'latest.json'
OLD,NEW='0.478.62','0.478.63'
BASE={
'index.html':'c82b7b6363f7aed3fe173a1a37579300a1c4322e653475feef1a8f1c0e964da5',
'assets/release.json':'b40bc26868ca72f006a25b698c21f903551aff5ac46562568b87251755208569',
'assets/js/app-update.js':'b55fd8b250dbfc61192bd22a68561e237fd13ca3f50ed63964c91e83cf7a4b58',
'assets/js/clubculation-summary-excel-526.js':'217e24a7fd45d86adaffb21ee42ffb1fd0bb8a73719224494a0eaf9ff08dc868',
MANIFEST:'eb5be9daae23fbd590f240a159c5dc64b284e21d2ca9da1a65c92aab8b6c9ef6',
}
OLDZIP='e4dcbcdf9515184dd63c656fea0959f11e90f9f66459bc22827ee97c96cf7217'
NATIVE_INDEX='06daa5c8aaddd5604955d8f851f6b38b1abb47390a93b73fb42156a79a4e189c'
MANIFEST_OLD={'checksum':OLDZIP,'maxNativeBuild':16,'minNativeBuild':13,'runtime':'android-13','size':31256961,'url':'https://pokerten.com/'+CHANNEL+OLD+'-'+OLDZIP[:16]+'.zip','version':OLD}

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
    s=patch.apply(original)
    if is_web:
        s=once(s,'name="app-version" content="526"','name="app-version" content="527"')
        s=once(s,'assets/js/app-update.js?v=526','assets/js/app-update.js?v=527')
        rel=root/'assets/release.json'
        raw=rel.read_text();assert json.loads(raw)['version']==526
        rel.write_text(once(raw,'"version": 526','"version": 527'))
    else:
        native=root/'assets/js/native-update.js'
        raw=native.read_text();updated_native=once(raw,OLD,NEW)
        check_js(updated_native);native.write_text(updated_native)
    # Check syntax of every changed inline script, plus existing settlement and club engine isolation.
    def inline(html):
        return [(a,b) for a,b in re.findall(r'<script\b([^>]*)>(.*?)</script\s*>',html,re.S|re.I) if b.strip()]
    before=inline(original); after=inline(s)
    assert len(before)==len(after)
    for (attr,old),(newattr,new) in zip(before,after):
        assert attr==newattr
        if old!=new:check_js(new,'module' if 'type="module"' in attr else 'commonjs')
    anchor='// Integrated into the same React tree and account session as WORLD and the club lobby.'
    # The only edits after the shared felt are inside the WORLD watch/player function.
    # The later Club poker seat renderer remains byte-for-byte identical.
    key='!isSeated && !tableState?.tournamentId && (() => {'
    assert original[original.index(key):]==s[s.index(key):]
    index.write_text(s)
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
    stage(WEB,True)
    stage(NATIVE,False)
    native_after=snapshot(NATIVE)
    assert set(native_after)==set(native_before)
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
    assert set(after)==set(original)-removed|{bundle}
    assert {k for k in original if k not in removed and original[k]!=after[k]}=={'index.html','assets/release.json',MANIFEST}
    before=BASE
    checks={k:after[k] for k in [*BASE,bundle]}
    report={'before':before,'checks':checks,'manifest':m,'android':native_after['index.html'],'pruned':sorted(removed)}
    Path('report.json').write_text(json.dumps(report,sort_keys=True))
    print('Verified changes isolated to WORLD observer and release metadata',json.dumps(report),flush=True)
if __name__=='__main__':main()
