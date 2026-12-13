"""Repackage only the approved web client. No root checkout deployment."""
from pathlib import Path
import json, sys, tarfile, subprocess, hashlib
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'club-lobby-logo'))
from package import once, repack
from patch import patch

def bump(html):
    html=once(html,'app-version" content="461"', 'app-version" content="462"')
    return once(html,'assets/js/app-update.js?v=461"', 'assets/js/app-update.js?v=462"')

def reports(html, read):
    updates={}
    for file,tag in [('poker-settlement-ui.js','435'),('clubculation.js','summary-row-edits-1')]:
        path='assets/js/'+file
        src=read(path)
        print('Verified release input:', file,hashlib.sha256(src.encode()).hexdigest(),flush=True)
        if file=='poker-settlement-ui.js':
            src=once(src,"""      const timer = range ? null : setInterval(() => {
        if (global.document.visibilityState !== 'hidden') load();
      }, 30000);""",'')
            src=once(src,'        if (timer) clearInterval(timer);','')
            src=once(src,"' · Refreshes every 30 seconds'","' · Refresh on demand'")
            src=once(src,"'Live club data'","'Current cycle'")
            assert 'onRefresh: () => refreshRef.current()' in src
        else:
            src=once(src,'      const timer = setInterval(wake, 60000);','')
            src=once(src,'        clearInterval(timer);','')
            src=once(src,'}, !range && d.cycles?.length > 0 &&',"""}, React.createElement("button",{type:"button",onClick:()=>setAttempt(n=>n+1)},"Refresh report"), !range && d.cycles?.length > 0 &&""")
        subprocess.run(['node','--check'],input=src,text=True,check=True)
        html=once(html,path+'?v='+tag+'"',path+'?v=462"')
        updates[path]=src
    return html,updates

def build(source,dest):
    d=Path(dest).parent
    with tarfile.open(source) as old:
        def read(p): return old.extractfile('./'+p).read().decode()
        raw=read('index.html')
        (d/'original.html').write_text(raw)
        subprocess.run([sys.executable,'-B',str(Path(__file__).with_name('test_patch.py')),str(d/'original.html')],check=True)
        html,updates=reports(bump(patch(raw)),read)
        worker=once(read('sw.js'),'pokerten-shell-v461','pokerten-shell-v462')
        updates.update({'index.html':html,'update.html':bump(read('update.html')),
                        'sw.js':once(worker,"type:'POKERTEN_RELEASE',version:461","type:'POKERTEN_RELEASE',version:462"),
                        'assets/release.json':once(read('assets/release.json'),'"version": 461','"version": 462')})
        assert json.loads(updates['assets/release.json'])['version']==462
        (d/'updated.html').write_text(html)
        subprocess.run(['node',str(Path(__file__).with_name('smoke.cjs')),str(d/'updated.html')],check=True)
        print('Built web 462:',hashlib.sha256(html.encode()).hexdigest())
        repack(old,dest,updates.copy())
    with tarfile.open(dest) as output:
        for name,content in updates.items():
            assert output.extractfile('./'+name).read()==content.encode()
if __name__=='__main__': build(*sys.argv[1:])
