from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen,Request
from urllib.parse import urlsplit
from hashlib import sha256
import re,sys,zipfile,subprocess
root=Path(sys.argv[1]);site=root/'site';native=root/'native';site.mkdir();native.mkdir()
def fetch(path):
 return subprocess.check_output(['curl','-fsS','--compressed','--max-time','45','--retry','1','https://pokerten.com/'+path])
index=fetch('index.html')
assert sha256(index).hexdigest()=='bd7eed247229dea00259c8fa05d6af1b63cf3b0ca29b300314b050a12dcd31e2',sha256(index).hexdigest()
(site/'index.html').write_bytes(index)
z=root/'native.zip';z.write_bytes(fetch('mobile-updates/android-13/0.478.65-ce724c202250b80b.zip'))
assert sha256(z.read_bytes()).hexdigest()=='ce724c202250b80bb9075c4e1cf55c816312435da8b5a1948d73a70bb4e2a598'
with zipfile.ZipFile(z) as zip:
 assert all(not p.startswith('/') and '..' not in Path(p).parts for p in zip.namelist())
 zip.extractall(native)
# Copy actual web styles and scripts. Local reference media and vendor scripts
# are resolved from the checksummed native archive, never production RPCs.
urls=sorted(set(x for x in re.findall(r'(?:src|href)="([^"]+)"',index.decode()) if x.startswith(('assets/css/','assets/js/','radiance485.css','assets/sounds/sound-library.css')) and len(x)<180))
def dl(x):
 p=site/urlsplit(x).path;p.parent.mkdir(exist_ok=True,parents=True);p.write_bytes(fetch(x))
with ThreadPoolExecutor(max_workers=8) as pool:list(pool.map(dl,urls))
print('Verified active web and Android references; downloaded',len(urls),'exact public assets')
