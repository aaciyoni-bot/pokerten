import json,tarfile,sys,io,copy
from pathlib import Path
import hashlib
def sha(b):return hashlib.sha256(b).hexdigest()
def web(b):
    assert sha(b)=='eed67efa45355a70c1302922185dd73149d9870b5c6ef49735ba2639f571b908'
    s=b.decode()
    css=Path(__file__).with_name('desktop.css').read_text()
    for a,v in [('name="app-version" content="481"','name="app-version" content="482"'),('app-update.js?v=481','app-update.js?v=482'),('</head>','<style id="pt-wide482">'+css+'</style></head>')]:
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
    assert release['version']==481
    release['version']=482
    assert json.loads(read('mobile-updates/android-13/latest.json'))['version']=='0.478.23'
    for i in src.getmembers():
        key=str(Path(i.name))
        if i.isfile() and key.endswith('.css') and not key.startswith('/') and '..' not in Path(key).parts:
            (p/key).parent.mkdir(exist_ok=True,parents=True)
            (p/key).write_bytes(read(key))
        if i.isfile() and key.endswith(('.js','.html')) and i.size<12000000:
            data=read(key)
            if b"className:'x-nav'" in data:
                at=data.index(b"className:'x-nav'")
                print(key,data[at-360:at+500],file=sys.stderr)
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
