"""Publish player rake detail and the settlement totals in the web and Android releases."""
import copy
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile
import zipfile

ROOT = Path(__file__).resolve().parents[2]
JS = 'assets/js/clubculation.js'
STYLE = 'assets/css/clubculation.css'
BASE_STYLE = '890d3160170b70983468313e3524a04f4a07afd001fda89563d54aaa75fdf5ba'
CHANNEL = 'mobile-updates/android-13/'
MANIFEST = CHANNEL + 'latest.json'
BASE_ANDROID = '44d8a32c094371cff7b98aa049cfdef6fb5e18b37ef5ced6d990e90f992e7357'
BASE_WEB = 'a29cf997e4a8121adb53cd8d56c8ad86f936879dd35be8400e2e5e70a0280523'
BASE_JS = '8427f19dd4274ad74a4e898b1771d6422b10ac80e757b565a8a3c3b760719cca'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def once(data, old, new):
    if data.count(old) != 1:
        raise ValueError('Unexpected report or version marker')
    return data.replace(old, new)


def entry(data):
    data = once(data, b'clubculation.css?v=net-share-1', b'clubculation.css?v=player-rake-1')
    return once(data, b'clubculation.js?v=net-share-1', b'clubculation.js?v=player-rake-1')


def android(data, report, style):
    if sha(data) != BASE_ANDROID:
        raise ValueError('Android base changed')
    output = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(data)) as old, zipfile.ZipFile(output, 'w') as new:
        index = once(entry(old.read('index.html')), b'app-version" content="454"', b'app-version" content="455"')
        files = {
            'index.html': once(index, b'native-update.js?v=454', b'native-update.js?v=455'),
            'assets/js/native-update.js': once(old.read('assets/js/native-update.js'), b'0.454.1', b'0.455.1'),
            'assets/release.json': once(old.read('assets/release.json'), b'"version": 454', b'"version": 455'),
            JS: report, STYLE: style,
        }
        for item in old.infolist():
            payload = files.pop(item.filename) if item.filename in files else old.read(item)
            new.writestr(copy.copy(item), payload)
        if files:
            raise ValueError('Missing Android assets')
    with zipfile.ZipFile(output) as archive:
        if archive.testzip() or archive.read(JS) != report or archive.read(STYLE) != style:
            raise ValueError('Invalid Android bundle')
    return output.getvalue()


def package(source, dest):
    report = (ROOT / JS).read_bytes()
    style = (ROOT / STYLE).read_bytes()
    with tarfile.open(source) as old, tarfile.open(dest, 'w') as new:
        def read(path):
            return old.extractfile('./' + path).read()

        page = read('index.html')
        manifest = json.loads(read(MANIFEST))
        if sha(page) != BASE_WEB or sha(read(JS)) != BASE_JS or sha(report) == BASE_JS:
            raise ValueError('Unexpected web report')
        if sha(read(STYLE)) != BASE_STYLE or sha(style) == BASE_STYLE:
            raise ValueError('Unexpected web stylesheet')
        if manifest['version'] != '0.454.1' or manifest['checksum'] != BASE_ANDROID:
            raise ValueError('Android channel has moved')
        bundle = android(read(CHANNEL + manifest['url'].rsplit('/', 1)[-1]), report, style)
        checksum = sha(bundle)
        path = CHANNEL + '0.455.1-' + checksum[:16] + '.zip'
        if './' + path in old.getnames():
            raise ValueError('Android release already exists')
        manifest.update(version='0.455.1', checksum=checksum, size=len(bundle), url='https://pokerten.com/' + path)
        def versioned_page(body):
            body = once(body, b'<meta name="app-version" content="454">', b'<meta name="app-version" content="455">')
            return once(body, b'assets/js/app-update.js?v=454', b'assets/js/app-update.js?v=455')

        worker = once(read('sw.js'), b'pokerten-shell-v454', b'pokerten-shell-v455')
        worker = once(worker, b"type:'POKERTEN_RELEASE',version:454", b"type:'POKERTEN_RELEASE',version:455")
        release = json.loads(read('assets/release.json'))
        if release['version'] != 454:
            raise ValueError('Web release changed')
        release['version'] = 455
        updates = {'./index.html': versioned_page(entry(page)), './sw.js': worker,
                   './update.html': versioned_page(read('update.html')),
                   './assets/release.json': (json.dumps(release, indent=2) + '\n').encode(), './' + JS: report, './' + STYLE: style,
                   './' + MANIFEST: (json.dumps(manifest, indent=2) + '\n').encode()}
        for item in old:
            member = copy.copy(item)
            if item.name in updates:
                body = updates.pop(item.name)
                member.size = len(body)
                member.pax_headers = dict(item.pax_headers)
                if 'size' in member.pax_headers:
                    member.pax_headers['size'] = str(member.size)
                new.addfile(member, io.BytesIO(body))
            else:
                new.addfile(member, old.extractfile(item) if item.isfile() else None)
        if updates:
            raise ValueError('Missing web assets')
        member = tarfile.TarInfo('./' + path)
        member.size = len(bundle)
        member.mode = 0o644
        member.mtime = old.getmember('./' + MANIFEST).mtime
        new.addfile(member, io.BytesIO(bundle))


if __name__ == '__main__':
    package(*sys.argv[1:])
