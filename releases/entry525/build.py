"""Web 525 and Android OTA 0.478.61 from pinned Web 524 and Android 0.478.60."""
from pathlib import Path
from hashlib import sha256
import json
import re
import shutil
import subprocess
import zipfile

import entry

if not __debug__:
    raise RuntimeError("Run with assertions enabled")

# Web 524 and Android 0.478.60, production run 50885967665.
BASE = {
    "android": "f183718a55263f9b4d2ea288d1e231bad0cde5da78454836887764cfe5b883eb",
    "checks": {
        "assets/js/app-update.js": "b55fd8b250dbfc61192bd22a68561e237fd13ca3f50ed63964c91e83cf7a4b58",
        "assets/release.json": "8315c5cf5030b1b5d798db21f9a028d31abdabc0c14aefea5f4e56f9ebd04dfa",
        "index.html": "520fbde2f92d10a95916d14d8484d220a98fbe47f690eb6feb9bc81058264a85",
        "mobile-updates/android-13/0.478.60-1255b9a94b4772ef.zip": "1255b9a94b4772ef6d0bfab9688035d07abd143352278d76c63d5c57ab6735e3",
        "mobile-updates/android-13/latest.json": "838458f172e10752a5b75f45d261ad13eda380d9d8fdd068e812ce91afed3496"
    },
    "manifest": {
        "checksum": "1255b9a94b4772ef6d0bfab9688035d07abd143352278d76c63d5c57ab6735e3",
        "maxNativeBuild": 16,
        "minNativeBuild": 13,
        "runtime": "android-13",
        "size": 31224277,
        "url": "https://pokerten.com/mobile-updates/android-13/0.478.60-1255b9a94b4772ef.zip",
        "version": "0.478.60"
    },
    "native_js": "fe4947206fd3baa301825c72d9af31bbafd9a0a2e3ee2759bd92c465d430cc39"
}
WEB = Path('site')
NATIVE = Path('native')
CHANNEL = 'mobile-updates/android-13/'
MANIFEST = CHANNEL + 'latest.json'
RELEASE = 'assets/release.json'
NATIVE_JS = 'assets/js/native-update.js'
QUIET = 'assets/js/app-update.js'
OLD, NEW = '0.478.60', '0.478.61'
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
    source = entry.apply(original)
    assert source != original and 'spectator524' in source and 'watchSeat' in source
    assert source.count('function WorldClubFelt(') == source.count('function WorldPlay(') == 1
    def between(html, left, right):
        assert html.count(left)==html.count(right)==1, (left,right)
        return html[html.index(left):html.index(right,html.index(left)+len(left))]
    # The WORLD change must not affect club tables, the betting pipeline,
    # Rummy seat permissions, or prior final-call payment animations.
    for left,right in [('function ClubSeatPause(', 'const PlayerPeek = ({'),
                       ('function PokerTable(', 'const DURAK_TIME = '),
                       ('function useWorldView524(', 'function WorldClubFelt('),
                       ('function characterGame522(', 'function BotBuyInDialog('),
                       ('function closingChips523(', 'function useClosingChips523('),
                       ('function worldClosingWagers523(', 'function useWorldClosingWagers523('),
                       ('const DURAK_TIME = ', 'const TOUR_SIZE = ')]:
        assert between(original,left,right)==between(source,left,right),left
    for ref in ['CharacterPicker522','characterGame522','FavoriteSeat522','probeCharacters522']:
        assert source.count('function '+ref+'(')==original.count('function '+ref+'(')==1, ref
    for marker in ['function pt516ManageSeats(', 'canSeeAutomation===true',
                   'function ptMove506(', 'scope,act,requestId:requestId()', "sandbox:'allow-scripts'",
                   'function OfcNext509(', 'function WorldGallery501(', 'poker-runtime.js?v=6f495e0dd6ff',
                   'poker-range-model.js?v=c603ddfa57ca', 'ptL518.Picker', NOTICE,
                   "pokerCommand('pkSeat',{tableId:tableDocId,op:'sitout'})"]:
        assert source.count(marker) == original.count(marker) > 0, marker
    for marker in ['function WorldWatch524(', 'function watchData524(', "op:'pokerView524'",
                   "className:'watch-confirm524'", 'function ClubSeatPause(', "op:'seat-pause-capability'", 'function worldPauseSelection521(']:
        assert source.count(marker)==original.count(marker)==1, marker
    assert source.count("op:'bot-sitout'")==2 and source.count('Cancel Sit Out')>=2
    index.write_bytes(source.encode('utf-8'))
    if is_web:
        replace(index,'name="app-version" content="524"','name="app-version" content="525"')
        replace(index,'assets/js/app-update.js?v=524','assets/js/app-update.js?v=525')
        replace(root/RELEASE,'"version": 524','"version": 525')
        assert json.loads((root/RELEASE).read_text())['version'] == 525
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
                z.writestr(zipfile.ZipInfo(k, date_time=(2026,12,22,0,0,0)), file.read_bytes(),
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
    assert m['size'] == prior.stat().st_size == 31224277 and sha(prior) == m['checksum']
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
    print('Verified web 525 + Android OTA', NEW, 'size', size, 'sha256', checksum)
    return report


if __name__ == '__main__':
    report = main()
    approved = json.loads(Path(__file__).with_name('approved.json').read_text())
    assert {k: report[k] for k in ('before','checks','android','manifest')} == approved, 'Unapproved release output'
