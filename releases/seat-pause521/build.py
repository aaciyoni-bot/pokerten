"""Web 521 and Android OTA 0.478.57 from pinned Web 520 and Android 0.478.56."""
from pathlib import Path
from hashlib import sha256
import json
import re
import shutil
import subprocess
import zipfile

from clubui import patch as club
from worldui import patch as world

if not __debug__:
    raise RuntimeError("Run with assertions enabled")

# Release 520, production run 50773974233. The 520 release retained the OTA from 519.
BASE = {
    "android": "cac67498d5c22c8fb2634dbd69bb7497b3337cca0a8cf6e99adc5fb161126678",
    "checks": {
        "assets/js/app-update.js": "b55fd8b250dbfc61192bd22a68561e237fd13ca3f50ed63964c91e83cf7a4b58",
        "assets/release.json": "b2185eeacce4067fd982f287382784c63c2b00ad78f9ef901d18470b7222196f",
        "index.html": "614f983d9149227124a632b961881447d6bca7456f835de43148a2f905ab90fb",
        "mobile-updates/android-13/latest.json": "59f85057a1d9833925ea480133f05559cad7a77e1b1544437601ced473ef8d21"
    },
    "manifest": {
        "checksum": "58511f0c2eaf5c5d3286af599b4c1b1fa22bdc87c5257af88f0f21d071bcd526",
        "maxNativeBuild": 16,
        "minNativeBuild": 13,
        "runtime": "android-13",
        "size": 31203707,
        "url": "https://pokerten.com/mobile-updates/android-13/0.478.56-58511f0c2eaf5c5d.zip",
        "version": "0.478.56"
    },
    "native_js": "bffdf8124f9dd1012a17fa624edbe85a46f4df4b55b2059531be00e22a338a64"
}
WEB = Path('site')
NATIVE = Path('native')
CHANNEL = 'mobile-updates/android-13/'
MANIFEST = CHANNEL + 'latest.json'
RELEASE = 'assets/release.json'
NATIVE_JS = 'assets/js/native-update.js'
QUIET = 'assets/js/app-update.js'
OLD, NEW = '0.478.56', '0.478.57'
NOTICE = 'בחלק מהשולחנות במשחק הבינלאומי עשויים להשתתף גם שחקנים ממוחשבים'


def sha(path):
    return sha256(path.read_bytes()).hexdigest()


def snapshot(root):
    return {p.relative_to(root).as_posix():sha(p) for p in root.rglob('*') if p.is_file()}


def replace(path, old, new):
    data = path.read_bytes()
    assert data.count(old.encode()) == 1 and old != new, (path, old)
    path.write_bytes(data.replace(old.encode(), new.encode()))


def check_js(source, kind='commonjs'):
    subprocess.run(['node', '--input-type='+kind, '--check', '-'], input=source.encode(), check=True)


def check_scripts(source):
    count = 0
    for attrs, body in re.findall(r'<script\b([^>]*)>(.*?)</script\s*>', source, re.S|re.I):
        if not body.strip() or 'application/json' in attrs:
            continue
        check_js(body, 'module' if 'module' in attrs else 'commonjs')
        count += 1
    return count



def stage(root, is_web):
    index = root/'index.html'
    original = index.read_bytes().decode('utf-8')
    assert sha(index) == (BASE['checks']['index.html'] if is_web else BASE['android'])
    source = world(club(original))
    for marker in ['pt516ManageSeats(', 'canSeeAutomation===true',
                   'function ptMove506(', 'scope,act,requestId:requestId()', "sandbox:'allow-scripts'",
                   'function OfcNext509(', 'function WorldGallery501(', 'poker-runtime.js?v=6f495e0dd6ff',
                   'poker-range-model.js?v=c603ddfa57ca', 'ptL518.Picker', NOTICE,
                   "pokerCommand('pkSeat',{tableId:tableDocId,op:'sitout'})"]:
        assert source.count(marker) == original.count(marker) > 0, marker
    for marker in ['function ClubSeatPause(', "op:'seat-pause-capability'", 'function worldPauseSelection521(']:
        assert source.count(marker)==1 and marker not in original, marker
    assert source.count("op:'bot-sitout'")==2 and source.count('Cancel Sit Out')>=2
    index.write_bytes(source.encode('utf-8'))
    if is_web:
        replace(index,'name="app-version" content="520"','name="app-version" content="521"')
        replace(index,'assets/js/app-update.js?v=520','assets/js/app-update.js?v=521')
        replace(root/RELEASE,'"version": 520','"version": 521')
        assert json.loads((root/RELEASE).read_text())['version'] == 521
        assert sha(root/QUIET)==BASE['checks'][QUIET]
        quiet=(root/QUIET).read_text()
        assert 'Update ready. Return to the lobby to update.' not in quiet
        assert 'if(atTable()||started!==generation){hide();return paused;}' in quiet
        check_js(quiet)
    else:
        assert sha(root/NATIVE_JS)==BASE['native_js']
        replace(root/NATIVE_JS, OLD, NEW)
        check_js((root/NATIVE_JS).read_text())
        assert json.loads((root/RELEASE).read_text())['version'] == 478
    assert check_scripts(index.read_text())>=8
    print('Verified', root, sha(index), flush=True)


def archive(native, out):
    with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for file in sorted(native.rglob('*')):
            if file.is_file():
                k = file.relative_to(native).as_posix()
                z.writestr(zipfile.ZipInfo(k, date_time=(2026,12,21,0,0,0)), file.read_bytes(),
                           compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)


def prune(web, prior, current):
    # Preserve both active bundles and at least two further prior versions.
    total = sum(f.stat().st_size for f in web.rglob('*') if f.is_file())
    candidates = []
    removed = set()
    for f in (web/CHANNEL).glob('0.*.zip'):
        if f in [prior, current] or not re.fullmatch(r'0\.\d+\.\d+-[a-f0-9]{16}\.zip', f.name):
            continue
        candidates.append((tuple(map(int,f.name.split('-')[0].split('.'))), f))
    for version, f in sorted(candidates)[:-2]:
        if total < 970_000_000:
            break
        if version >= tuple(map(int, OLD.split('.'))) or sha(f)[:16] != f.stem.split('-')[-1]:
            continue
        total -= f.stat().st_size
        print('Pruned superseded OTA artifact', f.name)
        removed.add(f.relative_to(web).as_posix())
        f.unlink()
    assert total < 990_000_000, 'Pages site exceeds safe size'
    return removed


def main():
    before = {k:v for k,v in BASE['checks'].items() if not k.endswith('.zip')}
    original = snapshot(WEB)
    for k,v in BASE['checks'].items():
        assert original[k] == v, k
    m = json.loads((WEB/MANIFEST).read_text())
    assert m == BASE['manifest']
    assert (m['version'],m['runtime'],m['minNativeBuild'],m['maxNativeBuild']) == (OLD,'android-13',13,16)
    prior = WEB/CHANNEL/(OLD+'-'+m['checksum'][:16]+'.zip')
    assert m['url'] == 'https://pokerten.com/'+prior.relative_to(WEB).as_posix()
    assert m['size'] == prior.stat().st_size == 31203707 and sha(prior) == m['checksum']
    NATIVE.mkdir()
    with zipfile.ZipFile(prior) as z:
        names = z.namelist()
        assert len(names) == len(set(names))
        assert all(not p.startswith('/') and '..' not in Path(p).parts and chr(92) not in p for p in names)
        z.extractall(NATIVE)

    stage(WEB, True)
    stage(NATIVE, False)
    out = Path('update.zip')
    archive(NATIVE, out)
    size = out.stat().st_size
    assert 0 < size < 50_000_000
    with zipfile.ZipFile(out) as z, zipfile.ZipFile(prior) as src:
        assert z.testzip() is None
        previous = {k for k in names if not k.endswith('/')}
        assert set(z.namelist()) == previous
        assert {k for k in previous if z.read(k) != src.read(k)} == {'index.html',NATIVE_JS}
    checksum = sha(out)
    path = CHANNEL + NEW + '-' + checksum[:16] + '.zip'
    assert not (WEB/path).exists()
    shutil.copyfile(out, WEB/path)
    m.update(version=NEW, size=size, checksum=checksum, url='https://pokerten.com/'+path)
    (WEB/MANIFEST).write_text(json.dumps(m, indent=2)+'\n')
    removed = prune(WEB, prior, WEB/path)
    updated = snapshot(WEB)
    assert set(updated) == (set(original)-removed) | {path}
    assert {k for k in original if k not in removed and original[k] != updated[k]} == {'index.html',RELEASE,MANIFEST}
    assert updated[path] == checksum
    checks = {k:updated[k] for k in [*before,path]}
    report = dict(before=before, checks=checks, manifest=m, android=sha(NATIVE/'index.html'), pruned=sorted(removed))
    Path('report.json').write_text(json.dumps(report, sort_keys=True))
    print('Verified web 521 + Android OTA', NEW, 'size', size, 'sha256', checksum)


if __name__ == '__main__':
    main()
