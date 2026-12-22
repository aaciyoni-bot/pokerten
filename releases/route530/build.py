"""Repair read-only tournament table routing from verified release 529."""
from pathlib import Path
from hashlib import sha256
import json,re,shutil,subprocess,zipfile
import patch
RELEASE=Path(__file__).resolve().parent
ROUTE='assets/js/poker-tournament-route-530.js'

WEB=Path('site')
NATIVE=Path('native')
CHANNEL='mobile-updates/android-13/'
MANIFEST=CHANNEL+'latest.json'
OLD,NEW='0.478.64','0.478.65'
BASE={
  "assets/js/app-update.js": "b55fd8b250dbfc61192bd22a68561e237fd13ca3f50ed63964c91e83cf7a4b58",
  "assets/js/clubculation-summary-excel-526.js": "217e24a7fd45d86adaffb21ee42ffb1fd0bb8a73719224494a0eaf9ff08dc868",
  "assets/release.json": "0ee59aff06a63431f5920ea84f94c23b4b89b11979441c9b1bcfa6765b8fe0ae",
  "index.html": "09e49a9cd1b2c615ded9c6f39f7dc64554bb9418010a7fa2d0e0f739c0fa09d1",
  "mobile-updates/android-13/latest.json": "8ac32fcbe75e7f3a1ced14f503980a6af7b1b1eed977b7ce21b3dc36dd31203a",
  "assets/js/poker-viewer-access.js": "1be69f5e30027b4b1158c6a2b729a3a1c2498ffb6a98175edb7954717daf0a31"
}
OLDZIP='8412d860a57c8cf1c42b8c29b0400f015b35ceef21d7f4f1e4ecb91ddfa8c58f'
NATIVE_INDEX='38ec12fdfeb7230d4fb2943a5b1a9249b741a674a8b87a68d13507709f440f42'
MANIFEST_OLD={"version":"0.478.64","runtime":"android-13","minNativeBuild":13,"maxNativeBuild":16,"checksum":"8412d860a57c8cf1c42b8c29b0400f015b35ceef21d7f4f1e4ecb91ddfa8c58f","size":31257566,"url":"https://pokerten.com/mobile-updates/android-13/0.478.64-8412d860a57c8cf1.zip"}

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
    # Patch only the routing path; no server data, chip, betting, or access changes.
    s=patch.apply(original)
    route=root/ROUTE
    assert not route.exists()
    shutil.copyfile(RELEASE/'poker-tournament-route-530.js',route)
    check_js(route.read_text())
    def inline(html):return [(a,b) for a,b in re.findall(r'<script\b([^>]*)>(.*?)</script\s*>',html,re.S|re.I) if b.strip()]
    before=inline(original);after=inline(s)
    assert len(before)==len(after)
    for (attr,old),(newattr,new) in zip(before,after):
        assert attr==newattr
        if old!=new:check_js(new,'module' if 'type="module"' in attr else 'commonjs')
    qa=root/'tests-temporary-route-530.cjs'
    shutil.copyfile(RELEASE/'route.test.cjs',qa)
    try:subprocess.run(['node','--test',str(qa)],check=True)
    finally:qa.unlink()
    if is_web:
        s=once(s,'name="app-version" content="529"','name="app-version" content="530"')
        s=once(s,'assets/js/app-update.js?v=529','assets/js/app-update.js?v=530')
        rel=root/'assets/release.json'
        raw=rel.read_text();assert json.loads(raw)['version']==529
        rel.write_text(once(raw,'"version": 529','"version": 530'))
    else:
        native=root/'assets/js/native-update.js'
        raw=native.read_text();updated_native=once(raw,OLD,NEW)
        check_js(updated_native);native.write_text(updated_native)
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
    assert set(native_after)==set(native_before)|{ROUTE}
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
    assert set(after)==set(original)-removed|{bundle,ROUTE}
    assert {k for k in original if k not in removed and original[k]!=after[k]}=={'index.html','assets/release.json',MANIFEST}
    before=BASE
    checks={k:after[k] for k in [*BASE,bundle,ROUTE]}
    report={'before':before,'checks':checks,'manifest':m,'android':native_after['index.html'],'pruned':sorted(removed)}
    Path('report.json').write_text(json.dumps(report,sort_keys=True))
    print('Verified tournament route recovery and release metadata',json.dumps(report),flush=True)
if __name__=='__main__':main()
