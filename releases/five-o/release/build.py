"""Build from a verified POKERTEN Pages release and its exact Android OTA."""
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import zipfile

QA = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(QA))
from patch import patch

WEB, APP = Path('site'), Path('native')
WEB_FROM, WEB_TO = 496, 497
OTA_FROM, OTA_TO = '0.478.33', '0.478.34'
CHANNEL = 'mobile-updates/android-13/'
MANIFEST = CHANNEL + 'latest.json'
WEB_RELEASE = 'assets/release.json'
NATIVE_JS = 'assets/js/native-update.js'
REPORT_WEB = 'assets/js/clubculation-480.js'
REPORT_APP = 'assets/js/clubculation-names-47823.js'
SETTLEMENT = 'assets/js/poker-settlement-ui.js'
HOMEPAGE = 'index.html'
PRIOR_ZIP = '6cddc7f9339c39d7339b1fa75d679716b491da93d269e133f757320202ac7caa'
BEFORE = {
    HOMEPAGE: 'cf4ce192ced319ec6f75c710f78ed369dc3c87a1ccf2c8dc0c8d0dc03360cb54',
    MANIFEST: '27e59df1a24ab189f3aa0a9a2e3c1f81888bd3279bcade8a46635902e0349b07',
    WEB_RELEASE: '61c33de97606400257626b6d80eaf081ecb98b82424ce13cbe97c0cb3c8a93b0',
    REPORT_WEB: 'bb0b885bb583e6e9a015afe1b784d858a846def293ebd54a1d8b7944c024330f',
    SETTLEMENT: '089e544bf18ea0d1f8af99ef39ff75cac1ce317920f03985b82312e5af0cea08',
    'sw.js': '6d1eff12d4f7b180952de9af84183beee7ea65b0d4e71bbbf3d5d336a019954e',
}
APP_BEFORE = {
    HOMEPAGE: '95ff508c84bedd405832d2d31d16dee8565c3b6b050e1247709fa355e36e9711',
    SETTLEMENT: BEFORE[SETTLEMENT],
    REPORT_APP: 'd66947339235eaf66342817a110f6f20b64fda1da17ff9cd97efc483d8a5ea84',
    NATIVE_JS: 'ba45317c19313141c93921fd63726e7aa5dcf44146a21663f37905c5e0a30d58',
}
GUARDS = list(BEFORE) + [
    'casino/index.html', 'casino/world483.html', 'casino/table.html',
    'backoffice.html', 'he.html', 'update.html', 'radiance485.css',
    'assets/world490-daily.png', 'assets/world490-spin.png', 'assets/world490-scratch.png',
]


def digest(file):
    with file.open('rb') as stream:
        h = hashlib.sha256()
        while block := stream.read(1024 * 1024):
            h.update(block)
    return h.hexdigest()


def inventory(root):
    return {p.relative_to(root).as_posix(): digest(p) for p in root.rglob('*') if p.is_file()}


def single(s, old, new):
    assert s.count(old) == 1, f'Unexpected source for {old}'
    return s.replace(old, new)


def apply(root, web):
    original = inventory(root)
    expected = BEFORE if web else APP_BEFORE
    for path, sha in expected.items():
        assert original.get(path) == sha, f'Drift: {root}/{path}'
    index = root / HOMEPAGE
    src = patch(index.read_text())
    if web:
        src = single(src, f'name="app-version" content="{WEB_FROM}"', f'name="app-version" content="{WEB_TO}"')
        src = single(src, f'app-update.js?v={WEB_FROM}', f'app-update.js?v={WEB_TO}')
        release = root / WEB_RELEASE
        r = json.loads(release.read_text())
        assert r['version'] == WEB_FROM
        release.write_text(json.dumps({**r, 'version': WEB_TO}, indent=2) + '\n')
    else:
        assert json.loads((root / WEB_RELEASE).read_text())['version'] == 478
        updater = root / NATIVE_JS
        updater.write_text(single(updater.read_text(), OTA_FROM, OTA_TO))
    index.write_text(src)
    for script in ['apply.py', 'check.py']:
        subprocess.run([sys.executable, '-B', str(QA / 'reports' / script), str(root.resolve())], check=True)
    report = REPORT_WEB if web else REPORT_APP
    for js in [report, SETTLEMENT] + ([] if web else [NATIVE_JS]):
        subprocess.run(['node', '--check', str(root / js)], check=True)
    s = index.read_text()
    for marker in ['pt-fast-tap-input', 'function SeatReturnCard(', 'world-clubs493', 'world-scratch492',
                   'world-rewards490', 'WorldCardRoom491', 'worldFeatures', 'function FiveLobby(',
                   'function FiveMonitor(', "fx('fiveOAdmin'", "fx('fiveO'", 'id="pt-five-o"', report, SETTLEMENT]:
        assert marker in s, (root, marker)
    for marker in ['PTFivePreview', 'Practice CPU', 'demo.js"></script>', 'rules.js"></script>']:
        assert marker not in s, (root, marker)
    current = inventory(root)
    assert original.keys() == current.keys(), 'Release files added or deleted'
    changed = {k for k in original if original[k] != current[k]}
    assert changed == {HOMEPAGE, report, SETTLEMENT, WEB_RELEASE if web else NATIVE_JS}, (root, changed)
    print('Verified changes:', root, sorted(changed), flush=True)
    return current


def build():
    m = json.loads((WEB / MANIFEST).read_text())
    assert m['version'] == OTA_FROM and m['runtime'] == 'android-13'
    assert (m['minNativeBuild'], m['maxNativeBuild']) == (13, 16)
    assert m['checksum'] == PRIOR_ZIP
    prior = WEB / CHANNEL / f'{OTA_FROM}-{PRIOR_ZIP[:16]}.zip'
    assert m['url'] == 'https://pokerten.com/' + prior.relative_to(WEB).as_posix()
    assert digest(prior) == PRIOR_ZIP and prior.stat().st_size == m['size']
    with zipfile.ZipFile(prior) as z:
        names = z.namelist()
        assert len(names) == len(set(names)) and all(not k.startswith('/') and '..' not in Path(k).parts for k in names)
        APP.mkdir()
        z.extractall(APP)
    before = {k: digest(WEB / k) for k in GUARDS}
    apply(WEB, True)
    native = apply(APP, False)
    assert set(native) == {k for k in names if not k.endswith('/')}
    out = Path('five-o-update.zip')
    # Rebuild byte-for-byte across the staging and main runners.
    with zipfile.ZipFile(out, 'w') as z:
        for name in sorted(native):
            entry = zipfile.ZipInfo(name, (2026, 12, 17, 0, 0, 0))
            entry.external_attr = 0o100644 << 16
            z.writestr(entry, (APP / name).read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    with zipfile.ZipFile(out) as z:
        assert z.testzip() is None and set(z.namelist()) == set(native)
        for name in native:
            assert hashlib.sha256(z.read(name)).hexdigest() == native[name]
    size = out.stat().st_size
    assert 0 < size < 50_000_000
    sha = digest(out)
    path = CHANNEL + OTA_TO + '-' + sha[:16] + '.zip'
    assert not (WEB / path).exists()
    shutil.copyfile(out, WEB / path)
    m.update(version=OTA_TO, size=size, checksum=sha, url='https://pokerten.com/' + path)
    (WEB / MANIFEST).write_text(json.dumps(m, indent=2) + '\n')
    total = sum(f.stat().st_size for f in WEB.rglob('*') if f.is_file())
    # Follow the established Pages size policy. Preserve the prior manifest's
    # build and the two most recent older Android archives for rollback.
    candidates = []
    for f in (WEB / CHANNEL).glob('0.*.zip'):
        if f in [prior, WEB / path] or not re.fullmatch(r'0\.\d+\.\d+-[a-f0-9]{16}\.zip', f.name):
            continue
        candidates.append((tuple(map(int, f.name.split('-')[0].split('.'))), f))
    for _, f in sorted(candidates)[:-2]:
        if total < 970_000_000:
            break
        if digest(f)[:16] != f.stem.split('-')[-1]:
            continue
        total -= f.stat().st_size
        print('Removing obsolete archive from new Pages package', f.name)
        f.unlink()
    assert total < 990_000_000, 'Site too large for Pages'
    checks = {k: digest(WEB / k) for k in GUARDS + [path]}
    assert {k for k in before if before[k] != checks[k]} == {HOMEPAGE, REPORT_WEB, SETTLEMENT, WEB_RELEASE, MANIFEST}
    report = dict(before=before, checks=checks, manifest=m, android={k:native[k] for k in APP_BEFORE})
    Path('report.json').write_text(json.dumps(report, sort_keys=True, indent=2) + '\n')
    print('Verified FIVE-O web', WEB_TO, 'Android', OTA_TO, 'bundle', size, sha)


if __name__ == '__main__':
    build()
