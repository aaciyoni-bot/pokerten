"""Publish only the source of the existing POKERTEN read-only report function."""
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = 'https://cloudfunctions.googleapis.com/v2/'
PARENT = 'projects/pokerten/locations/us-central1'
NAME = PARENT + '/functions/pkSettlementReport'
EXTENSIONS = {'legacySettlement.js':'extendLegacy','settlementEngine.js':'extendCycles'}

def request(url, method, *, data=None, headers=None, limit=64000000):
    try:
        with urlopen(Request(url, data=data, headers=headers or {}, method=method), timeout=90) as response:
            body = response.read(limit + 1)
    except HTTPError as error:
        raise RuntimeError(f'{method} to {urlsplit(url).hostname} returned HTTP {error.code}') from None
    if len(body) > limit:
        raise ValueError('Cloud response exceeded limit')
    return body

def storage(url):
    host = urlsplit(url)
    if host.scheme != 'https' or not (host.hostname == 'storage.googleapis.com' or (host.hostname or '').endswith('.storage.googleapis.com')):
        raise ValueError('Unexpected source storage host')
    return url

def patched_archive(original):
    with tempfile.TemporaryDirectory() as temp, zipfile.ZipFile(io.BytesIO(original)) as old:
        work = Path(temp)
        code = work / 'functions'
        code.mkdir()
        names=old.namelist()
        prefixes=[prefix for prefix in ('','./','functions/') if all(prefix+name in names for name in EXTENSIONS)]
        if len(prefixes)!=1:
            raise ValueError('Expected the two deployed settlement report modules')
        prefix=prefixes[0]
        # Exercise the original revision's own report dependencies with synthetic data.
        for item in old.infolist():
            name=item.filename.removeprefix(prefix)
            if item.filename==prefix+name and '/' not in name and name.endswith('.js') and item.file_size<8*1024*1024:
                (code/name).write_bytes(old.read(item))
        ext='settlementSummaryAmounts.js'
        previous=(code/ext).read_bytes() if (code/ext).exists() else None
        if previous is not None:(code/ext).unlink()
        subprocess.run(['git','apply','--include=functions/'+ext,str(HERE/'report.patch')],cwd=work,check=True)
        module=(code/ext).read_bytes()
        if previous is not None and previous!=module:
            raise ValueError('Existing summary module differs from this release')
        changes={}
        for name,method in EXTENSIONS.items():
            marker=f"require('./settlementSummaryAmounts').{method}(module.exports);"
            file=code/name
            content=file.read_text()
            if marker not in content:
                content=content.rstrip()+'\n'+marker+'\n'
                file.write_text(content)
                changes[prefix+name]=content.encode()
        probe=subprocess.run(['node',str(HERE/'probe.cjs'),str(code)],cwd=work,capture_output=True)
        if probe.returncode:
            message=probe.stderr.decode(errors='replace')
            reasons=['legacy amounts','journal amounts','agent scope','player scope','Cannot find module','is not a function']
            reason=next((r for r in reasons if r in message),'report compatibility')
            raise ValueError('Deployed-source synthetic check failed: '+reason)
        if not changes and previous==module:return None
        output=io.BytesIO()
        with zipfile.ZipFile(output,'w') as updated:
            for entry in old.infolist():
                if entry.filename==prefix+ext:continue
                updated.writestr(entry,changes[entry.filename] if entry.filename in changes else old.read(entry))
            updated.writestr(prefix+ext,module,compress_type=zipfile.ZIP_DEFLATED)
        return output.getvalue()

def release():
    token_js = "require('firebase-tools/lib/auth').getAccessToken(process.env.FIREBASE_TOKEN,['https://www.googleapis.com/auth/cloud-platform']).then(t=>process.stdout.write(t.access_token)).catch(()=>process.exit(1))"
    token = subprocess.check_output(['node','-e',token_js], text=True).strip()
    os.environ.pop('FIREBASE_TOKEN',None)
    def api(path, method='GET', body=None):
        return json.loads(request(ROOT+path,method,headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'},data=json.dumps(body).encode() if body is not None else None))
    active = api(NAME)
    if active.get('name') != NAME or active.get('state') != 'ACTIVE' or active['buildConfig'].get('entryPoint') != 'pkSettlementReport' or active.get('environment')!='GEN_2':
        raise RuntimeError('The active report handler did not match')
    current = api(NAME+':generateDownloadUrl','POST',{})
    original = request(storage(current['downloadUrl']),'GET')
    changed = patched_archive(original)
    if changed is None:
        print('Report service already includes this release.')
        return
    destination = api(PARENT+'/functions:generateUploadUrl','POST',{'environment':'GEN_2'})
    request(storage(destination['uploadUrl']),'PUT',headers={'Content-Type':'application/zip'},data=changed)
    if api(NAME)['updateTime'] != active['updateTime']:
        raise RuntimeError('Report revision changed during preparation')
    operation = api(NAME+'?updateMask=buildConfig.source','PATCH',{'name':NAME,'buildConfig':{'source':{'storageSource':destination['storageSource']}}})
    op = operation['name']
    if not op.startswith(PARENT+'/operations/'):
        raise RuntimeError('Unexpected release operation')
    for _ in range(150):
        if operation.get('done'):
            if 'error' in operation:
                raise RuntimeError('Report service deployment failed, Google code '+str(operation['error'].get('code')))
            if api(NAME)['state'] != 'ACTIVE':
                raise RuntimeError('Report function is not active')
            print('Published pkSettlementReport.');return
        time.sleep(8)
        operation = api(op)
    raise RuntimeError('Cloud build has not completed')
if __name__ == '__main__':
    release()
