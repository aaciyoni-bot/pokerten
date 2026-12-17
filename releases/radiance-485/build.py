from pathlib import Path
import os,sys,json,tarfile,hashlib,subprocess
p=Path('../site')
def digest(file):
 return hashlib.sha256((p/file).read_bytes()).hexdigest()
assert (p/'CNAME').read_text().strip()=='pokerten.com'
r=p/'assets/release.json'
manifest=json.loads(r.read_text())
assert manifest['version']==484
guard=['index.html','assets/release.json','sw.js','assets/js/app-update.js','mobile-updates/android-13/latest.json']
before={f:digest(f) for f in guard}
Path('before.html').write_bytes((p/'index.html').read_bytes())
subprocess.run([sys.executable,'apply.py',p],check=True)
manifest['version']=485
r.write_text(json.dumps(manifest,indent=2)+'\n')
for f in guard[2:]:assert digest(f)==before[f]
checks={f:digest(f) for f in guard+['radiance485.css','genre.webp','assets/avatars/av-pt771-00.webp','assets/avatars/av-pt788-15.webp','casino/world483.html']}
Path('report.json').write_text(json.dumps(dict(before=before,checks=checks)))
