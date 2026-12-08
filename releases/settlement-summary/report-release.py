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
MODULES = ('pokerAccounting.js', 'legacySettlement.js', 'settlementEngine.js')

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
        members = {}
        for name in MODULES:
            matches = [entry for entry in old.infolist() if entry.filename in (name, './'+name, 'functions/'+name)]
            if len(matches) != 1 or matches[0].file_size > 4000000:
                raise ValueError('Missing report source module: ' + name)
            members[matches[0].filename] = code / name
            (code/name).write_bytes(old.read(matches[0]))
        # Keep the deployment's own permission checks, cycle rules, dependencies and runtime.
        result = subprocess.run(['git','apply',str(HERE/'report.patch')], cwd=work, capture_output=True)
        if result.returncode:
            if subprocess.run(['git','apply','--reverse','--check',str(HERE/'report.patch')],cwd=work,capture_output=True).returncode == 0:
                return None
            raise ValueError('The active report modules differ from the tested source. No release was made.')
        for file in members.values():
            subprocess.run(['node','--check',file],check=True,stdout=subprocess.DEVNULL)
        output = io.BytesIO()
        with zipfile.ZipFile(output,'w') as updated:
            for entry in old.infolist():
                body = members[entry.filename].read_bytes() if entry.filename in members else old.read(entry)
                updated.writestr(entry, body)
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
