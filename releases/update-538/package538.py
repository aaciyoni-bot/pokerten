from pathlib import Path
from hashlib import sha256
import json, re, shutil, subprocess, zipfile, sys
import transform
temp=Path(sys.argv[1]); site=temp/'site'; native=temp/'native'
channel='mobile-updates/android-13/'; manifest=channel+'latest.json'
old_zip=channel+'0.478.69-025eed9c66087f7a.zip'
def sha(p):
    with p.open('rb') as f:return sha256(f.read()).hexdigest()
def snapshot(root):return {f.relative_to(root).as_posix():sha(f) for f in root.rglob('*') if f.is_file()}
guards={
'index.html':'2bda5fd7c3465895f56fa94261c7aed89f800d3dfe9f87a88e199619ebd1b95c',
'assets/js/app-update.js':'b55fd8b250dbfc61192bd22a68561e237fd13ca3f50ed63964c91e83cf7a4b58',
'sw.js':'6d1eff12d4f7b180952de9af84183beee7ea65b0d4e71bbbf3d5d336a019954e',
'assets/release.json':'b4245fefaeae28e37a64f2a64c597f1feca28ab37978e40fcc33a26035ce0cff',
manifest:'8d09dae15b5d6c6197aff74746e7a16cf5499595056f7cfab69c6267b2022c05',
old_zip:'025eed9c66087f7a0957cdd445fff9216589da5efb122cb40b8a35d1196c5492'}
for k,v in guards.items():assert sha(site/k)==v,k
assert json.loads((site/'assets/release.json').read_text())['version']==537
m=json.loads((site/manifest).read_text())
assert m['version']=='0.478.69' and m['checksum']==guards[old_zip] and m['size']==(site/old_zip).stat().st_size and m['url']=='https://pokerten.com/'+old_zip
native.mkdir()
with zipfile.ZipFile(site/old_zip) as z:
    assert all(not n.startswith('/') and '..' not in Path(n).parts for n in z.namelist())
    assert z.testzip() is None
    z.extractall(native)
assert sha(native/'index.html')=='adb1c2392a6b042e45cc11b9de727ffaf898cab4c86cb81b07f324337b5074c0'
assert sha(native/'assets/js/native-update.js')=='e2b17d43fcb26f39cd28701a35b13e5dd9481aa15557145844968806e033b88e'
before=snapshot(site); nb=snapshot(native)
shared='assets/js/update-safety538.js'
for root,is_native in ((site,False),(native,True)):
    p=root/'index.html';p.write_text(transform.index(p.read_text(),is_native))
    p=root/('assets/js/native-update.js' if is_native else 'assets/js/app-update.js')
    p.write_text((transform.native if is_native else transform.web)(p.read_text()))
    assert not (root/shared).exists()
    shutil.copyfile(Path(__file__).with_name('update-safety.js'),root/shared)
    for f in (p, root/shared):subprocess.run(['node','--check',str(f)],check=True)
p=site/'sw.js';s=p.read_text()
# A service worker may notify active clients, but must never navigate them.
start=s.index('        for(const client of windows){');end=s.index('\n    })());',start)
s=s[:start]+"        for(const client of windows)client.postMessage({type:'POKERTEN_RELEASE',version:538});"+s[end:]
assert 'client.navigate(' not in s
p.write_text(s);subprocess.run(['node','--check',str(p)],check=True)
p=site/'assets/release.json';p.write_text(transform.once(p.read_text(),'"version": 537','"version": 538'))
na=snapshot(native)
assert set(na)-set(nb)=={shared} and set(nb)<=set(na)
assert {k for k in nb if na[k]!=nb[k]}=={'index.html','assets/js/native-update.js'}
out=temp/'update.zip'
with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for k in sorted(na):z.writestr(zipfile.ZipInfo(k,date_time=(2026,12,28,0,0,0)),(native/k).read_bytes(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
with zipfile.ZipFile(out) as z:
    assert z.testzip() is None and set(z.namelist())==set(na)
    assert all(sha256(z.read(k)).hexdigest()==v for k,v in na.items())
size=out.stat().st_size;assert 0<size<50_000_000
digest=sha(out);bundle=channel+'0.478.70-'+digest[:16]+'.zip'
assert not (site/bundle).exists(); shutil.copyfile(out,site/bundle)
m.update(version='0.478.70',size=size,checksum=digest,url='https://pokerten.com/'+bundle)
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
assert set(after)-set(before)=={bundle,shared}
assert {k for k in before.keys()&after.keys() if before[k]!=after[k]}=={'index.html','sw.js','assets/js/app-update.js','assets/release.json',manifest}
assert after[old_zip]==guards[old_zip]
checks=list(guards)+[bundle,shared]
report={'before':guards,'checks':{k:after[k] for k in checks},'native':na['index.html'],'manifest':m,'pruned':pruned}
(temp/'report.json').write_text(json.dumps(report,sort_keys=True))
print(json.dumps(report,sort_keys=True))
# QA receives the exact assembled files, not independently transformed fixtures.
qa=temp/'qa';qa.mkdir()
for k,name in [('index.html','index.html'),('assets/js/app-update.js','app-update.js')]:shutil.copyfile(site/k,qa/name)
shutil.copyfile(native/'assets/js/native-update.js',qa/'native-native-update.js')
