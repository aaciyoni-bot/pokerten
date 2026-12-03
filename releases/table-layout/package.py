"""Build the website and native update from the currently served Pages archive."""
import copy
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile
import zipfile

from patch import apply, once

BASE_TAR = 'ddb1df473ea5760ec477e7f3b99d73f5e6099fdbae7d3ddd8aeef942c8e0a03d'
CHANNEL = 'mobile-updates/android-13/'
VERSION = 439
OLD_NATIVE = '0.437.1'
NEW_NATIVE = f'0.{VERSION}.1'

def sha(data):
    return hashlib.sha256(data).hexdigest()

def release_html(data, native):
    html = apply(data.decode())
    html = once(html, '<meta name="app-version" content="437">', f'<meta name="app-version" content="{VERSION}">')
    if native:
        html = once(html, 'native-update.js?v=437', f'native-update.js?v={VERSION}')
    else:
        html = once(html, 'app-update.js?v=437.1', f'app-update.js?v={VERSION}')
    return html.encode()

def build(source, destination):
    with source.open('rb') as stream:
        if hashlib.file_digest(stream, 'sha256').hexdigest() != BASE_TAR:
            raise ValueError('Published base changed')
    with tarfile.open(source) as site:
        def read(name):
            return site.extractfile('./'+name).read()
        version = once(read('assets/release.json').decode(), '"version": 437', f'"version": {VERSION}').encode()
        manifest = json.loads(read(CHANNEL+'latest.json'))
        old_zip = read(CHANNEL+manifest['url'].split('/')[-1])
        if manifest['version'] != OLD_NATIVE or sha(old_zip) != manifest['checksum']:
            raise ValueError('Published Android package changed')
        target = io.BytesIO()
        with zipfile.ZipFile(io.BytesIO(old_zip)) as old, zipfile.ZipFile(target, 'w') as new:
            changes = {
                'index.html': release_html(old.read('index.html'), True),
                'assets/release.json': version,
                'assets/js/native-update.js': once(old.read('assets/js/native-update.js').decode(), OLD_NATIVE, NEW_NATIVE).encode()
            }
            for entry in old.infolist():
                new.writestr(copy.copy(entry), changes[entry.filename] if entry.filename in changes else old.read(entry))
        data = target.getvalue()
        with zipfile.ZipFile(target) as archive:
            if archive.testzip() or len(data) > 50000000:
                raise ValueError('Invalid Android package')
        name = CHANNEL+NEW_NATIVE+'-'+sha(data)[:16]+'.zip'
        manifest.update(version=NEW_NATIVE, checksum=sha(data), size=len(data), url='https://pokerten.com/'+name)
        worker = once(read('sw.js').decode(), 'pokerten-shell-v437', f'pokerten-shell-v{VERSION}')
        worker = once(worker, "type:'POKERTEN_RELEASE',version:437", f"type:'POKERTEN_RELEASE',version:{VERSION}")
        updates = {
            'index.html': release_html(read('index.html'), False),
            'assets/release.json': version,
            'sw.js': worker.encode(),
            CHANNEL+'latest.json': (json.dumps(manifest, indent=2)+'\n').encode()
        }
        with tarfile.open(destination,'w') as new:
            for member in site.getmembers():
                entry = copy.copy(member)
                key = entry.name.removeprefix('./')
                if key in updates:
                    body = updates.pop(key)
                    entry.pax_headers = dict(entry.pax_headers)
                    entry.size = len(body)
                    if 'size' in entry.pax_headers:
                        entry.pax_headers['size'] = str(entry.size)
                    new.addfile(entry, io.BytesIO(body))
                else:
                    new.addfile(entry, site.extractfile(member) if member.isfile() else None)
            if updates or './'+name in site.getnames():
                raise ValueError('Unexpected archive layout')
            entry = tarfile.TarInfo('./'+name)
            entry.size = len(data)
            entry.mode = 0o644
            entry.mtime = site.getmember('./index.html').mtime
            new.addfile(entry,io.BytesIO(data))
    print(f'Built website {VERSION} and Android {NEW_NATIVE}.')
if __name__ == '__main__':
    build(Path(sys.argv[1]), Path(sys.argv[2]))
