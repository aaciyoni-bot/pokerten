"""Web 523 and Android OTA 0.478.59 from pinned Web 522 and Android 0.478.58."""
from pathlib import Path
from hashlib import sha256
import json
import re
import shutil
import subprocess
import zipfile

import river
import world

if not __debug__:
    raise RuntimeError("Run with assertions enabled")

# Web 522 and Android 0.478.58, production run 50808096343.
BASE = {
    "android": "20d447ebe8e24318d15c3aa992f4ad8438a4849bf8742c886aa20f2f61aec521",
    "checks": {
        "assets/js/app-update.js": "b55fd8b250dbfc61192bd22a68561e237fd13ca3f50ed63964c91e83cf7a4b58",
        "assets/release.json": "6b367ea81061699fcf9fdc139f46ec09891e8eeaf969ef9da8164f81695073ed",
        "index.html": "631b97913ae029fb763e05c2b05b7217588c76d46a6f75811d75e39bf1ee2199",
        "mobile-updates/android-13/0.478.58-6f33dbe35f344677.zip": "6f33dbe35f344677852a4191c24f3f1ae17c4801457dcddb888b956c25c89ce7",
        "mobile-updates/android-13/latest.json": "dfc62e0ca6800e5299c846586527b2bfd17dc83b14bed3ee2920546ee3374ffa"
    },
    "manifest": {
        "checksum": "6f33dbe35f344677852a4191c24f3f1ae17c4801457dcddb888b956c25c89ce7",
        "maxNativeBuild": 16,
        "minNativeBuild": 13,
        "runtime": "android-13",
        "size": 31213347,
        "url": "https://pokerten.com/mobile-updates/android-13/0.478.58-6f33dbe35f344677.zip",
        "version": "0.478.58"
    },
    "native_js": "36c682d7088614d7b8d5fb5831acf9643596963090c218186119c02f80d25473"
}
WEB = Path('site')
NATIVE = Path('native')
CHANNEL = 'mobile-updates/android-13/'
MANIFEST = CHANNEL + 'latest.json'
RELEASE = 'assets/release.json'
NATIVE_JS = 'assets/js/native-update.js'
QUIET = 'assets/js/app-update.js'
OLD, NEW = '0.478.58', '0.478.59'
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
    club = river.apply(original)
    source = world.apply(club)
    def between(html, left, right):
        assert html.count(left)==html.count(right)==1, (left,right)
        return html[html.index(left):html.index(right,html.index(left)+len(left))]
    # Both tables must have a new rendering path for a closing payment.
    for before,after,left,right in [
        (original,club,'function PokerTable(', 'const DURAK_TIME = '),
        (club,source,'function WorldClubFelt(', 'const fiveSession503=')]:
        assert between(before,left,right) != between(after,left,right), left
    # Preserve previously approved UI and access controls unchanged.
    for left,right in [('function ClubSeatPause(', 'const PlayerPeek = ({'),
                       ('  async function changeBotSit(', '  const manageLineup = async data => {'),
                       ('function characterGame522(', 'function BotBuyInDialog('),
                       ('const fiveSession503=', 'function WorldPlay('),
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
    for marker in ['function ClubSeatPause(', "op:'seat-pause-capability'", 'function worldPauseSelection521(']:
        assert source.count(marker)==original.count(marker)==1, marker
    assert source.count("op:'bot-sitout'")==2 and source.count('Cancel Sit Out')>=2
    index.write_bytes(source.encode('utf-8'))
    if is_web:
        replace(index,'name="app-version" content="522"','name="app-version" content="523"')
        replace(index,'assets/js/app-update.js?v=522','assets/js/app-update.js?v=523')
        replace(root/RELEASE,'"version": 522','"version": 523')
        assert json.loads((root/RELEASE).read_text())['version'] == 523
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
    assert m['size'] == prior.stat().st_size == 31213347 and sha(prior) == m['checksum']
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
    print('Verified web 523 + Android OTA', NEW, 'size', size, 'sha256', checksum)


if __name__ == '__main__':
    main()
