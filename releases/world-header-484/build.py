import json,tarfile,sys,io,copy
from pathlib import Path
import hashlib
def sha(b):return hashlib.sha256(b).hexdigest()
def web(b):
    assert b'pt-wide482' in b and b'casino/world483.html' in b
    s=b.decode()
    css=Path(__file__).with_name('top.css').read_text()
    for a,v in [('name="app-version" content="483"','name="app-version" content="484"'),('app-update.js?v=483','app-update.js?v=484'),('</head>','<style id="pt-wide484">'+css+'</style></head>')]:
        assert s.count(a)==1,a
        s=s.replace(a,v)
    return s.encode()
source,out,preview=sys.argv[1:]
p=Path(preview)
p.mkdir(exist_ok=True)
with tarfile.open(source,'r:') as src:
    def read(name):return src.extractfile('./'+name).read()
    assert read('CNAME').strip()==b'pokerten.com'
    release=json.loads(read('assets/release.json'))
    assert release['version']==483
    release['version']=484
    assert json.loads(read('mobile-updates/android-13/latest.json'))['version']=='0.478.24'
    for i in src.getmembers():
        key=str(Path(i.name))
        if i.isfile() and key.endswith('.css') and not key.startswith('/') and '..' not in Path(key).parts:
            (p/key).parent.mkdir(exist_ok=True,parents=True)
            (p/key).write_bytes(read(key))
    changes={'index.html':web(read('index.html')),'assets/release.json':(json.dumps(release,indent=2)+'\n').encode()}
    before={n:sha(read(n)) for n in ['index.html','assets/release.json','sw.js','mobile-updates/android-13/latest.json','assets/js/app-update.js']}
    with tarfile.open(out,'x:') as dst:
        for item in src.getmembers():
            key=str(Path(item.name))
            if key in changes:
                obj=copy.deepcopy(item);obj.size=len(changes[key]);obj.pax_headers.pop('size',None)
                dst.addfile(obj,io.BytesIO(changes[key]))
            else:dst.addfile(item,src.extractfile(item) if item.isfile() else None)
    (p/'web-index.html').write_bytes(changes['index.html'])
    print(json.dumps(dict(before=before,checks={**before,**{k:sha(v) for k,v in changes.items()}})))
