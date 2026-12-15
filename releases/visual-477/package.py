"""POKERTEN 477 visual refresh + local chat windows, scoped to the root client.
Pack the exact prior Pages artifact; preserve Firebase, Casino and accounting."""
from pathlib import Path
import hashlib, copy, io, json, re, sys, subprocess, tarfile, zipfile
import desktop
ROOT=Path(__file__).resolve().parent
CHANNEL='mobile-updates/android-13/'
OLD='0.476.1'
NEW='0.477.1'
OLD_ZIP='47a8575848ae3ff70eda5b589f3888ed6e1139367bc5e63bcac07a13cc4b06ae'
ART={p.name:p.read_bytes() for p in (ROOT/'art').iterdir()} if (ROOT/'art').is_dir() else {}
def sha(b):return hashlib.sha256(b).hexdigest()
def require(test,message):
    if not test:raise ValueError(message)
def replace(s,a,b,n=1):
    require(s.count(a)==n,'Unexpected template: '+a[:90])
    return s.replace(a,b)

def patch(body,native=False,predecessor=None):
    if not native:
        # Apply the tested desktop-specific change without touching the phone layout.
        body=desktop.patch(body)
    s=body.decode()
    version=predecessor or ('476' if native else '463')
    s=replace(s,'<meta name="app-version" content="'+version+'">','<meta name="app-version" content="477">')
    s=replace(s,('native-update.js' if native else 'app-update.js')+'?v='+version+'"',('native-update.js' if native else 'app-update.js')+'?v=477"')
    s=replace(s,'</head>','<style id="pt-metallic-477">\n'+(ROOT/'metallic.css').read_text()+'</style>\n</head>')
    s=replace(s,'function useTableChat(', (ROOT/'chat-window.js').read_text()+'\nfunction useTableChat(')
    s=replace(s,'function useTableChat(tableState, tableDocId, user, gameId, showToast) {','function useTableChat(tableState, tableDocId, user, gameId, showToast, enabled=true) {\n  const historyCutoff=useChatHistoryWindow(tableState,user,gameId,tableDocId,enabled);')
    s=replace(s,"].filter(m => !mutedUids.includes(m.uid));", "].filter(m => !mutedUids.includes(m.uid) && Number(m.at)>historyCutoff);")
    s=replace(s,'[rawChat, pendChat, tick, mutedUids]','[rawChat, pendChat, tick, mutedUids, historyCutoff]')
    s=replace(s,"useTableChat(tableState, tableDocId, user, 'poker', showToast)","useTableChat(tableState, tableDocId, user, 'poker', showToast, !headless)")
    for game in ('poker','durak','ofc'):
        a="onLeave: () => {"
        pattern=r"onLeave: \(\) => \{(?=\s*(?:try \{\s*localStorage\.removeItem\('pkResume'\);\s*\} catch \(e\) \{\}\s*)?setLobbyTab\('"+game+r"'\))"
        s,count=re.subn(pattern, "onLeave: () => {\n      endTableChat(effUser,'"+game+"',activeTable?.docId);", s)
        require(count==1,'Missing confirmed leave path for '+game)
    # Replace presentation only; no change to purchase or spectate handlers.
    s=replace(s,'React.createElement("i", {\n    className: "fa-solid fa-coins pt-buyin-icon",','React.createElement("img", {\n    src:"assets/menu/chips.png", alt:"", className: "pt-buyin-icon",')
    s=replace(s,"}, React.createElement('div', {className:'poker-menu-heading'},","}, React.createElement('img',{className:'pt-menu-logo',src:'assets/brand/login-wordmark-v336.webp',alt:'POKERTEN',width:1100,height:367}), React.createElement('div', {className:'poker-menu-heading'},")
    # Render the supplied clip during startup, with normal failure and
    # reduced-motion fallbacks. It cannot delay login beyond 3 seconds.
    s=replace(s,'function PokerLaunchBrand({notice}){','function PokerLaunchBrand({notice,playIntro,onIntroEnd}){')
    s=replace(s,"notice && React.createElement('p',{className:'launch-notice',role:'status'},notice));",
        """playIntro && React.createElement('video',{className:'pt-launch-video',src:'assets/brand/launch-477.mp4',autoPlay:true,muted:true,playsInline:true,preload:'auto','aria-hidden':true,onEnded:onIntroEnd,onError:onIntroEnd}),
      notice && React.createElement('p',{className:'launch-notice',role:'status'},notice));""")
    s=replace(s," const[ready,setReady]=useState(false),[message,setMessage]=useState('');",
        """ const[ready,setReady]=useState(false),[message,setMessage]=useState('');
 const[playIntro,setPlayIntro]=useState(()=>{try{return !matchMedia('(prefers-reduced-motion: reduce)').matches&&!sessionStorage.getItem('pt.intro.477');}catch(_){return false;}});
 useEffect(()=>{if(!playIntro)return;try{sessionStorage.setItem('pt.intro.477','1');}catch(_){}const tm=setTimeout(()=>setPlayIntro(false),3000);return()=>clearTimeout(tm);},[playIntro]);""")
    s=replace(s,"if(ready)return React.createElement(App);","if(ready&&!playIntro)return React.createElement(App);")
    s=replace(s,"return React.createElement(PokerLaunchBrand,{notice:message});","return React.createElement(PokerLaunchBrand,{notice:message,playIntro,onIntroEnd:()=>setPlayIntro(false)});")
    # Cache-bust the new icon paths while preserving the installed app identity.
    for name in ('orbital-icon192.png','orbital-apple180.png'):
        s=s.replace('assets/brand/'+name,'assets/brand/'+name+'?v=477')
    b=s.encode()
    script=b.split(b'<script>')[-1].split(b'</script>')[0]
    require(b'function useChatHistoryWindow(' in script and b'function PokerLaunch(' in script,'Missing app script')
    subprocess.run(['node','--check','-'],input=script,check=True)
    return b

def asset_changes():
    require(set(ART)=={'orbital-icon192.png','orbital-icon512.png','orbital-apple180.png','orbital-maskable512.png','launch-477.mp4'},'Wrong art list')
    return {'assets/brand/'+k:v for k,v in ART.items()}
def update_release(raw,version):
    s=raw.decode()
    require(json.loads(s)['version']==version,'Wrong release')
    return replace(s,'"version": '+str(version),'"version": 477').encode()
def casino_changes(read,native=False):
    # The independently verified v476 table layouts must survive this release.
    # Refresh the shared presentation only; preserve game artwork and mechanics.
    checks=json.loads((ROOT/'casino-476.json').read_text())
    changed={}
    for path,digest in checks.items():
        data=read(path)
        # Native API and its offline vendor imports differ from the website.
        # Their exact original contents are already covered by OLD_ZIP and
        # the all-member comparison. Compare presentation assets cross-platform.
        if native and path in ('casino/api.js','casino/ui-values.js','casino/style.css'):
            continue
        normalized=data.replace(b'href="../index.html"',b'href="../"') if native and path in ('casino/index.html','casino/lobby.js','casino/table.js') else data
        require(sha(normalized)==digest,'Unexpected Casino 476 asset: '+path)
        if path=='casino/shared.css':
            # The reference-led surface is CSS only; the odds and active
            # card coordinates remain the existing game-specific layouts.
            changed[path]=data+b'\n'+(ROOT/'casino-477.css').read_bytes()
        elif path=='casino/table.js':
            # Seats use the same numbered medallion before and after joining.
            # The actual source uses a quoted join button with a full aria-label.
            old=b'"><b>+</b>Seat '
            require(data.count(old)==1,'Missing existing seat marker')
            changed[path]=data.replace(old,b'">')
            subprocess.run(['node','--input-type=module','--check','-'],input=changed[path],check=True)
        elif path in ('casino/index.html','casino/table.html'):
            require(data.count(b'?v=476"')>=2,'Missing Casino cache keys')
            changed[path]=data.replace(b'?v=476"',b'?v=477"')
    return changed

def native_changes(files,version=476,prev=OLD):
    return {**asset_changes(),**(casino_changes(files,True) if version==476 else {}),'index.html':patch(files('index.html'),True,str(version)),
       'assets/release.json':update_release(files('assets/release.json'),version),
       'assets/js/native-update.js':replace(files('assets/js/native-update.js').decode(),prev,NEW).encode()}
def zip_patch(raw,version=476,prev=OLD):
    buf=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(raw)) as src:
        names=src.namelist();require(len(set(names))==len(names),'Duplicate ZIP members')
        delta=native_changes(src.read,version,prev)
        require(set(delta)-set(names)=={'assets/brand/launch-477.mp4'},'Unexpected missing native asset')
        with zipfile.ZipFile(buf,'w') as out:
            for info in src.infolist():out.writestr(copy.copy(info),delta.get(info.filename) if info.filename in delta else src.read(info))
            for n in sorted(set(delta)-set(names)):
                info=zipfile.ZipInfo(n);info.compress_type=zipfile.ZIP_STORED;info.external_attr=0o100644<<16
                out.writestr(info,delta[n])
        with zipfile.ZipFile(buf) as out:
            require(out.testzip() is None and set(out.namelist())==set(names)|set(delta),'Bad update ZIP')
            for n in out.namelist():
                require(out.read(n)==(delta[n] if n in delta else src.read(n)),'Unexpected native change: '+n)
    result=buf.getvalue();require(len(result)<50_000_000,'Update too large')
    return result

def pack(source,out):
    with tarfile.open(source,'r:') as src:
        before=desktop.manifest(src)
        def read(n):return src.extractfile('./'+n).read()
        require(read('CNAME').strip()==b'pokerten.com','Wrong host')
        oldmanifest=json.loads(read(CHANNEL+'latest.json'))
        require(oldmanifest['version']==OLD and oldmanifest['runtime']=='android-13' and oldmanifest['minNativeBuild']==13 and oldmanifest['maxNativeBuild']==15 and oldmanifest['checksum']==OLD_ZIP,'Wrong prior update')
        oldpath=CHANNEL+OLD+'-'+OLD_ZIP[:16]+'.zip'
        raw=read(oldpath);require(len(raw)==oldmanifest['size'] and sha(raw)==OLD_ZIP,'Wrong old update data')
        bundle=zip_patch(raw)
        zipsha=sha(bundle);slug=NEW+'-'+zipsha[:16]+'.zip'
        manifest={**oldmanifest,'version':NEW,'size':len(bundle),'checksum':zipsha,'url':'https://pokerten.com/'+CHANNEL+slug}
        changes={**asset_changes(),**casino_changes(read),
                  'index.html':patch(read('index.html')),
                  'assets/release.json':update_release(read('assets/release.json'),463),
                  'sw.js':replace(replace(read('sw.js').decode(),'pokerten-shell-v463','pokerten-shell-v477'),'version:463','version:477').encode(),
                  CHANNEL+'latest.json':(json.dumps(manifest,indent=2)+'\n').encode(),CHANNEL+slug:bundle}
        require(set(changes)-set(before)=={'assets/brand/launch-477.mp4',CHANNEL+slug},'Unexpected web asset list')
        with tarfile.open(out,'x:') as dst:
            for item in src.getmembers():
                key=str(Path(item.name))
                if key in changes:
                    new=copy.deepcopy(item);data=changes[key];new.size=len(data);new.pax_headers.pop('size',None);dst.addfile(new,io.BytesIO(data))
                else:dst.addfile(item,src.extractfile(item) if item.isfile() else None)
            for name in sorted(changes.keys()-before.keys()):
                info=tarfile.TarInfo('./'+name);info.mode=0o644;info.size=len(changes[name]);dst.addfile(info,io.BytesIO(changes[name]))
    with tarfile.open(out,'r:') as dst:
        after=desktop.manifest(dst)
        require(set(after)==set(before)|set(changes),'Unexpected Pages files')
        require(all(after[k]==(sha(changes[k]) if k in changes else before[k]) for k in after),'Unexpected Pages content')
    public={k:sha(v) for k,v in changes.items()}
    for path,digest in json.loads((ROOT/'casino-476.json').read_text()).items():
        public.setdefault(path,digest)
    print(json.dumps({'checks':public,'manifest':manifest}))
if __name__=='__main__':pack(*sys.argv[1:])
