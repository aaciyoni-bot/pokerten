"""Assemble candidate from exact verified pending-free 538 client. No publication."""
from pathlib import Path
from hashlib import sha256
import json,re,shutil,subprocess,zipfile,sys
import client539
temp=Path(sys.argv[1]);site=temp/'site';native=temp/'native'
channel='mobile-updates/android-13/';manifest=channel+'latest.json'
old_zip=channel+'0.478.70-d1c1da8c26907c1d.zip'
def sha(p):return sha256(p.read_bytes()).hexdigest()
def snapshot(root):return {f.relative_to(root).as_posix():sha(f) for f in root.rglob('*') if f.is_file()}
guard={
'index.html':'64fece2b531745729607c104016cc4d78a74e11cf15d5a27b05dd18c3cd93949',
'assets/js/app-update.js':'ddb32040e64eb93315590404f74383744ecb5b23b79dfbf97950b2cf3a3d9285',
'sw.js':'130b8c04236d762dd73116b2921e5896cdcb2f2fc0a993f65697e4ba59a73d0a',
'assets/release.json':'4416a4f63acf98b1dfcbdcd44e051513d699dbb156b67515fdd4b522bf232b79',
manifest:'693ad462a6aeca4c3bb69d025faa9b799f7c18a97a378a8b0d162e3e2a3a4350',
'assets/js/update-safety538.js':'c5f598df587506ec4b1da883e76993ff989e1155d9c8703fd2b8976784f8fa12',
old_zip:'d1c1da8c26907c1da47c9b3fea0fde79c5c02001355b649225f698e1918ee892'}
for k,v in guard.items():assert sha(site/k)==v,k
m=json.loads((site/manifest).read_text())
assert m['version']=='0.478.70' and m['checksum']==guard[old_zip] and m['size']==(site/old_zip).stat().st_size and m['url']=='https://pokerten.com/'+old_zip
native.mkdir()
with zipfile.ZipFile(site/old_zip) as z:
    assert all(not n.startswith('/') and '..' not in Path(n).parts for n in z.namelist())
    assert z.testzip() is None
    z.extractall(native)
assert sha(native/'index.html')=='43a34ef2ec39623a8c054352628efcd4b814198834295994e82afd93bfa1f92f'
assert sha(native/'assets/js/native-update.js')=='4da3a20cb3abf6d5adf2304ecf28af184e9589401215402e594803cf7b476e20'
before=snapshot(site);nb=snapshot(native)
for root,is_native in [(site,False),(native,True)]:
    p=root/'index.html';s=client539.patch(p.read_text())
    if not is_native:s=client539.one(s,'name="app-version" content="538"','name="app-version" content="539"')
    p.write_text(s)
p=native/'assets/js/native-update.js';p.write_text(client539.one(p.read_text(),'version:"0.478.70",runtime:"android-13"','version:"0.478.71",runtime:"android-13"'))
p=site/'sw.js';p.write_text(client539.one(p.read_text(),"type:'POKERTEN_RELEASE',version:538","type:'POKERTEN_RELEASE',version:539"))
p=site/'assets/release.json';p.write_text(client539.one(p.read_text(),'"version": 538','"version": 539'))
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
digest=sha(zipout);bundle=channel+'0.478.71-'+digest[:16]+'.zip'
assert not (site/bundle).exists();shutil.copyfile(zipout,site/bundle)
m.update(version='0.478.71',size=size,checksum=digest,url='https://pokerten.com/'+bundle)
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
print('Exact 539 client candidate assembled; no publish:',json.dumps(report,sort_keys=True))
