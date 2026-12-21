"""Build web 519 and Android OTA 0.478.56 against verified release 518."""
from pathlib import Path
from hashlib import sha256
import json
import re
import shutil
import subprocess
import zipfile

from labels import patch

if not __debug__:
    raise RuntimeError("Run with assertions enabled")

# Verified report from release 518, run 50768795935.
BASE = {
    "android": "2a5d3182256ba496deaac68531ddd6d113ad4f0e2f6446e69524efe7eccbaecf",
    "before": {
        "assets/js/clubculation-498.js": "f8ac2fffdaa691e7a53d6e6cba0148bbb72822e95038f895c4e4e375226453e5",
        "assets/js/poker-settlement-ui.js": "12eecca10007c93a9d12386a4431b6a15be955d2e60f4bb61a4f2d28cac8385e",
        "assets/release.json": "7cffc8125b6b84aea2760dd9804511bfaef4fe2a96ae3c464c4a7f0b1af6ebdc",
        "assets/rummy514-9ab66f6abf933618.webp": "9ab66f6abf9336186088ba0125cca79caa8cf786f87ddb3af6fd30a6485012b5",
        "assets/rummy517-ba15e9f4ceaacd7c.txt": "ba15e9f4ceaacd7cea4c301bf6ad866862c198c00bba0c8d7bb937ace997914c",
        "index.html": "7bb257c0d9d438f8c771245f111f180cc653b57a840935cf79b6c4bc9d1e0c4e",
        "mobile-updates/android-13/latest.json": "38085e6c66975f03ba8b9b299dc1bbb29ecb798092e3a8ee9d773a381b949bb0"
    },
    "checks": {
        "assets/js/club-ui-l518.js": "132439210e2a43c4d58c7c59b9e68077720b70bb6058da7d0bc5fed4ef90a49f",
        "assets/js/clubculation-498.js": "f8ac2fffdaa691e7a53d6e6cba0148bbb72822e95038f895c4e4e375226453e5",
        "assets/js/poker-auth-481-l518.js": "a4dd18766a4b262f15a0011837e36e4a5acb234273fd92c747d223be8b3314c4",
        "assets/js/poker-settlement-ui.js": "12eecca10007c93a9d12386a4431b6a15be955d2e60f4bb61a4f2d28cac8385e",
        "assets/js/poker-unions-l518.js": "c49a6c66263cb48bb20504943571502dd5776a240da40a875d6c3f0b05d866ce",
        "assets/js/wallet-requests-l518.js": "dfc4739fe1b1551ba7446042685b59aa96912812860b378dd8ebfea28f982171",
        "assets/release.json": "f2e949932b6f662c69ad63a130b7d32c21f9809516779ed1b71cbc2497eddbe7",
        "assets/rummy514-9ab66f6abf933618.webp": "9ab66f6abf9336186088ba0125cca79caa8cf786f87ddb3af6fd30a6485012b5",
        "assets/rummy517-ba15e9f4ceaacd7c.txt": "ba15e9f4ceaacd7cea4c301bf6ad866862c198c00bba0c8d7bb937ace997914c",
        "assets/rummy518-afd8762287a12d4e.txt": "afd8762287a12d4e414ef021dd36e761a520edb12ae4afc3ab0f489c0899fb28",
        "index.html": "a2598d426f8b9573f5e0622eddb62d3b6b0732f5558c4de5f272faf3abdff01c",
        "mobile-updates/android-13/0.478.55-76ef155502ed7cec.zip": "76ef155502ed7cec4dd468dbdefa00c174d1bb0342f2646fcdfc068d10ab9b7b",
        "mobile-updates/android-13/latest.json": "6d181213bff8df65503f6f1da88177d4c0d0c39f84b0db6b795e79a15c974a7e"
    },
    "manifest": {
        "checksum": "76ef155502ed7cec4dd468dbdefa00c174d1bb0342f2646fcdfc068d10ab9b7b",
        "maxNativeBuild": 16,
        "minNativeBuild": 13,
        "runtime": "android-13",
        "size": 30746403,
        "url": "https://pokerten.com/mobile-updates/android-13/0.478.55-76ef155502ed7cec.zip",
        "version": "0.478.55"
    }
}
WEB = Path('site')
NATIVE = Path('native')
CHANNEL = 'mobile-updates/android-13/'
MANIFEST = CHANNEL + 'latest.json'
RELEASE = 'assets/release.json'
NATIVE_JS = 'assets/js/native-update.js'
OLD, NEW = '0.478.55', '0.478.56'
CLIENT = next(k for k in BASE['checks'] if k.startswith('assets/rummy518-'))
CASINO = {'casino/index.html':'lobby.js', 'casino/table.html':'table.js', 'casino/world483.html':'world483.js'}
LABEL_FILES = {'index.html', 'assets/js/poker-union-tables.js', *CASINO, *('casino/'+name for name in CASINO.values())}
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


def script_url(source, name):
    urls = re.findall(r"""<script\b[^>]*\bsrc\s*=\s*["']((?:\./)?""" +
                      re.escape(name) + r"""\?[^"'\s]+)["']""", source, re.I)
    assert len(urls) == 1, (name, urls)
    return urls[0]


def stage(root, is_web):
    files = snapshot(root)
    index = root/'index.html'
    original = index.read_text()
    assert files['index.html'] == (BASE['checks']['index.html'] if is_web else BASE['android'])
    assert files[CLIENT] == BASE['checks'][CLIENT]
    previous = {p:script_url((root/p).read_text(), name) for p,name in CASINO.items()}
    if not is_web:
        assert files[NATIVE_JS] == 'a2cdf5a4c2d264c0008d391e1769d57d7d8144f6fa9759ac5d27383495c4fd70'
    client = patch(root, is_web)
    assert re.fullmatch(r'assets/rummy519-[0-9a-f]{16}\.txt', client) and client not in files
    digest = sha(root/client)
    assert client == 'assets/rummy519-' + digest[:16] + '.txt'
    game = (root/client).read_text()
    assert "connect-src 'none'" in game and NOTICE in game and check_scripts(game) > 0
    if is_web:
        assert index.read_bytes().count(b'name="app-version" content="519"') == 1
        assert index.read_bytes().count(b'app-update.js?v=519') == 1
        replace(root/RELEASE, '"version": 518', '"version": 519')
        assert json.loads((root/RELEASE).read_text())['version'] == 519
    else:
        replace(root/NATIVE_JS, OLD, NEW)
        check_js((root/NATIVE_JS).read_text())
        assert json.loads((root/RELEASE).read_text())['version'] == 478
    source = index.read_text()
    assert source.count(client) == source.count(digest) == 1 and CLIENT not in source
    for marker in ['isGodUser(', 'pt516ManageSeats(', 'canSeeAutomation===true',
                   'function ptMove506(', 'scope,act,requestId:requestId()', "sandbox:'allow-scripts'",
                   'function OfcNext509(', 'function WorldGallery501(', 'poker-runtime.js?v=6f495e0dd6ff',
                   'poker-range-model.js?v=c603ddfa57ca', 'ptL518.Picker', NOTICE]:
        assert source.count(marker) == original.count(marker) > 0, marker
    check_js((root/'assets/js/poker-union-tables.js').read_text())
    assert check_scripts(source) >= 8
    for path, name in CASINO.items():
        host = (root/path).read_text()
        expected_query = 'v=519-' + sha(root/'casino'/name)[:12]
        assert script_url(host, name).split('?',1)[1] == expected_query != previous[path].split('?',1)[1], path
        assert check_scripts(host) > 0
        check_js((root/'casino'/name).read_text(), 'module')
    after = snapshot(root)
    assert set(after) == set(files) | {client}
    changed = {k for k in files if after[k] != files[k]}
    expected = LABEL_FILES | {RELEASE if is_web else NATIVE_JS}
    assert changed == expected, (root, changed ^ expected)
    print('Verified', root, sha(index), client, flush=True)
    return client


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
    for k in LABEL_FILES:
        before[k] = original[k]
    m = json.loads((WEB/MANIFEST).read_text())
    assert m == BASE['manifest']
    assert (m['version'],m['runtime'],m['minNativeBuild'],m['maxNativeBuild']) == (OLD,'android-13',13,16)
    prior = WEB/CHANNEL/(OLD+'-'+m['checksum'][:16]+'.zip')
    assert m['url'] == 'https://pokerten.com/'+prior.relative_to(WEB).as_posix()
    assert m['size'] == prior.stat().st_size == 30746403 and sha(prior) == m['checksum']
    NATIVE.mkdir()
    with zipfile.ZipFile(prior) as z:
        names = z.namelist()
        assert len(names) == len(set(names))
        assert all(not p.startswith('/') and '..' not in Path(p).parts and chr(92) not in p for p in names)
        z.extractall(NATIVE)

    client = stage(WEB, True)
    assert stage(NATIVE, False) == client and sha(NATIVE/client) == sha(WEB/client)
    out = Path('update.zip')
    archive(NATIVE, out)
    size = out.stat().st_size
    assert 0 < size < 50_000_000
    with zipfile.ZipFile(out) as z, zipfile.ZipFile(prior) as src:
        assert z.testzip() is None
        previous = {k for k in names if not k.endswith('/')}
        assert set(z.namelist()) == previous | {client} and z.read(client) == (WEB/client).read_bytes()
        assert {k for k in previous if z.read(k) != src.read(k)} == LABEL_FILES | {NATIVE_JS}
    checksum = sha(out)
    path = CHANNEL + NEW + '-' + checksum[:16] + '.zip'
    assert not (WEB/path).exists()
    shutil.copyfile(out, WEB/path)
    m.update(version=NEW, size=size, checksum=checksum, url='https://pokerten.com/'+path)
    (WEB/MANIFEST).write_text(json.dumps(m, indent=2)+'\n')
    removed = prune(WEB, prior, WEB/path)
    updated = snapshot(WEB)
    assert set(updated) == (set(original)-removed) | {client,path}
    assert {k for k in original if k not in removed and original[k] != updated[k]} == LABEL_FILES | {RELEASE,MANIFEST}
    assert updated[path] == checksum
    checks = {k:updated[k] for k in [*before,path,client]}
    report = dict(before=before, checks=checks, manifest=m, android=sha(NATIVE/'index.html'))
    Path('report.json').write_text(json.dumps(report, sort_keys=True))
    print('Verified web 519 + Android OTA', NEW, 'size', size, 'sha256', checksum)


if __name__ == '__main__':
    main()
