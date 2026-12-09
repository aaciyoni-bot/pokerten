"""Replace the verified v458 report bundle in the existing Pages artifact."""
import copy
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile

ROOT = Path(__file__).resolve().parents[2]
REPORT = 'assets/js/clubculation.js'
STYLE = 'assets/css/clubculation.css'
PREVIOUS = {REPORT:'c56a4a74a27115ae5bf798b0e1191047beb68d89aabac1de25407e1c3681dd37',
            STYLE:'c6a15351898e5153072685075ae95a8a361ca7182e9da23a1933a6e060b3add5'}

def replace(body, old, new):
    if body.count(old) != 1: raise ValueError(f'Unexpected shell marker {old!r}')
    return body.replace(old,new)

def package(source, destination):
    with tarfile.open(source) as old, tarfile.open(destination,'w') as new:
        def read(name): return old.extractfile('./'+name).read()
        updates = {}
        for name,digest in PREVIOUS.items():
            if hashlib.sha256(read(name)).hexdigest() != digest: raise ValueError('Unexpected asset: '+name)
            updates[name] = (ROOT/name).read_bytes()
        for name in ('index.html','update.html'):
            page = replace(read(name),b'app-version" content="458"',b'app-version" content="459"')
            page = replace(page,b'assets/js/app-update.js?v=458',b'assets/js/app-update.js?v=459')
            if name == 'index.html':
                for asset in PREVIOUS:
                    page = replace(page,(asset+'?v=settlement-totals-1').encode(),(asset+'?v=summary-row-edits-1').encode())
            updates[name] = page
        worker = replace(read('sw.js'),b'pokerten-shell-v458',b'pokerten-shell-v459')
        updates['sw.js'] = replace(worker,b"type:'POKERTEN_RELEASE',version:458",b"type:'POKERTEN_RELEASE',version:459")
        release = json.loads(read('assets/release.json'))
        if release['version'] != 458: raise ValueError('Unexpected active web version')
        updates['assets/release.json'] = (json.dumps(dict(release,version=459),indent=2)+'\n').encode()
        for entry in old:
            member = copy.copy(entry)
            body = updates.pop(member.name.removeprefix('./'),None)
            if body is None:
                new.addfile(member,old.extractfile(entry) if entry.isfile() else None)
            else:
                member.size=len(body)
                member.pax_headers=dict(member.pax_headers)
                if 'size' in member.pax_headers:member.pax_headers['size']=str(member.size)
                new.addfile(member,io.BytesIO(body))
        if updates: raise ValueError('Missing release assets')

if __name__=='__main__': package(*sys.argv[1:])
