import importlib.util
from pathlib import Path
import sys
import build

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('report_release', HERE.parent/'settlement-summary/report-release.py')
publisher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publisher)

import json
import os
import subprocess
import time
request = publisher.request
storage = publisher.storage
PARENT = publisher.PARENT
ROOT = publisher.ROOT
def release(entry):
    NAME = PARENT+'/functions/'+entry
    patch = {'pkSettlementReport':build.patched_archive,'pkSettlementTerms':build.terms_archive}[entry]
    token_js = "require('firebase-tools/lib/auth').getAccessToken(process.env.FIREBASE_TOKEN,['https://www.googleapis.com/auth/cloud-platform']).then(t=>process.stdout.write(t.access_token)).catch(()=>process.exit(1))"
    token = subprocess.check_output(['node','-e',token_js], text=True).strip()
    os.environ.pop('FIREBASE_TOKEN',None)
    def api(path, method='GET', body=None):
        return json.loads(request(ROOT+path,method,headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'},data=json.dumps(body).encode() if body is not None else None))
    active = api(NAME)
    if active.get('name') != NAME or active.get('state') != 'ACTIVE' or active['buildConfig'].get('entryPoint') != entry or active.get('environment')!='GEN_2':
        raise RuntimeError('The active report handler did not match')
    current = api(NAME+':generateDownloadUrl','POST',{})
    original = request(storage(current['downloadUrl']),'GET')
    changed = patch(original,'--verify' in sys.argv)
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
            print('Published '+entry+'.');return
        time.sleep(8)
        operation = api(op)
    raise RuntimeError('Cloud build has not completed')

if __name__ == '__main__':
    release(sys.argv[1])
