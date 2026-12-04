"""Produce a web 443 and Android 0.443.1 update over their own published releases."""
import copy
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile
import zipfile
from client import entry,cashier,once,ROOT
BASE_TAR='b236d6743ef0bcc9080e98ad1131a9ed7ba704edc512ac6e59da6d108528a805'
CHANNEL='mobile-updates/android-13/'
def sha(b):return hashlib.sha256(b).hexdigest()
def common(read,base,native):
    html=entry(read('index.html').decode())
    html=once(html,f'<meta name="app-version" content="{base}">','<meta name="app-version" content="443">')
    updater='native-update' if native else 'app-update'
    html=once(html,f'{updater}.js?v={base}',f'{updater}.js?v=443')
    auth=read('assets/js/poker-auth.js');counter=read('assets/js/club-cashier.js')
    if sha(auth)!='4894c04b3957da6c3f0f9298a828740da932c75682494549a5c39262b84fcf0e' or sha(counter)!='248bdb94ba893ead994bbcafc42231daa443ffb69d34d77ac17285bd18e490bc': raise ValueError('Client modules have changed')
    release=json.loads(read('assets/release.json'))
    if release['version']!=base:raise ValueError('Unexpected release')
    release['version']=443
    return {'index.html':html.encode(),'assets/js/poker-auth.js':auth+b'\n'+(ROOT/'guest-ui.js').read_bytes(),
            'assets/js/club-cashier.js':cashier(counter.decode()).encode(),'assets/release.json':(json.dumps(release,indent=2)+'\n').encode()}
def bundle(old_zip):
    data=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(old_zip)) as old, zipfile.ZipFile(data,'w') as new:
        changes=common(old.read,441,True)
        key='assets/js/native-update.js'
        changes[key]=once(old.read(key).decode(),'0.441.1','0.443.1').encode()
        for info in old.infolist():
            body=changes.pop(info.filename) if info.filename in changes else old.read(info)
            new.writestr(copy.copy(info),body)
        if changes:raise ValueError('Missing Android paths')
    with zipfile.ZipFile(data) as z:
        if z.testzip() or len(data.getvalue())>50000000:raise ValueError('Damaged native bundle')
    return data.getvalue()
def build(src,dest):
    with open(src,'rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=BASE_TAR:raise ValueError('Published Pages archive changed')
    with tarfile.open(src) as old, tarfile.open(dest,'w') as new:
        def read(name):return old.extractfile('./'+name).read()
        updates=common(read,442,False);manifest=json.loads(read(CHANNEL+'latest.json'))
        base=read(CHANNEL+manifest['url'].rsplit('/',1)[1])
        if manifest['version']!='0.441.1' or manifest['checksum']!=sha(base):raise ValueError('Published Android bundle changed')
        data=bundle(base); name=CHANNEL+'0.443.1-'+sha(data)[:16]+'.zip'
        manifest.update(version='0.443.1',checksum=sha(data),size=len(data),url='https://pokerten.com/'+name)
        updates[CHANNEL+'latest.json']=(json.dumps(manifest,indent=2)+'\n').encode()
        worker=once(read('sw.js').decode(),'pokerten-shell-v442','pokerten-shell-v443')
        updates['sw.js']=once(worker,"type:'POKERTEN_RELEASE',version:442","type:'POKERTEN_RELEASE',version:443").encode()
        for member in old:
            item=copy.copy(member);key=item.name.removeprefix('./')
            if key in updates:
                body=updates.pop(key);item.size=len(body);item.pax_headers=dict(item.pax_headers)
                if 'size' in item.pax_headers:item.pax_headers['size']=str(item.size)
                new.addfile(item,io.BytesIO(body))
            else:new.addfile(item,old.extractfile(member) if member.isfile() else None)
        if updates or './'+name in old.getnames():raise ValueError('Unexpected archive structure')
        item=tarfile.TarInfo('./'+name);item.size=len(data);item.mode=0o644;item.mtime=old.getmember('./index.html').mtime
        new.addfile(item,io.BytesIO(data))
    print('Built web 443 and Android 0.443.1, checksum '+sha(data))
if __name__=='__main__':build(sys.argv[1],sys.argv[2])
