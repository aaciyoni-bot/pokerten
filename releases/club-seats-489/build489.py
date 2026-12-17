from pathlib import Path
import hashlib,shutil,zipfile,json,re
from transform import update
web=Path('../../site')
p=Path('../site')
p.mkdir()
channel='mobile-updates/android-13/'
manifest=channel+'latest.json'
def sha(f):return hashlib.sha256(f.read_bytes()).hexdigest()
guard=['index.html','assets/release.json','sw.js',manifest,'radiance485.css']
before={k:sha(web/k) for k in guard}
m=json.loads((web/manifest).read_text())
old='0.478.27'
newversion='0.478.28'
assert m['version']==old and m['runtime']=='android-13' and (m['minNativeBuild'],m['maxNativeBuild'])==(13,16)
assert json.loads((web/'assets/release.json').read_text())['version']==488
previous=web/channel/(old+'-'+m['checksum'][:16]+'.zip')
assert sha(previous)==m['checksum'] and previous.stat().st_size==m['size']
with zipfile.ZipFile(previous) as z:
 names=z.namelist()
 assert len(names)==len(set(names)) and all(not k.startswith('/') and '..' not in Path(k).parts for k in names)
 z.extractall(p)
assert json.loads((p/'assets/release.json').read_text())['version']==478
u=p/'assets/js/native-update.js'
assert u.read_text().count(old)==1
u.write_text(u.read_text().replace(old,newversion))
shutil.copyfile(p/'index.html','before.html')
from seats import patch
patch(web,True)
patch(p,False)
files={str(f.relative_to(p)) for f in p.rglob('*') if f.is_file()}
out=Path('update.zip')
with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
 for k in sorted(files):z.write(p/k,k)
size=out.stat().st_size
print('Size',size,'files',len(files))
assert size<50_000_000
with zipfile.ZipFile(out) as z,zipfile.ZipFile(previous) as src:
 assert z.testzip() is None and set(z.namelist())==files
 for k in names:
  if k.endswith('/'):continue
  if z.read(k)!=src.read(k):
   print('Changed',k)
   assert k in ['index.html','assets/js/native-update.js']
 assert len(files-set(names))==0
 assert newversion.encode() in z.read('assets/js/native-update.js')
 shutil.rmtree(p)
 z.extractall(p)
checksum=sha(out)
path=channel+newversion+'-'+checksum[:16]+'.zip'
assert not (web/path).exists()
shutil.copyfile(out,web/path)
m.update(version=newversion,size=size,checksum=checksum,url='https://pokerten.com/'+path)
(web/manifest).write_text(json.dumps(m,indent=2)+'\n')
checks={k:sha(web/k) for k in guard+[path]}
assert all(before[k]==checks[k] for k in guard if k not in [manifest,"index.html","assets/release.json"])
Path('report.json').write_text(json.dumps(dict(before=before,checks=checks)))
