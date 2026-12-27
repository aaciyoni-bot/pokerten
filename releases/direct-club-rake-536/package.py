"""Publish a verified display-only settlement patch against the exact release."""
from pathlib import Path
from hashlib import sha256
import json, re, shutil, subprocess, zipfile, sys
import patch
site=Path(sys.argv[1]);native=Path(sys.argv[2]);qa=json.loads(Path(sys.argv[3]).read_text());report_path=Path(sys.argv[4])
channel='mobile-updates/android-13/'
manifest=channel+'latest.json'
old_zip=channel+'0.478.67-1b8e9f052ffaa0cd.zip'
def sha(p):return sha256(p.read_bytes()).hexdigest()
def snapshot(root):return {f.relative_to(root).as_posix():sha(f) for f in root.rglob('*') if f.is_file()}
def replace(path,a,b):
    old=path.read_text()
    path.write_text(patch.once(old,a,b))
assert sha(site/old_zip)=='1b8e9f052ffaa0cd2132d99133e6b17a9d46595718dd7052d403ff0ec17f51ec'
assert json.loads((site/'assets/release.json').read_text())['version']==535
m=json.loads((site/manifest).read_text())
assert m['version']=='0.478.67' and m['checksum']==sha(site/old_zip)
native.mkdir()
with zipfile.ZipFile(site/old_zip) as z:
    assert all(not n.startswith('/') and '..' not in Path(n).parts for n in z.namelist())
    z.extractall(native)
before=snapshot(site);native_before=snapshot(native)
for label,root in [('web',site),('native',native)]:
    expected=qa[label]
    assert sha(root/'index.html')==expected['index']
    result=patch.patch(root)
    assert all(result[k]==expected[k] for k in result),(label,result,expected)
    assert sha(root/'index.html')==expected['candidate']
    subprocess.run(['node',str(Path(__file__).with_name('test.cjs')),str(root/result['asset']),str(root/result['target'])],check=True)
    if label=='web':
        replace(root/'index.html','name="app-version" content="535"','name="app-version" content="536"')
        replace(root/'index.html','assets/js/app-update.js?v=535','assets/js/app-update.js?v=536')
    else:
        replace(root/'assets/js/native-update.js','0.478.67','0.478.68')
        subprocess.run(['node','--check',str(root/'assets/js/native-update.js')],check=True)
replace(site/'assets/release.json','"version": 535','"version": 536')
na=snapshot(native)
assert set(na)-set(native_before)=={qa['native']['target']}
assert set(native_before)-set(na)==set()
assert {k for k in native_before if na[k]!=native_before[k]}=={'index.html','assets/js/native-update.js'}
out=site.parent/'update.zip'
with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for k in sorted(na):
        z.writestr(zipfile.ZipInfo(k,date_time=(2026,12,27,0,0,0)),(native/k).read_bytes(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
with zipfile.ZipFile(out) as z:
    assert z.testzip() is None
    assert set(z.namelist())==set(na)
    assert all(sha256(z.read(k)).hexdigest()==v for k,v in na.items())
size=out.stat().st_size;assert 0<size<50_000_000
digest=sha(out);bundle=channel+'0.478.68-'+digest[:16]+'.zip'
assert not (site/bundle).exists();shutil.copyfile(out,site/bundle)
m.update(version='0.478.68',size=size,checksum=digest,url='https://pokerten.com/'+bundle)
(site/manifest).write_text(json.dumps(m,indent=2)+'\n')
total=sum(p.stat().st_size for p in site.rglob('*') if p.is_file())
pruned=[]
for f in sorted((site/channel).glob('0.*.zip'),key=lambda p:tuple(map(int,p.name.split('-')[0].split('.')))):
    if total<970_000_000:break
    if not re.fullmatch(r'0\.\d+\.\d+-[a-f0-9]{16}\.zip',f.name):continue
    if tuple(map(int,f.name.split('-')[0].split('.'))) >= (0,478,65):continue
    if sha(f)[:16]!=f.stem.split('-')[-1]:continue
    total-=f.stat().st_size;pruned.append(f.relative_to(site).as_posix());f.unlink()
assert total<990_000_000
after=snapshot(site)
assert set(before)-set(after)==set(pruned)
assert set(after)-set(before)=={bundle,qa['web']['target']}
assert {k for k in before.keys()&after.keys() if before[k]!=after[k]}=={'index.html','assets/release.json',manifest}
checks=['index.html','assets/release.json',manifest,old_zip,qa['web']['asset'],qa['web']['target'],bundle]
guard=['index.html','assets/release.json',manifest,qa['web']['asset']]
report={'before':{k:before[k] for k in guard},'checks':{k:after[k] for k in checks},'native':na['index.html'],'manifest':m,'pruned':pruned}
report_path.write_text(json.dumps(report,sort_keys=True))
print(json.dumps(report,sort_keys=True))
