"""Ship the web report in the Android update, preserving the published site."""

import copy
import hashlib
import io
import json
from pathlib import Path
import runpy
import sys
import tarfile
import zipfile


CHANNEL = './mobile-updates/android-13/'
BASE = '4a8516fb152f8b19b0fb354cad309d4236b57cc90de50ff68af150e21aab2fdf'
REPORT = 'assets/js/clubculation.js'
STYLE = 'assets/css/clubculation.css'
PUBLISHED = {
    REPORT: '4cc8171ee822fadd6058f57d86fd30bb82ff3930164139211b4a308569560275',
    STYLE: '1f68d9f163d7a5bda9a84e6fd9f8f8b605d70e5879f273c850247bba8b331653',
}
PATCH_SUMMARY_ENTRY = runpy.run_path(str(Path(__file__).resolve().parents[1] /
                                         'settlement-summary/package.py'))['patch_entry']


def digest(data):
    return hashlib.sha256(data).hexdigest()


def replace_once(data, old, new):
    if data.count(old) != 1:
        raise ValueError('Unexpected release marker')
    return data.replace(old, new)


def build_native(previous, report_files):
    if digest(previous) != BASE:
        raise ValueError('Android base has changed')
    for name, sha in PUBLISHED.items():
        if digest(report_files[name]) != sha:
            raise ValueError(f'Published report has changed: {name}')
    output = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(previous)) as old, zipfile.ZipFile(output, 'w') as new:
        html = PATCH_SUMMARY_ENTRY(old.read('index.html').decode()).encode()
        html = replace_once(html, b'clubculation.js?v=summary-1', b'clubculation.js?v=agency-2')
        html = replace_once(html, b'app-version" content="451"', b'app-version" content="452"')
        html = replace_once(html, b'native-update.js?v=451', b'native-update.js?v=452')
        updater = 'assets/js/native-update.js'
        release = 'assets/release.json'
        changes = {
            **report_files,
            'index.html': html,
            updater: replace_once(old.read(updater), b'0.451.1', b'0.452.1'),
            release: replace_once(old.read(release), b'"version": 451', b'"version": 452'),
        }
        for member in old.infolist():
            body = changes.pop(member.filename) if member.filename in changes else old.read(member)
            new.writestr(copy.copy(member), body)
        if changes:
            raise ValueError('Expected Android assets are missing')
    with zipfile.ZipFile(output) as result:
        if result.testzip() or output.getbuffer().nbytes > 50000000:
            raise ValueError('Invalid Android update')
    return output.getvalue()


def package(source, dest):
    with tarfile.open(source) as site, tarfile.open(dest, 'w') as result:
        manifest_name = CHANNEL + 'latest.json'
        manifest = json.loads(site.extractfile(manifest_name).read())
        if manifest['version'] != '0.451.1' or manifest['checksum'] != BASE:
            raise ValueError('Android update channel has moved')
        previous = site.extractfile(CHANNEL + manifest['url'].rsplit('/', 1)[-1]).read()
        assets = {name: site.extractfile('./' + name).read() for name in PUBLISHED}
        updated = build_native(previous, assets)
        checksum = digest(updated)
        zip_name = CHANNEL + '0.452.1-' + checksum[:16] + '.zip'
        if zip_name in site.getnames():
            raise ValueError('Android release already exists')
        manifest.update(version='0.452.1', checksum=checksum, size=len(updated),
                        url='https://pokerten.com/' + zip_name.removeprefix('./'))
        for entry in site:
            member = copy.copy(entry)
            body = site.extractfile(entry) if entry.isfile() else None
            if entry.name == manifest_name:
                data = (json.dumps(manifest, indent=2) + '\n').encode()
                body = io.BytesIO(data)
                member.size = len(data)
                member.pax_headers = dict(entry.pax_headers)
                if 'size' in member.pax_headers:
                    member.pax_headers['size'] = str(member.size)
            result.addfile(member, body)
        entry = tarfile.TarInfo(zip_name)
        entry.size = len(updated)
        entry.mode = 0o644
        entry.mtime = site.getmember(manifest_name).mtime
        result.addfile(entry, io.BytesIO(updated))


if __name__ == '__main__':
    package(*sys.argv[1:])
