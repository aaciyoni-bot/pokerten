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

def sha(data):
    return hashlib.sha256(data).hexdigest()

def release_html(data, native, version, previous, web_script, patch):
    html = patch(data.decode())
    html = once(html, f'<meta name="app-version" content="{previous}">', f'<meta name="app-version" content="{version}">')
    if native:
        html = once(html, f'native-update.js?v={previous}', f'native-update.js?v={version}')
    else:
        html = once(html, web_script, f'app-update.js?v={version}')
    return html.encode()

def build(source, destination, *, version=439, previous=437, base_tar=BASE_TAR,
          web_script='app-update.js?v=437.1', patch=apply, native_previous=None, base_html=None):
    native_previous = previous if native_previous is None else native_previous
    old_native = f'0.{native_previous}.1'
    new_native = f'0.{version}.1'
    if base_html is None:
        with source.open('rb') as stream:
            if hashlib.file_digest(stream, 'sha256').hexdigest() != base_tar:
                raise ValueError('Published base changed')
    with tarfile.open(source) as site:
        def read(name):
            return site.extractfile('./'+name).read()
        if base_html is not None and sha(read('index.html')) != base_html:
            raise ValueError('Published web client changed')
        release = once(read('assets/release.json').decode(), f'"version": {previous}', f'"version": {version}').encode()
        manifest = json.loads(read(CHANNEL+'latest.json'))
        old_zip = read(CHANNEL+manifest['url'].split('/')[-1])
        if manifest['version'] != old_native or sha(old_zip) != manifest['checksum']:
            raise ValueError('Published Android package changed')
        target = io.BytesIO()
        with zipfile.ZipFile(io.BytesIO(old_zip)) as old, zipfile.ZipFile(target, 'w') as new:
            changes = {
                'index.html': release_html(old.read('index.html'), True, version, native_previous, web_script, patch),
                'assets/release.json': once(old.read('assets/release.json').decode(),
                                            f'"version": {native_previous}', f'"version": {version}').encode(),
                'assets/js/native-update.js': once(old.read('assets/js/native-update.js').decode(), old_native, new_native).encode()
            }
            for entry in old.infolist():
                new.writestr(copy.copy(entry), changes[entry.filename] if entry.filename in changes else old.read(entry))
        data = target.getvalue()
        with zipfile.ZipFile(target) as archive:
            if archive.testzip() or len(data) > 50000000:
                raise ValueError('Invalid Android package')
        name = CHANNEL+new_native+'-'+sha(data)[:16]+'.zip'
        manifest.update(version=new_native, checksum=sha(data), size=len(data), url='https://pokerten.com/'+name)
        worker = once(read('sw.js').decode(), f'pokerten-shell-v{previous}', f'pokerten-shell-v{version}')
        worker = once(worker, f"type:'POKERTEN_RELEASE',version:{previous}", f"type:'POKERTEN_RELEASE',version:{version}")
        updates = {
            'index.html': release_html(read('index.html'), False, version, previous, web_script, patch),
            'assets/release.json': release,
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
    print(f'Built website {version} and Android {new_native}.')
if __name__ == '__main__':
    build(Path(sys.argv[1]), Path(sys.argv[2]))
