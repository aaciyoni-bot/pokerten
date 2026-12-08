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
STYLE = 'assets/css/clubculation.css'
OLD_JS = 'ec6dd6b263e8c7138668e97570b6938453168da2966d063e4b04b592aaca34ee'
OLD_CSS = '8abe0b95302959e1a1eb5e70a994c631649a5b2db350a9afb5d654fab037d28b'

def replace_once(source, old, new):
    if source.count(old) != 1:
        raise ValueError('Existing web shell marker changed: ' + repr(old[:60]))
    return source.replace(old, new)

def version(page):
    page = replace_once(page, b'app-version" content="457"', b'app-version" content="458"')
    return replace_once(page, b'assets/js/app-update.js?v=457', b'assets/js/app-update.js?v=458')

def package(source, dest, report_path):
    report = Path(report_path).read_bytes()
    with tarfile.open(source) as old, tarfile.open(dest, 'w') as new:
        def read(path):
            return old.extractfile('./'+path).read()
        original = read(REPORT)
        if hashlib.sha256(original).hexdigest() != OLD_JS or original == report:
            raise ValueError('Unexpected settlement client')
        if hashlib.sha256(read(STYLE)).hexdigest() != OLD_CSS:
            raise ValueError('Unexpected settlement stylesheet')
        page = replace_once(version(read('index.html')), b'clubculation.js?v=entry-share-1', b'clubculation.js?v=settlement-totals-1')
        page = replace_once(page, b'clubculation.css?v=player-rake-1', b'clubculation.css?v=settlement-totals-1')
        worker = replace_once(read('sw.js'), b'pokerten-shell-v457', b'pokerten-shell-v458')
        worker = replace_once(worker, b"type:'POKERTEN_RELEASE',version:457", b"type:'POKERTEN_RELEASE',version:458")
        release = json.loads(read('assets/release.json'))
        if release['version'] != 457:
            raise ValueError('Unexpected published version')
        release['version'] = 458
        updates = {'./index.html':page,'./update.html':version(read('update.html')),
                   './sw.js':worker,'./assets/release.json':(json.dumps(release,indent=2)+'\n').encode(),
                   './'+REPORT:report, './'+STYLE:(ROOT/STYLE).read_bytes()}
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
