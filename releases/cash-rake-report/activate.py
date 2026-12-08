"""Enable the report option for the one authorized club, leaving source ledgers intact."""
import json
import os
import subprocess
from urllib.parse import quote
from release import publisher

api = 'https://firestore.googleapis.com/v1/projects/pokerten/databases/(default)/documents'
token = subprocess.check_output(['node','-e',
    "require('firebase-tools/lib/auth').getAccessToken(process.env.FIREBASE_TOKEN,['https://www.googleapis.com/auth/cloud-platform']).then(t=>process.stdout.write(t.access_token)).catch(()=>process.exit(1))"],text=True).strip()
os.environ.pop('FIREBASE_TOKEN',None)
def call(path,method='GET',body=None):
    return json.loads(publisher.request(api+path,method,headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'},
        data=json.dumps(body).encode() if body is not None else None))
def display_code(doc_id):
    value=0
    for char in doc_id:
        value=(31*value+ord(char)) & 0xffffffff
    return str(100000+value%900000)
def field(name):
    return {'fieldPath':name}
target=os.environ['TARGET_CLUB_NAME']
code=os.environ['TARGET_CLUB_CODE']
matches = call(':runQuery','POST',{'structuredQuery':{
    'from':[{'collectionId':'clubs'}],'select':{'fields':[field('name')]},
    'where':{'fieldFilter':{'field':field('name'),'op':'EQUAL','value':{'stringValue':target}}}}})
ids=[x['document']['name'].rsplit('/',1)[-1] for x in matches if 'document' in x]
found=[x for x in ids if display_code(x)==code]
if len(found)!=1: raise ValueError('Expected exactly one matching club')
path='/settlementClubs/'+quote(found[0],safe='')+'/state/reportingPolicy'
value={'stringValue':'exclude'}
result=call(path+'?updateMask.fieldPaths=agentTournamentRake','PATCH',{'fields':{'agentTournamentRake':value}})
if result['fields']['agentTournamentRake'] != value or call(path)['fields']['agentTournamentRake']!=value:
    raise RuntimeError('The club reporting policy could not be verified')
print('Verified cash-only rake in the requested club reporting policy.')
