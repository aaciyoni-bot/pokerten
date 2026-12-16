import json,tarfile,sys,io,copy
from pathlib import Path
from patch import web,auth,sha
source,out,preview=sys.argv[1:]
p=Path(preview)
p.mkdir(exist_ok=True)
with tarfile.open(source,'r:') as src:
    def read(name):return src.extractfile('./'+name).read()
    assert read('CNAME').strip()==b'pokerten.com'
    release=json.loads(read('assets/release.json'))
    assert release['version']==480
    release['version']=481
    assert json.loads(read('mobile-updates/android-13/latest.json'))['version']=='0.478.23'
    assert 'assets/js/poker-auth-481.js' not in {str(Path(i.name)) for i in src}
    changes={'index.html':web(read('index.html')),'assets/js/poker-auth-481.js':auth(read('assets/js/poker-auth.js')),'assets/release.json':(json.dumps(release,indent=2)+'\n').encode()}
    before={n:sha(read(n)) for n in ['index.html','assets/release.json','sw.js','mobile-updates/android-13/latest.json','assets/js/app-update.js']}
    with tarfile.open(out,'x:') as dst:
        for item in src.getmembers():
            key=str(Path(item.name))
            if key in changes:
                obj=copy.deepcopy(item);obj.size=len(changes[key]);obj.pax_headers.pop('size',None)
                dst.addfile(obj,io.BytesIO(changes[key]))
            else:dst.addfile(item,src.extractfile(item) if item.isfile() else None)
        k='assets/js/poker-auth-481.js'
        obj=tarfile.TarInfo('./'+k);obj.size=len(changes[k]);obj.mode=0o644;obj.mtime=src.getmember('./index.html').mtime
        dst.addfile(obj,io.BytesIO(changes[k]))
    (p/'report.js').write_bytes(changes[k])
    (p/'web-index.html').write_bytes(changes['index.html'])
    print(json.dumps(dict(before=before,checks={**before,**{k:sha(v) for k,v in changes.items()}})))
