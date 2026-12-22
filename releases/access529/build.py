"""Isolated access-session recovery from verified release 527."""
from pathlib import Path
from hashlib import sha256
import json,re,shutil,subprocess,zipfile
RELEASE=Path(__file__).resolve().parent
ACCESS='assets/js/poker-viewer-access.js'

WEB=Path('site')
NATIVE=Path('native')
CHANNEL='mobile-updates/android-13/'
MANIFEST=CHANNEL+'latest.json'
OLD,NEW='0.478.63','0.478.64'
BASE={
  "assets/js/app-update.js": "b55fd8b250dbfc61192bd22a68561e237fd13ca3f50ed63964c91e83cf7a4b58",
  "assets/js/clubculation-summary-excel-526.js": "217e24a7fd45d86adaffb21ee42ffb1fd0bb8a73719224494a0eaf9ff08dc868",
  "assets/release.json": "b5dab4c1a5454c43effa3072f9c1c1a3eac3987d849e4b2a5bf65ac872091806",
  "index.html": "87251961279e8b56d3427a36d312e790946ed30ea04b78edb99ac6cfd9d5b8cf",
  "mobile-updates/android-13/latest.json": "9999f499d7cba30b6bde7a846db67c2718cb10bedec82bbfacb776b3d251ce0b",
  "assets/js/poker-viewer-access.js": "05ac9c53ea831049b32c2e8d57f66f75d3bc00f2799944bd807b8523457104ff"
}
OLDZIP='d2ae2b595f355f6b94ba0ec044463a51c28d8661a51d70fcd79f028dbf135120'
NATIVE_INDEX='09c51b94be09cb12accba717bfbbd3d5f615dfe7ca9b680f24c8fd5a0406c669'
MANIFEST_OLD={"checksum":"d2ae2b595f355f6b94ba0ec044463a51c28d8661a51d70fcd79f028dbf135120","maxNativeBuild":16,"minNativeBuild":13,"runtime":"android-13","size":31257389,"url":"https://pokerten.com/mobile-updates/android-13/0.478.63-d2ae2b595f355f6b.zip","version":"0.478.63"}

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
    assert sha(root/ACCESS)==BASE[ACCESS], ('unexpected access implementation',str(root))
    # The existing authenticated toolbar and balancing logic are not modified.
    assert "isGod && !toolsOpen && React.createElement('button'" in original
    assert 'Toggle GOD view' in original and 'Balancing two tables' in original
    s=once(original,'assets/js/poker-viewer-access.js?v=381','assets/js/poker-viewer-access.js?v=529')
    changed=(RELEASE/'poker-viewer-access.js').read_bytes()
    assert changed!=(root/ACCESS).read_bytes()
    check_js(changed.decode())
    (root/ACCESS).write_bytes(changed)
    # Validate the exact shipped implementation with a mock server, no real user or game state.
    qa=root/'tests-temporary-access-529.cjs'
    qa.write_text((RELEASE/'viewer-access.test.cjs').read_text().replace('../assets/js/poker-viewer-access','./assets/js/poker-viewer-access'))
    try:subprocess.run(['node','--test',str(qa)],check=True)
    finally:qa.unlink()
    if is_web:
        s=once(s,'name="app-version" content="527"','name="app-version" content="529"')
        s=once(s,'assets/js/app-update.js?v=527','assets/js/app-update.js?v=529')
        rel=root/'assets/release.json'
        raw=rel.read_text();assert json.loads(raw)['version']==527
        rel.write_text(once(raw,'"version": 527','"version": 529'))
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
    assert set(native_after)==set(native_before)
    assert {k for k in native_before if native_before[k]!=native_after[k]}=={'index.html','assets/js/native-update.js',ACCESS}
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
    assert {k for k in original if k not in removed and original[k]!=after[k]}=={'index.html','assets/release.json',MANIFEST,ACCESS}
    before=BASE
    checks={k:after[k] for k in [*BASE,bundle]}
    report={'before':before,'checks':checks,'manifest':m,'android':native_after['index.html'],'pruned':sorted(removed)}
    Path('report.json').write_text(json.dumps(report,sort_keys=True))
    print('Verified access-session recovery and release metadata',json.dumps(report),flush=True)
if __name__=='__main__':main()
