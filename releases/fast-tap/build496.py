from pathlib import Path
import hashlib,json,shutil,zipfile,re
from fast_tap import patch,PAGES
web=Path('../../site');native=Path('../site');native.mkdir()
channel='mobile-updates/android-13/';manifest=channel+'latest.json'
old='0.478.32';new='0.478.33'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def replace(s,a,b):
 assert s.count(a)==1,a
 return s.replace(a,b)
def change(root,is_web):
 pages=patch(root)
 assert {'casino/index.html','casino/world483.html','casino/table.html'} <= pages
 f=root/'index.html';s=f.read_text()
 assert 'pt-fast-tap-input' in s and 'function SeatReturnCard(' in s and '__REFERENCE__' not in s
 assert 'world-clubs493' in s and 'world-scratch492' in s and 'world-rewards490' in s and 'WorldCardRoom491' in s and 'worldFeatures' in s
 if is_web:
  s=replace(s,'name="app-version" content="493"','name="app-version" content="496"')
  s=replace(s,'app-update.js?v=493','app-update.js?v=496')
  release=root/'assets/release.json';r=json.loads(release.read_text());assert r['version']==493
  release.write_text(json.dumps({**r,'version':496},indent=2)+'\n')
 else:
  p=root/'assets/js/native-update.js';p.write_text(replace(p.read_text(),old,new))
 f.write_text(s)
 return pages
guards=list(PAGES)+['assets/release.json','sw.js',manifest,'radiance485.css']+['assets/world490-'+k+'.png' for k in ('daily','spin','scratch')]
before={k:sha(web/k) for k in guards}
m=json.loads((web/manifest).read_text())
assert m['version']==old and m['runtime']=='android-13' and (m['minNativeBuild'],m['maxNativeBuild'])==(13,16)
prior=web/channel/(old+'-'+m['checksum'][:16]+'.zip')
assert sha(prior)==m['checksum'] and prior.stat().st_size==m['size']
with zipfile.ZipFile(prior) as z:
 names=z.namelist()
 assert len(names)==len(set(names)) and all(not k.startswith('/') and '..' not in Path(k).parts for k in names)
 z.extractall(native)
assert json.loads((native/'assets/release.json').read_text())['version']==478
web_changes=change(web,True); native_changes=change(native,False)
out=Path('update.zip')
with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
 for f in sorted(native.rglob('*')):
  if f.is_file():z.write(f,str(f.relative_to(native)))
size=out.stat().st_size;assert size<50_000_000
with zipfile.ZipFile(out) as z,zipfile.ZipFile(prior) as src:
 assert z.testzip() is None
 previous={k for k in names if not k.endswith('/')}
 assert set(z.namelist())==previous
 assert {k for k in previous if z.read(k)!=src.read(k)}==(native_changes | {'assets/js/native-update.js'})
checksum=sha(out);path=channel+new+'-'+checksum[:16]+'.zip'
assert not (web/path).exists();shutil.copyfile(out,web/path)
m.update(version=new,size=size,checksum=checksum,url='https://pokerten.com/'+path)
(web/manifest).write_text(json.dumps(m,indent=2)+'\n')
total=sum(f.stat().st_size for f in web.rglob('*') if f.is_file())
candidates=[]
for f in (web/channel).glob('0.*.zip'):
 version=f.name.split('-')[0]
 if f in [prior,web/path] or not re.fullmatch(r'0\.\d+\.\d+-[a-f0-9]{16}\.zip',f.name):continue
 candidates.append((tuple(map(int,version.split('.'))),f))
for version,f in sorted(candidates)[:-2]:
 if total<970_000_000:break
 if sha(f)[:16]!=f.stem.split('-')[-1]:continue
 total-=f.stat().st_size
 print('Pruned superseded OTA artifact',f.name);f.unlink()
assert total<990_000_000,'Pages site exceeds safe size'
checks={k:sha(web/k) for k in guards+[path]}
assert all(before[k]==checks[k] for k in guards if k not in (web_changes | {manifest,'assets/release.json'}))
Path('report.json').write_text(json.dumps(dict(before=before,checks=checks,manifest=m)))
print('Verified seat card and fast taps 496 and Android OTA',new,'size',size)

