from pathlib import Path
import base64, hashlib, json, shutil, zipfile, re
here=Path(__file__).resolve().parent
web=Path('../../site')
native=Path('../site')
native.mkdir()
channel='mobile-updates/android-13/'
manifest=channel+'latest.json'
old='0.478.28'
new='0.478.29'
kinds=('daily','spin','scratch')
oldhashes={
 'daily':'85ec28409d0deabbdc4f0b2ef5359685b83b9ac936d3382e48fa4635eb040b5d',
 'spin':'a91e0308d20c26f721dbe1c42850ff15cc74d8e6014a1d075f9868448ff8e62e',
 'scratch':'cdac614c6451c16c13c77603dd28ff3afdc44a222a0f3f2b818956d9b0ab5ba0',
}
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def replace(s,a,b):
 assert s.count(a)==1,'Unexpected release marker: '+a
 return s.replace(a,b)
assets={'assets/world490-'+k+'.png':base64.b64decode((here/(k+'.b64')).read_text().strip(),validate=True) for k in kinds}
for data in assets.values():
 assert data[:8]==b'\x89PNG\r\n\x1a\n' and data[25]==6,'Expected RGBA PNG'
def patch(root,is_web):
 f=root/'index.html'
 original=f.read_text()
 s=replace(original,"assets/world13-'+kind+'.png'","assets/world490-'+kind+'.png'")
 s=replace(s,'</head>','<style id="world-rewards490">'+(here/'bonus.css').read_text()+'</style></head>')
 if is_web:
  s=replace(s,'name="app-version" content="489"','name="app-version" content="490"')
  s=replace(s,'app-update.js?v=489','app-update.js?v=490')
  p=root/'assets/release.json'
  r=json.loads(p.read_text())
  assert r['version']==489
  p.write_text(json.dumps({**r,'version':490},indent=2)+'\n')
 else:
  p=root/'assets/js/native-update.js'
  p.write_text(replace(p.read_text(),old,new))
 for k in kinds:
  assert sha(root/('assets/world13-'+k+'.png'))==oldhashes[k],k
 for name,data in assets.items():
  p=root/name
  assert not p.exists()
  p.write_bytes(data)
 f.write_text(s)
 # All actions, timers, wallet operations and modal scripts must remain byte-identical.
 expected=s.replace('<style id="world-rewards490">'+(here/'bonus.css').read_text()+'</style>','').replace("assets/world490-'+kind+'.png'","assets/world13-'+kind+'.png'")
 if is_web:expected=expected.replace('name="app-version" content="490"','name="app-version" content="489"').replace('app-update.js?v=490','app-update.js?v=489')
 assert expected==original
guards=['index.html','assets/release.json','sw.js',manifest,'radiance485.css']+['assets/world13-'+k+'.png' for k in kinds]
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
patch(web,True)
patch(native,False)
out=Path('update.zip')
with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
 for f in sorted(native.rglob('*')):
  if f.is_file():z.write(f,str(f.relative_to(native)))
size=out.stat().st_size
assert size<50_000_000
with zipfile.ZipFile(out) as z,zipfile.ZipFile(prior) as src:
 assert z.testzip() is None
 previous={k for k in names if not k.endswith('/')}
 assert set(z.namelist())==previous|set(assets)
 assert {k for k in previous if z.read(k)!=src.read(k)}=={'index.html','assets/js/native-update.js'}
 for k,b in assets.items():assert z.read(k)==b
checksum=sha(out)
path=channel+new+'-'+checksum[:16]+'.zip'
assert not (web/path).exists()
shutil.copyfile(out,web/path)
m.update(version=new,size=size,checksum=checksum,url='https://pokerten.com/'+path)
(web/manifest).write_text(json.dumps(m,indent=2)+'\n')
# Keep rollback bundles; prune only earlier superseded OTA artifacts if the Pages size would exceed its limit.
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
 print('Pruned superseded OTA artifact',f.name)
 f.unlink()
assert total<990_000_000,'Pages site exceeds safe size'
checks={k:sha(web/k) for k in guards+[path]+list(assets)}
assert all(before[k]==checks[k] for k in guards if k not in [manifest,'index.html','assets/release.json'])
Path('report.json').write_text(json.dumps(dict(before=before,checks=checks,manifest=m)))
print('Verified web 490 and Android OTA',new,'size',size)
