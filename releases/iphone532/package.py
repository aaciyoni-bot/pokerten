"""Package only the exact tested public frontend and Android proportion adjustment."""
from pathlib import Path
from hashlib import sha256
import json,re,shutil,subprocess,zipfile,sys
from patch import BASE,NATIVE,exact
site=Path(sys.argv[1]);native=Path(sys.argv[2]);report_path=Path(sys.argv[3])
channel='mobile-updates/android-13/'
manifest=channel+'latest.json'
old_zip=channel+'0.478.65-ce724c202250b80b.zip'
guards={'index.html':BASE,'assets/release.json':'a11fa09c2f48e45217aeb6a212eaf8bcf262b34c03ff94b63a5ad3b6262fad2f',manifest:'3ff575ff9ddc76b0480d88529a7697cdc7a48099fa956bb9ff750855f135e038',old_zip:'ce724c202250b80bb9075c4e1cf55c816312435da8b5a1948d73a70bb4e2a598'}
def sha(p):return sha256(p.read_bytes()).hexdigest()
def snapshot(root):return {f.relative_to(root).as_posix():sha(f) for f in root.rglob('*') if f.is_file()}
for k,v in guards.items():assert sha(site/k)==v,k
assert sha(native/'index.html')==NATIVE
web_tested=site/'candidate.html';native_tested=native/'candidate.html'
assert web_tested.is_file() and native_tested.is_file()
def check_js(before,after):
 scripts=lambda x:[(a,b) for a,b in re.findall(r'<script\b([^>]*)>(.*?)</script\s*>',x,re.S|re.I) if b.strip()]
 a,b=scripts(before),scripts(after);assert len(a)==len(b)
 for (attr,old),(newattr,new) in zip(a,b):
  assert attr==newattr
  if old!=new:subprocess.run(['node','--input-type='+('module' if 'type="module"' in attr else 'commonjs'),'--check','-'],input=new.encode(),check=True)
for root,candidate in [(site,web_tested),(native,native_tested)]:
 old=(root/'index.html').read_text();new=candidate.read_text()
 check_js(old,new)
 if root==site:
  new=exact(new,'name="app-version" content="530"','name="app-version" content="532"')
  new=exact(new,'assets/js/app-update.js?v=530','assets/js/app-update.js?v=532')
 (root/'index.html').write_text(new)
 candidate.unlink()
rel=site/'assets/release.json';rel.write_text(exact(rel.read_text(),'"version": 530','"version": 532'))
nu=native/'assets/js/native-update.js';nu.write_text(exact(nu.read_text(),'0.478.65','0.478.66'))
subprocess.run(['node','--check',str(nu)],check=True)
native_after=snapshot(native)
out=site.parent/'update.zip'
with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
 for key in sorted(native_after):
  z.writestr(zipfile.ZipInfo(key,date_time=(2026,12,24,0,0,0)),(native/key).read_bytes(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
with zipfile.ZipFile(out) as z:
 assert z.testzip() is None
 assert set(z.namelist())==set(native_after)
 assert all(sha256(z.read(k)).hexdigest()==v for k,v in native_after.items())
size=out.stat().st_size;assert size<50_000_000
digest=sha(out);bundle=channel+'0.478.66-'+digest[:16]+'.zip'
assert not (site/bundle).exists();shutil.copyfile(out,site/bundle)
m=json.loads((site/manifest).read_text());assert m['version']=='0.478.65'
m.update(version='0.478.66',size=size,checksum=digest,url='https://pokerten.com/'+bundle)
(site/manifest).write_text(json.dumps(m,indent=2)+'\n')
total=sum(p.stat().st_size for p in site.rglob('*') if p.is_file())
# Preserve current and recent rollbacks. Retire only old, hash-identified OTA archives.
pruned=[]
for f in sorted((site/channel).glob('0.*.zip'),key=lambda p:tuple(map(int,p.name.split('-')[0].split('.')))):
 if total<970_000_000:break
 if not re.fullmatch(r'0\.\d+\.\d+-[a-f0-9]{16}\.zip',f.name):continue
 if tuple(map(int,f.name.split('-')[0].split('.'))) >= (0,478,63):continue
 if sha(f)[:16]!=f.stem.split('-')[-1]:continue
 total-=f.stat().st_size;pruned.append(f.relative_to(site).as_posix());f.unlink()
assert total<990_000_000
report={'before':guards,'checks':{k:sha(site/k) for k in [*guards,bundle]},'manifest':m,'native':native_after['index.html'],'pruned':pruned}
report_path.write_text(json.dumps(report,sort_keys=True));print(json.dumps(report,sort_keys=True))
