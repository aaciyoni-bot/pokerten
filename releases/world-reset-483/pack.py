import hashlib,copy,io,json,sys,tarfile,zipfile,re
from pathlib import Path
from fix import patch
art={}
def require(ok,msg):
    if not ok: raise ValueError(msg)
def replace(s,a,b):
    require(s.count(a)==1,a)
    return s.replace(a,b)
def casino(read):
    s,h=patch(read('casino/world14.js'),read('casino/world14.html'))
    return {'casino/world483.js':s.encode(),'casino/world483.html':replace(h,'world14.js','world483.js').encode()}
def page(raw):
    return replace(raw.decode(),'casino/world14.html','casino/world483.html').encode()
CHANNEL='mobile-updates/android-13/'
OLD='0.478.23'
NEW='0.478.24'
def sha(b):return hashlib.sha256(b).hexdigest()
def manifest(archive):
    files={}
    for member in archive:
        name=str(Path(member.name))
        require(name not in files and not name.startswith('/') and '..' not in Path(name).parts,'Unexpected Pages path: '+name)
        if member.isdir():files[name]=None
        elif member.isfile():
            h=hashlib.sha256()
            with archive.extractfile(member) as f:
                for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
            files[name]=h.hexdigest()
        else:raise ValueError('Unexpected member '+name)
    return files
def update_release(raw):
    require(json.loads(raw)['version']==478,'Expected release 478')
    return raw
def zip_patch(raw,preview):
    buf=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(raw)) as src:
        names=src.namelist();require(len(set(names))==len(names),'Duplicate ZIP members')
        art.update(casino(src.read))
        delta={'index.html':page(src.read('index.html')),
          'assets/release.json':update_release(src.read('assets/release.json')),
          'assets/js/native-update.js':replace(src.read('assets/js/native-update.js').decode(),OLD,NEW).encode()}
        require(set(delta)<=set(names),'Unexpected native assets')
        with zipfile.ZipFile(buf,'w') as out:
            for info in src.infolist():out.writestr(copy.copy(info),delta[info.filename] if info.filename in delta else src.read(info))
            for n,b in art.items():out.writestr(n,b)
        delta.update(art)
        with zipfile.ZipFile(buf) as out:
            require(out.testzip() is None and set(out.namelist())==set(names)|set(art),'Bad update ZIP')
            for n in out.namelist():
                require(out.read(n)==(delta[n] if n in delta else src.read(n)),'Unexpected native change: '+n)
            out.extractall(preview)
    result=buf.getvalue();require(len(result)<50_000_000,'Update too large')
    return result
def pack(source,out,preview_path):
    preview=Path(preview_path);preview.mkdir(parents=True,exist_ok=True)
    with tarfile.open(source,'r:') as src:
        before=manifest(src)
        def read(n):return src.extractfile('./'+n).read()
        require(read('CNAME').strip()==b'pokerten.com','Wrong host')
        require(json.loads(read('assets/release.json'))['version']==482,'Wrong web base')
        oldmanifest=json.loads(read(CHANNEL+'latest.json'))
        require(oldmanifest['version']==OLD and oldmanifest['runtime']=='android-13' and oldmanifest['minNativeBuild']==13 and oldmanifest['maxNativeBuild']==16,'Wrong prior update')
        oldzip=oldmanifest['checksum'];oldpath=CHANNEL+OLD+'-'+oldzip[:16]+'.zip'
        raw=read(oldpath);require(len(raw)==oldmanifest['size'] and sha(raw)==oldzip,'Wrong old update data')
        bundle=zip_patch(raw,preview)
        zipsha=sha(bundle);slug=NEW+'-'+zipsha[:16]+'.zip'
        newmanifest={**oldmanifest,'version':NEW,'size':len(bundle),'checksum':zipsha,'url':'https://pokerten.com/'+CHANNEL+slug}
        require(casino(read)==art,'World source mismatch')
        web=page(read('index.html')).decode()
        web=replace(web,'name="app-version" content="482"','name="app-version" content="483"')
        web=replace(web,'app-update.js?v=482','app-update.js?v=483').encode()
        (preview/'web-casino').mkdir()
        for k,v in art.items():(preview/'web-casino'/Path(k).name).write_bytes(v)
        require(b"onClick:onWorld" in web and b"currentView === 'world'" in web,'WORLD navigation missing')
        (preview/'web-index.html').write_bytes(web)
        changes={**art,'index.html':web,
                  'assets/release.json':(json.dumps({**json.loads(read('assets/release.json')),'version':483},indent=2)+'\n').encode(),
                  'sw.js':read('sw.js'),
                  CHANNEL+'latest.json':(json.dumps(newmanifest,indent=2)+'\n').encode(),CHANNEL+slug:bundle}
        require(set(changes)-set(before)=={CHANNEL+slug}|set(art),'Unexpected web asset list')
        # Bound the static deployment. Keep current and previous rollback bundles.
        candidates=sorted((n for n in before if re.fullmatch(re.escape(CHANNEL)+r'0\.\d+\.\d+-[a-f0-9]{16}\.zip',n) and n!=oldpath),key=lambda n:tuple(map(int,Path(n).name.split('-')[0].split('.'))))
        skip=set()
        estimate=Path(source).stat().st_size+len(bundle)+sum(map(len,art.values()))+1_000_000
        print('Estimated size',estimate,'bundle count',len(candidates)+1,file=sys.stderr)
        for n in candidates[:-1]:
            if estimate<980_000_000:break
            if tuple(map(int,Path(n).name.split('-')[0].split('.'))) >= (0,478,10):continue
            if sha(read(n))[:16]!=Path(n).stem.split('-')[-1]:continue
            print('Omitting superseded OTA from new snapshot',n,file=sys.stderr)
            skip.add(n)
            estimate-=src.getmember('./'+n).size
        with tarfile.open(out,'x:') as dst:
            for item in src.getmembers():
                key=str(Path(item.name))
                if key in skip:continue
                if key in changes:
                    new=copy.deepcopy(item);data=changes[key];new.size=len(data);new.pax_headers.pop('size',None);dst.addfile(new,io.BytesIO(data))
                else:dst.addfile(item,src.extractfile(item) if item.isfile() else None)
            for name in sorted(changes.keys()-before.keys()):
                info=tarfile.TarInfo('./'+name);info.mtime=src.getmember('./index.html').mtime;info.mode=0o644;info.size=len(changes[name]);dst.addfile(info,io.BytesIO(changes[name]))
    with tarfile.open(out,'r:') as dst:
        after=manifest(dst)
        require(set(after)==(set(before)-skip)|set(changes),'Unexpected Pages files')
        require(all(after[k]==(sha(changes[k]) if k in changes else before.get(k)) for k in after),'Unexpected Pages content')
    print(json.dumps({'checks':{k:sha(v) for k,v in changes.items()},'before':{k:before[k] for k in changes if k in before},'manifest':newmanifest}))
if __name__=='__main__':pack(*sys.argv[1:])




