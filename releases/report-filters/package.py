"""Update only the existing web report and its shell version."""
import copy
import hashlib
import io
import json
import sys
import tarfile
from pathlib import Path

REPORT = 'assets/js/clubculation.js'
ROOT = Path(__file__).resolve().parents[2]
OLD_JS = '34e698de9d6ecd7bd5df26047b441360e2b1c9e7bd08b31bd36156c090a106fd'

def replace_once(source, old, new):
    if source.count(old) != 1:
        raise ValueError('Existing web shell marker changed: ' + repr(old[:60]))
    return source.replace(old, new)

def version(page):
    page = replace_once(page, b'app-version" content="455"', b'app-version" content="456"')
    return replace_once(page, b'assets/js/app-update.js?v=455', b'assets/js/app-update.js?v=456')

def package(source, dest, report_path):
    report = Path(report_path).read_bytes()
    with tarfile.open(source) as old, tarfile.open(dest, 'w') as new:
        def read(path):
            return old.extractfile('./'+path).read()
        original = read(REPORT)
        if hashlib.sha256(original).hexdigest() != OLD_JS or original == report:
            raise ValueError('Unexpected settlement client')
        page = replace_once(version(read('index.html')), b'clubculation.js?v=player-rake-1', b'clubculation.js?v=report-filters-1')
        page = replace_once(page, b'httpsCallable(client, name,{timeout:20000})',
            b"httpsCallable(client, name,{timeout:(name === 'pkSettlementReport' || name === 'pkSettlementTerms') ? 125000 : 20000})")
        worker = replace_once(read('sw.js'), b'pokerten-shell-v455', b'pokerten-shell-v456')
        worker = replace_once(worker, b"type:'POKERTEN_RELEASE',version:455", b"type:'POKERTEN_RELEASE',version:456")
        release = json.loads(read('assets/release.json'))
        if release['version'] != 455:
            raise ValueError('Unexpected published version')
        release['version'] = 456
        updates = {'./index.html':page,'./update.html':version(read('update.html')),
                   './sw.js':worker,'./assets/release.json':(json.dumps(release,indent=2)+'\n').encode(),
                   './'+REPORT:report}
        for entry in old:
            member = copy.copy(entry)
            if member.name in updates:
                body = updates.pop(member.name)
                member.size = len(body)
                member.pax_headers = dict(member.pax_headers)
                if 'size' in member.pax_headers:
                    member.pax_headers['size'] = str(member.size)
                new.addfile(member, io.BytesIO(body))
            else:
                new.addfile(member, old.extractfile(entry) if entry.isfile() else None)
        if updates:
            raise ValueError('Missing web assets')
if __name__ == '__main__':
    package(*sys.argv[1:], ROOT/REPORT)
