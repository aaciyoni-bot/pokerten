"""Assemble candidate from exact verified pending-free 538 client. No publication."""
from pathlib import Path
from hashlib import sha256
import json,re,shutil,subprocess,zipfile,sys
import client540
client540.one=lambda s,a,b: s.replace(a,b,1) if s.count(a)==1 else (_ for _ in ()).throw(ValueError(a))
temp=Path(sys.argv[1]);site=temp/'site';native=temp/'native'
channel='mobile-updates/android-13/';manifest=channel+'latest.json'
old_zip=channel+'0.478.71-727464d665bf929b.zip'
def sha(p):return sha256(p.read_bytes()).hexdigest()
def snapshot(root):return {f.relative_to(root).as_posix():sha(f) for f in root.rglob('*') if f.is_file()}
guard={"assets/js/app-update.js":"ddb32040e64eb93315590404f74383744ecb5b23b79dfbf97950b2cf3a3d9285","assets/js/update-safety538.js":"c5f598df587506ec4b1da883e76993ff989e1155d9c8703fd2b8976784f8fa12","assets/release.json":"e719ce9973eb4ef857fb20ddea03075875dabf2a00498bd3ea0d2b97a7e27f2f","index.html":"a7ceb7ac4753b48ca4bec496a24e86ae1a374b841b5669f6590eeb24a4cdc7eb","mobile-updates/android-13/0.478.70-d1c1da8c26907c1d.zip":"d1c1da8c26907c1da47c9b3fea0fde79c5c02001355b649225f698e1918ee892","mobile-updates/android-13/0.478.71-727464d665bf929b.zip":"727464d665bf929bbbda92ca626e944c480607785a39441f8bbd1eed22c8c93f","mobile-updates/android-13/latest.json":"b22df173c3b92d82cdb5e46397d9b2fa15ae6ca37de817b1fad19767f17b3aac","sw.js":"217ee55a6f72a4828d3f221aab4ce7107ef2c35e2831ad540102e4033fea5393"}
for k,v in guard.items():assert sha(site/k)==v,k
m=json.loads((site/manifest).read_text())
assert m['version']=='0.478.71' and m['checksum']==guard[old_zip] and m['size']==(site/old_zip).stat().st_size and m['url']=='https://pokerten.com/'+old_zip
native.mkdir()
with zipfile.ZipFile(site/old_zip) as z:
    assert all(not n.startswith('/') and '..' not in Path(n).parts for n in z.namelist())
    assert z.testzip() is None
    z.extractall(native)
assert sha(native/'index.html')=='1c8dea248ff9eac1f3633a0fe5f60af5460432fff1c83ac951545ac988751f57'
assert 'version:"0.478.71",runtime:"android-13"' in (native/'assets/js/native-update.js').read_text()
before=snapshot(site);nb=snapshot(native)
for root,is_native in [(site,False),(native,True)]:
    p=root/'index.html';s=client540.patch(p.read_text())
    if not is_native:s=client540.one(s,'name="app-version" content="539"','name="app-version" content="540"')
    p.write_text(s)
p=native/'assets/js/native-update.js';p.write_text(client540.one(p.read_text(),'version:"0.478.71",runtime:"android-13"','version:"0.478.72",runtime:"android-13"'))
p=site/'sw.js';p.write_text(client540.one(p.read_text(),"type:'POKERTEN_RELEASE',version:539","type:'POKERTEN_RELEASE',version:540"))
p=site/'assets/release.json';p.write_text(client540.one(p.read_text(),'"version": 539','"version": 540'))
for p in [native/'assets/js/native-update.js',site/'sw.js']:subprocess.run(['node','--check',str(p)],check=True)
na=snapshot(native)
assert set(na)==set(nb)
assert {k for k in nb if nb[k]!=na[k]}=={'index.html','assets/js/native-update.js'}
zipout=temp/'candidate.zip'
with zipfile.ZipFile(zipout,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for k in sorted(na):z.writestr(zipfile.ZipInfo(k,date_time=(2026,12,28,0,0,0)),(native/k).read_bytes(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
with zipfile.ZipFile(zipout) as z:
    assert z.testzip() is None and set(z.namelist())==set(na)
    assert all(sha256(z.read(k)).hexdigest()==v for k,v in na.items())
size=zipout.stat().st_size;assert 0<size<50_000_000
digest=sha(zipout);bundle=channel+'0.478.72-'+digest[:16]+'.zip'
assert not (site/bundle).exists();shutil.copyfile(zipout,site/bundle)
m.update(version='0.478.72',size=size,checksum=digest,url='https://pokerten.com/'+bundle)
(site/manifest).write_text(json.dumps(m,indent=2)+'\n')
# Retain 538 and other recent rollback packages; never prune a current package.
total=sum(p.stat().st_size for p in site.rglob('*') if p.is_file());pruned=[]
for f in sorted((site/channel).glob('0.*.zip'),key=lambda p:tuple(map(int,p.name.split('-')[0].split('.')))):
    if total<970_000_000:break
    if not re.fullmatch(r'0\.\d+\.\d+-[a-f0-9]{16}\.zip',f.name):continue
    if tuple(map(int,f.name.split('-')[0].split('.'))) >= (0,478,65):continue
    if sha(f)[:16]!=f.stem.split('-')[-1]:continue
    total-=f.stat().st_size;pruned.append(f.relative_to(site).as_posix());f.unlink()
assert total<990_000_000
after=snapshot(site)
assert set(before)-set(after)==set(pruned)
assert set(after)-set(before)=={bundle}
assert {k for k in before.keys()&after.keys() if before[k]!=after[k]}=={'index.html','sw.js','assets/release.json',manifest}
assert after[old_zip]==guard[old_zip]
report={'before':guard,'checks':{k:after[k] for k in list(guard)+[bundle]},'native':na['index.html'],'manifest':m,'pruned':pruned}
(temp/'report.json').write_text(json.dumps(report,sort_keys=True))
qa=temp/'qa';qa.mkdir()
for root,name in ((site,'web-index.html'),(native,'native-index.html')):shutil.copyfile(root/'index.html',qa/name)
print('Exact 540 client candidate assembled; no publish:',json.dumps(report,sort_keys=True))
