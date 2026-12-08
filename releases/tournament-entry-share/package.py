"""Update only the existing web report and its shell version."""
import copy
import hashlib
import io
import json
import sys
import tarfile
import lobby
from pathlib import Path

REPORT = 'assets/js/clubculation.js'
ROOT = Path(__file__).resolve().parents[2]
OLD_JS = 'a391142744a14288ccda45233fc239011db22ecbdfa0d0a7f0fab84294593617'

def replace_once(source, old, new):
    if source.count(old) != 1:
        raise ValueError('Existing web shell marker changed: ' + repr(old[:60]))
    return source.replace(old, new)

def version(page):
    page = replace_once(page, b'app-version" content="456"', b'app-version" content="457"')
    return replace_once(page, b'assets/js/app-update.js?v=456', b'assets/js/app-update.js?v=457')

def package(source, dest, report_path):
    report = Path(report_path).read_bytes()
    with tarfile.open(source) as old, tarfile.open(dest, 'w') as new:
        def read(path):
            return old.extractfile('./'+path).read()
        original = read(REPORT)
        if hashlib.sha256(original).hexdigest() != OLD_JS or original == report:
            raise ValueError('Unexpected settlement client')
        page = replace_once(version(read('index.html')), b'clubculation.js?v=report-filters-1', b'clubculation.js?v=entry-share-1')
        page = lobby.apply(page.decode()).encode()
        union_path = 'assets/js/poker-union-tables.js'
        colors_path = 'assets/css/lobby-game-colors.css'
        worker = replace_once(read('sw.js'), b'pokerten-shell-v456', b'pokerten-shell-v457')
        worker = replace_once(worker, b"type:'POKERTEN_RELEASE',version:456", b"type:'POKERTEN_RELEASE',version:457")
        release = json.loads(read('assets/release.json'))
        if release['version'] != 456:
            raise ValueError('Unexpected published version')
        release['version'] = 457
        updates = {'./index.html':page,'./update.html':version(read('update.html')),
                   './sw.js':worker,'./assets/release.json':(json.dumps(release,indent=2)+'\n').encode(),
                   './'+REPORT:report,'./'+union_path:lobby.union(read(union_path).decode()).encode(),
                   './'+colors_path:lobby.colors(read(colors_path).decode()).encode()}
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
