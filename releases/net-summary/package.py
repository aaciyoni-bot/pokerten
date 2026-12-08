"""Publish the net and agreed rake share summary in the web and Android releases."""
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
BASE_STYLE = 'a67f034f6979ec0913ec95cc79371a13c709f0830aef9f33195e168363bd2bcf'
CHANNEL = 'mobile-updates/android-13/'
MANIFEST = CHANNEL + 'latest.json'
BASE_ANDROID = 'ea43f78b212b7ba3bc0f375537f25c5486841baa2fc94902c40b12b57e716590'
BASE_WEB = 'ce9a9769b27dfe56cf93fab5599bbff3358909eb320487d3840b062fbc141dc0'
BASE_JS = '69e59398053e467ca53a2834d7c73d088c0d4b760dd24d62e2399218771f8050'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def once(data, old, new):
    if data.count(old) != 1:
        raise ValueError('Unexpected report or version marker')
    return data.replace(old, new)


def entry(data):
    data = once(data, b'clubculation.css?v=summary-en-1', b'clubculation.css?v=net-share-1')
    return once(data, b'clubculation.js?v=summary-en-1', b'clubculation.js?v=net-share-1')


def android(data, report, style):
    if sha(data) != BASE_ANDROID:
        raise ValueError('Android base changed')
    output = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(data)) as old, zipfile.ZipFile(output, 'w') as new:
        index = once(entry(old.read('index.html')), b'app-version" content="453"', b'app-version" content="454"')
        files = {
            'index.html': once(index, b'native-update.js?v=453', b'native-update.js?v=454'),
            'assets/js/native-update.js': once(old.read('assets/js/native-update.js'), b'0.453.1', b'0.454.1'),
            'assets/release.json': once(old.read('assets/release.json'), b'"version": 453', b'"version": 454'),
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
        if manifest['version'] != '0.453.1' or manifest['checksum'] != BASE_ANDROID:
            raise ValueError('Android channel has moved')
        bundle = android(read(CHANNEL + manifest['url'].rsplit('/', 1)[-1]), report, style)
        checksum = sha(bundle)
        path = CHANNEL + '0.454.1-' + checksum[:16] + '.zip'
        if './' + path in old.getnames():
            raise ValueError('Android release already exists')
        manifest.update(version='0.454.1', checksum=checksum, size=len(bundle), url='https://pokerten.com/' + path)
        updates = {'./index.html': entry(page), './' + JS: report, './' + STYLE: style,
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
