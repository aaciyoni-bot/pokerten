"""Android OTA only: verified web 462 + the complete 0.455.1 native runtime."""
import copy, hashlib, io, json, re, subprocess, sys, tarfile, zipfile
from pathlib import Path

def sha(data):return hashlib.sha256(data).hexdigest()
def check(ok,err):
    if not ok:raise ValueError(err)
def one(x,a,b):
    check(x.count(a)==1,'Unexpected marker: '+repr(a[:55]));return x.replace(a,b)
def run(cmd,data=None):subprocess.run(cmd,input=data,check=True)
# Only the 40 unique text blocks changed in the 455 to 462 web releases.
# Half-open line slices from pinned Android 455 and web 462, respectively.
# This excludes the web loader, CDN assets, native settings and Firebase client.
SLICES=[(1078, 1083, 1165, 1170), (1102, 1107, 1189, 1194), (1244, 1248, 1675, 1811), (1271, 1280, 1834, 1843), (2118, 2122, 2681, 2686), (2329, 2341, 2893, 2927), (5019, 5033, 5848, 5863), (6615, 6619, 7435, 7448), (6806, 6815, 7635, 7642), (6824, 6829, 7651, 7656), (6852, 6857, 7679, 7686), (7058, 7065, 7887, 7896), (7698, 7702, 8529, 8548), (7713, 7719, 8559, 8565), (7729, 7734, 8575, 8580), (7747, 7754, 8593, 8600), (7774, 7778, 8620, 8625), (7828, 7833, 8675, 8680), (8099, 8106, 8946, 8953), (8148, 8155, 8995, 9003), (8160, 8167, 9008, 9016), (8702, 8707, 9551, 9556), (8785, 8794, 9634, 9643), (8826, 8835, 9675, 9684), (8837, 8847, 9686, 9698), (8886, 8891, 9737, 9742), (8893, 8898, 9744, 9749), (8916, 8921, 9767, 9772), (8923, 8928, 9774, 9779), (8943, 8948, 9794, 9799), (10022, 10028, 10873, 10879), (10452, 10457, 11303, 11308), (10527, 10532, 11378, 11383), (11078, 11086, 11929, 11939), (11137, 11142, 11990, 11995), (11148, 11153, 12001, 12006), (11184, 11189, 12037, 12042), (11192, 11216, 12045, 12062), (11228, 11233, 12074, 12079), (11384, 11389, 12230, 12235)]
channel='./mobile-updates/android-13/'
base_sha='e4b6c51b3d8f2b6ce69cef2f1de3071f09b3f96ff7145a554cddf13a52e7b606'
def package(src, work, result=None):
    work.mkdir(exist_ok=True,parents=True)
    def save(name,data):
        file=work/name;file.parent.mkdir(exist_ok=True,parents=True);file.write_bytes(data);return file
    with open(src,'rb') as f:check(hashlib.file_digest(f,'sha256').hexdigest()=='5ce1fa50d484c374b4c74af540b6c9d62cd695cf5cfd9b7e9b55bbbff866da17','Unverified archive: stop')
    with tarfile.open(src) as tar:
        read=lambda p:tar.extractfile(p).read()
        latest=channel+'latest.json'
        cfg=json.loads(read(latest))
        check((cfg['version'],cfg['runtime'],cfg['minNativeBuild'],cfg['maxNativeBuild'],cfg['checksum'])==('0.455.1','android-13',13,15,base_sha),'Check existing native target')
        data=read(channel+cfg['url'].split('/')[-1])
        check(sha(data)==base_sha and len(data)==cfg['size'],'Previous Android bundle')
        web=read('./index.html')
        check(sha(web)=='851e41e78b85250ed8ca05787571e30fd97f2b8f78449f520d522f8dd81dc0ef','Web input')
        buf=io.BytesIO()
        native='assets/js/native-update.js';fb='vendor/firebase.js'
        with zipfile.ZipFile(io.BytesIO(data)) as z, zipfile.ZipFile(buf,'w') as dst:
            old=z.read('index.html')
            check(sha(old)=='8fe3a511e540ef7c75b237d39c6c28c141d51ebaa05f7c433bb8fa3cd44ed60a','Android input')
            a=old.splitlines(True);b=web.splitlines(True)
            for i,j,k,l in reversed(SLICES):a[i:j]=b[k:l]
            page=one(b''.join(a),b'app-version" content="455"',b'app-version" content="462"')
            page=one(page,b'native-update.js?v=455',b'native-update.js?v=462')
            check(sha(page)=='a1851491005eafdd5cb2a15a7b78c1144fbf93777699be5c87b8a21b4e018693','Unexpected native merge')
            files={f:read('./'+f) for f in ['assets/release.json','assets/css/clubculation.css','assets/css/lobby-game-colors.css','assets/js/clubculation.js','assets/js/poker-settlement-ui.js','assets/js/poker-union-tables.js']}
            files['index.html']=page
            files[native]=one(z.read(native),b'0.455.1',b'0.462.1')
            files[fb]=one(z.read(fb),b'Lu=(n,e,t)=>ip(n,e,{timeout:2e4})(t)',b'Lu=(n,e,t)=>ip(n,e,{timeout:(e==="pkSettlementReport"||e==="pkSettlementTerms")?125000:2e4})(t)')
            check(b'setInterval(load,30000)' not in page and b'setInterval(wake, 60000)' not in files['assets/js/clubculation.js'] and b'Refresh on demand' in files['assets/js/poker-settlement-ui.js'],'Idle report scans')
            for key in [b'__POKERTEN_NATIVE__',b'nativeAuthError',b'window.PokerAppUpdate?.ready()',b'shellReady()',b'.setGameContext(',b'vendor/firebase.js',b'account-deletion.html',b'window.PokerAppUpdate?.setView']:
                check(old.count(key)>0 and old.count(key)==page.count(key),'Native feature missing '+repr(key))
            for code in re.findall(rb'<script[^>]*>(.*?)</script>',page,re.S|re.I):
                if code.strip():run(['node','--check'],code)
            for f,body in files.items():
                if f.endswith('.js'):run(['node','--input-type=module','--check'],body)
            save('old-native.js',z.read(native))
            for item in z.infolist():
                dst.writestr(copy.copy(item),files[item.filename] if item.filename in files else z.read(item))
        out=buf.getvalue();digest=sha(out)
        check(len(out)<=50000000,'OTA too large')
        with zipfile.ZipFile(buf) as z,zipfile.ZipFile(io.BytesIO(data)) as prev:
            check(z.namelist()==prev.namelist() and len(set(z.namelist()))==350 and not z.testzip(),'ZIP consistency')
            check({f for f in z.namelist() if z.read(f)!=prev.read(f)}==set(files),'Unexpected changed assets')
            check(json.loads(z.read('assets/release.json'))['version']==462,'No 462')
            for f in z.namelist():
                check(not f.startswith('/') and '..' not in Path(f).parts,'Invalid name')
                if not f.endswith('/'):save('preview/'+f,z.read(f))
        name='0.462.1-'+digest[:16]+'.zip'
        cfg.update(version='0.462.1',size=len(out),checksum=digest,url='https://pokerten.com/'+channel[2:]+name)
        manifest=json.dumps(cfg,indent=2).encode()+b'\n'
        save('latest.json',manifest);save(name,out)
        run(['node','-e',"""const fs=require('fs'),vm=require('vm'),a=require('assert/strict'),m=JSON.parse(fs.readFileSync(process.argv[1]));
        for(let i=2;i<=3;i++){
          const src=fs.readFileSync(process.argv[i],'utf8'),fn=src.slice(src.indexOf('function Re(t,e){'),src.indexOf('function ve({ota:'));
          const validate=vm.runInNewContext(fn+';Re',{URL});
          const current=vm.runInNewContext('('+src.match(/var ie=(\\{version:"0\\.[0-9]+\\.1",runtime:"android-13",minNativeBuild:13,maxNativeBuild:15\\})/)[1]+')');
          a.equal(validate(m,current),i===2?'available':'current');a.equal(validate({...m,checksum:'bad'},current),'invalid');
        }
        console.log('PASS: 455 sees update available; 462 sees current; bad checksum rejected');""",str(work/'latest.json'),str(work/'old-native.js'),str(work/'preview'/native)])
        print('Android',cfg['version'],len(out),digest,flush=True)
        if result:
            check(channel+name not in tar.getnames(),'Immutable bundle already exists')
            with tarfile.open(result,'w') as dest:
                for item in tar.getmembers():
                    entry=copy.copy(item)
                    if item.name==latest:
                        entry.size=len(manifest);dest.addfile(entry,io.BytesIO(manifest))
                        extra=copy.copy(item);extra.name=channel+name;extra.size=len(out);extra.pax_headers={}
                        dest.addfile(extra,io.BytesIO(out))
                    else:dest.addfile(entry,tar.extractfile(item) if item.isfile() else None)
            with tarfile.open(result) as target:
                check(set(target.getnames())==set(tar.getnames())|{channel+name},'Extra paths')
                for x in target:
                    if not x.isfile():continue
                    check(target.extractfile(x).read()==(manifest if x.name==latest else out if x.name==channel+name else read(x.name)),x.name)
            print('Verified: previous site and older bundles byte-for-byte intact')
if __name__=='__main__':
    package(Path(sys.argv[1]),Path(sys.argv[2]),Path(sys.argv[3]) if len(sys.argv)==4 else None)
