import hashlib,copy,io,json,sys,tarfile,zipfile,re
from pathlib import Path
from patch import patch,require,replace
CHANNEL='mobile-updates/android-13/'
OLD='0.477.1'
NEW='0.478.1'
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
    require(json.loads(raw)['version']==477,'Prior release is not 477')
    result=re.sub(rb'("version"\s*:\s*)477\b',rb'\g<1>478',raw,count=1)
    require(json.loads(result)['version']==478,'Version did not update')
    return result
def zip_patch(raw,preview):
    buf=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(raw)) as src:
        names=src.namelist();require(len(set(names))==len(names),'Duplicate ZIP members')
        delta={'index.html':patch(src.read('index.html'),True),
          'assets/release.json':update_release(src.read('assets/release.json')),
          'assets/js/native-update.js':replace(src.read('assets/js/native-update.js').decode(),OLD,NEW).encode()}
        require(set(delta)<=set(names),'Unexpected native assets')
        with zipfile.ZipFile(buf,'w') as out:
            for info in src.infolist():out.writestr(copy.copy(info),delta[info.filename] if info.filename in delta else src.read(info))
        with zipfile.ZipFile(buf) as out:
            require(out.testzip() is None and set(out.namelist())==set(names),'Bad update ZIP')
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
        require(sha(read('index.html'))=='daed8eec1962bf5080ceb1a6cb6c9a5d839e1c26e7b5a92ba7d74e724fe5b75e','Expected latest WORLD web index')
        oldmanifest=json.loads(read(CHANNEL+'latest.json'))
        require(oldmanifest['version']==OLD and oldmanifest['runtime']=='android-13' and oldmanifest['minNativeBuild']==13 and oldmanifest['maxNativeBuild']==15,'Wrong prior update')
        oldzip=oldmanifest['checksum'];oldpath=CHANNEL+OLD+'-'+oldzip[:16]+'.zip'
        raw=read(oldpath);require(len(raw)==oldmanifest['size'] and sha(raw)==oldzip,'Wrong old update data')
        bundle=zip_patch(raw,preview)
        zipsha=sha(bundle);slug=NEW+'-'+zipsha[:16]+'.zip'
        newmanifest={**oldmanifest,'version':NEW,'size':len(bundle),'checksum':zipsha,'url':'https://pokerten.com/'+CHANNEL+slug}
        web=patch(read('index.html'))
        require(b"onClick:onWorld" in web and b"currentView === 'world'" in web,'WORLD navigation missing')
        (preview/'web-index.html').write_bytes(web)
        changes={'index.html':web,
                  'assets/release.json':update_release(read('assets/release.json')),
                  'sw.js':replace(replace(read('sw.js').decode(),'pokerten-shell-v477','pokerten-shell-v478'),'version:477','version:478').encode(),
                  CHANNEL+'latest.json':(json.dumps(newmanifest,indent=2)+'\n').encode(),CHANNEL+slug:bundle}
        require(set(changes)-set(before)=={CHANNEL+slug},'Unexpected web asset list')
        with tarfile.open(out,'x:') as dst:
            for item in src.getmembers():
                key=str(Path(item.name))
                if key in changes:
                    new=copy.deepcopy(item);data=changes[key];new.size=len(data);new.pax_headers.pop('size',None);dst.addfile(new,io.BytesIO(data))
                else:dst.addfile(item,src.extractfile(item) if item.isfile() else None)
            for name in sorted(changes.keys()-before.keys()):
                info=tarfile.TarInfo('./'+name);info.mode=0o644;info.size=len(changes[name]);dst.addfile(info,io.BytesIO(changes[name]))
    with tarfile.open(out,'r:') as dst:
        after=manifest(dst)
        require(set(after)==set(before)|set(changes),'Unexpected Pages files')
        require(all(after[k]==(sha(changes[k]) if k in changes else before[k]) for k in after),'Unexpected Pages content')
    print(json.dumps({'checks':{k:sha(v) for k,v in changes.items()},'before':{k:before[k] for k in changes if k in before},'manifest':newmanifest}))
if __name__=='__main__':pack(*sys.argv[1:])
