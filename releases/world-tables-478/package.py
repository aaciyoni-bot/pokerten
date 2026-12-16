import hashlib,copy,io,json,sys,tarfile,zipfile,re
from pathlib import Path
from adapt import patch,sub as replace,casino
from club import fast
def require(cond,msg):
    if not cond:raise ValueError(msg)
guard='<script>\n(function(){\n var opened=false, timer;\n function check(){\n  var root=document.getElementById(\'root\');\n  var pending=!root||!root.childElementCount||root.querySelector(\'.pokerten-launch\');\n  var fallback=document.getElementById(\'pk-recover\');\n  if(!pending){\n   if(fallback)fallback.remove();\n   if(!opened){opened=true;clearInterval(timer)}\n   return;\n  }\n  if(!document.body||fallback||Date.now()-start<12000)return;\n  var el=document.createElement(\'section\');\n  el.id=\'pk-recover\';el.setAttribute(\'role\',\'alert\');\n  el.style.cssText=\'position:fixed;bottom:9%;left:5%;width:90%;z-index:2147483647;border-radius:16px;color:white;background:#102337;padding:18px;box-sizing:border-box;text-align:center;font:16px/1.5 system-ui\';\n  el.innerHTML=\'<strong>POKERTEN</strong><p>Still connecting. Check your connection and try again.</p><button type="button" style="padding:12px 24px;border:0;border-radius:12px;background:#9ce3ff;color:#05172b;font-weight:700">Try again</button>\';\n  el.querySelector(\'button\').onclick=function(){location.reload()};\n  document.body.appendChild(el);\n }\n var start=Date.now();timer=setInterval(check,500);\n window.addEventListener(\'load\',check);\n})();\n</script>'
def tables(reader):
    lobby,table,index,html,css=(reader('casino/'+p).decode() for p in ['lobby.js','table.js','index.html','table.html','casino-lobby.css'])
    return fast(lobby,table,index,html,css),casino(table,html)

CHANNEL='mobile-updates/android-13/'
OLD='0.478.10'
NEW='0.478.11'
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
        club,art=tables(src.read)
        patched=replace(patch(src.read('index.html')).decode(),'</head>',guard+'</head>').encode()
        delta={**club,'index.html':patched,
          'assets/release.json':update_release(src.read('assets/release.json')),
          'assets/js/native-update.js':replace(src.read('assets/js/native-update.js').decode(),OLD,NEW).replace('maxNativeBuild:15','maxNativeBuild:16').encode()}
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
        require(sha(read('index.html'))=='d5ac09429b24382a77f6608f65e959a69b5a8c09c73937b7615d36c2b50990c0','Expected latest WORLD web index')
        oldmanifest=json.loads(read(CHANNEL+'latest.json'))
        require(oldmanifest['version']==OLD and oldmanifest['runtime']=='android-13' and oldmanifest['minNativeBuild']==13 and oldmanifest['maxNativeBuild']==15,'Wrong prior update')
        oldzip=oldmanifest['checksum'];oldpath=CHANNEL+OLD+'-'+oldzip[:16]+'.zip'
        raw=read(oldpath);require(len(raw)==oldmanifest['size'] and sha(raw)==oldzip,'Wrong old update data')
        bundle=zip_patch(raw,preview)
        zipsha=sha(bundle);slug=NEW+'-'+zipsha[:16]+'.zip'
        newmanifest={**oldmanifest,'maxNativeBuild':16,'version':NEW,'size':len(bundle),'checksum':zipsha,'url':'https://pokerten.com/'+CHANNEL+slug}
        web=patch(read('index.html'))
        require(b"onClick:onWorld" in web and b"currentView === 'world'" in web,'WORLD navigation missing')
        (preview/'web-index.html').write_bytes(web)
        club,art=tables(read)
        changes={**art,**club,'index.html':web,
                  'assets/release.json':update_release(read('assets/release.json')),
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
            if tuple(map(int,Path(n).name.split('-')[0].split('.'))) >= (0,478,9):continue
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



