"""Stage the three additive callables without changing any existing function."""
import hashlib
import io
import json
import os
import re
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
import zipfile

BASE = 'a45b53c75ad45fd8c15020e2515528500dbd140a'
PATCH_SHA = '6698fe0bb90ad75fd63c4cbb422bbbcaa680e6be6f0dd6f615cfc7b5cab08c37'
FILES = ['pokerAuthority.js','pokerLedger.js','pokerIdentity.js','settlementStore.js','settlementEngine.js','pokerRake.js']
NAMES = ['pkDeviceGuest','pkGuestCashierSend','pkPlayerById']

def production_ledger(dest):
    get_token = "require('firebase-tools/lib/auth').getAccessToken(process.env.FIREBASE_TOKEN,['https://www.googleapis.com/auth/cloud-platform']).then(t=>process.stdout.write(t.access_token)).catch(()=>process.exit(1))"
    token = subprocess.check_output(['node','-e',get_token],text=True)
    endpoint = 'https://cloudfunctions.googleapis.com/v2/projects/pokerten/locations/us-central1/functions/pkClubMember'
    def api(url, data=None):
        req = urllib.request.Request(url,data=data,headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'})
        with urllib.request.urlopen(req,timeout=30) as response:
            return json.load(response)
    active = api(endpoint)
    if active['state'] != 'ACTIVE': raise ValueError('Current cashier is not ready')
    url = api(endpoint+':generateDownloadUrl',b'{}')['downloadUrl']
    loc=urllib.parse.urlparse(url)
    if loc.scheme!='https' or not (loc.hostname=='storage.googleapis.com' or loc.hostname.endswith('.storage.googleapis.com')): raise ValueError('Unexpected download host')
    with urllib.request.urlopen(url,timeout=90) as response:
        data = response.read(128*1024*1024+1)
    if len(data)>128*1024*1024: raise ValueError('Unexpected archive size')
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        pending=list(FILES)
        copied=set()
        while pending:
            name=pending.pop()
            if name in copied: continue
            if not re.fullmatch(r'[A-Za-z0-9_-]+\.js',name) or len(copied)>250: raise ValueError('Invalid dependency')
            matches=[info for info in archive.infolist() if info.filename in (name,'./'+name,'functions/'+name)]
            if len(matches)!=1 or matches[0].file_size>4*1024*1024: raise ValueError('Missing deployed dependency '+name)
            body=archive.read(matches[0])
            (dest/name).write_bytes(body);copied.add(name)
            for child in re.findall(r"""require\(['"]\./([a-zA-Z0-9_-]+)(?:\.js)?['"]\)""",body.decode()):
                pending.append(child+'.js')
    if api(endpoint)['updateTime'] != active['updateTime']: raise ValueError('Cashier changed while staging')
    print('Prepared dependencies of the active cashier revision.')

def stage(target,patch,live):
    repo=Path(__file__).resolve().parents[2]
    target=Path(target).resolve()
    target.mkdir(parents=True,exist_ok=True)
    code=target/'functions';code.mkdir(exist_ok=True)
    checked=patch.rstrip(b'\r\n')+b'\n'
    if hashlib.sha256(checked).hexdigest()!=PATCH_SHA: raise ValueError('Private patch checksum differs')
    with tempfile.TemporaryDirectory() as tmp:
        work=Path(tmp)
        for name in ['functions/personalCode.js','functions/pokerAccess.js','tests/personal-code.test.cjs']:
            path=work/name;path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(subprocess.check_output(['git','show',BASE+':'+name],cwd=repo))
        subprocess.run(['git','apply','--whitespace=nowarn','-'],cwd=work,input=checked,check=True)
        shutil.copy2(work/'functions/personalCode.js',code/'personalCode.js')
        (target/'tests').mkdir(exist_ok=True)
        shutil.copy2(work/'tests/personal-code.test.cjs',target/'tests/identity.test.cjs')
        src=(work/'functions/pokerAccess.js').read_text()
        directory=src[src.index('async function guestClubStaff('):src.index('exports.pkClubMember=onCall')]
        member=src[src.index(" if(r.data.op === 'agent-cashier-send'){"):]
        member=member[:member.index(' const cid=key(r.data.clubId),club=await A.clubManager')]
        imports="""'use strict';
const {onCall}=require('firebase-functions/v2/https');
const A=require('./pokerAuthority');
const {key,fail,cash,number,command}=A;
const {prepareLedger}=require('./pokerLedger');
const {appearance}=require('./pokerIdentity');
const opts={region:'us-central1'};
"""
        (code/'guestDirectory.js').write_text(imports+directory+
            "exports.pkGuestCashierSend=onCall(opts,r=>command(r,'guest-cashier-send',async(tx,db,uid,now)=>{\n"+member+
            "\n fail('invalid-argument','Unsupported operation');\n}));\n")
    for f in ['package.json','package-lock.json']:
        shutil.copy2(repo/'functions'/f,code/f)
    if live: production_ledger(code)
    else:
        for f in FILES:shutil.copy2(repo/'functions'/f,code/f)
    (code/'index.js').write_text("""'use strict';
require('firebase-admin/app').initializeApp();
exports.pkDeviceGuest=require('./personalCode').pkDeviceGuest;
Object.assign(exports,require('./guestDirectory'));
""")
    (target/'firebase.json').write_text(json.dumps({'functions':{'source':'functions','runtime':'nodejs22'}}))
    print('Staged '+', '.join(NAMES))
if __name__=='__main__':
    if len(sys.argv)==3:
        stage(sys.argv[1],Path(sys.argv[2]).read_bytes(),False)
    else:
        stage(sys.argv[1],os.environ.pop('GUEST_RELEASE_PATCH').encode(),True)
