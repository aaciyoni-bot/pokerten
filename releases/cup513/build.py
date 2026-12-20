"""Build the server-gated Durak Cup client for web 513 and Android OTA 0.478.50."""
import patch as bridge
from pathlib import Path
from hashlib import sha256
import json, re, shutil, subprocess, sys, zipfile

if not __debug__:
    raise RuntimeError('Run with assertions enabled')

qa = Path(__file__).resolve().parent
web, native = Path('site'), Path('native')
channel = 'mobile-updates/android-13/'
manifest = channel + 'latest.json'
release = 'assets/release.json'
native_js = 'assets/js/native-update.js'
old, new = '0.478.49', '0.478.50'
oldzip = 'cacd6acb0bb75a03e5dc08d20402c7af07fc1a363d585633ca3fca689900f6a0'
web_index = '772d94b9e7eeed109d8583b5b063562324ce7baad67f8432f931a5ee1eeb0b62'
app_index = '10b0d767042c3658537e61c8766b0f8f9b219bc001279d4cc35e68dcc669a457'
before = {
    'index.html': web_index,
    release: '4b47adc0ebecd9c0751cbc097836eb9cab041629745dbf1296d8c32a58367e5b',
    manifest: '53eb66dede54b838fcb2b2e399f0d5378c64cc2ff666a22917f89c4461c0b4d6'
}

def sha(path):
    return sha256(path.read_bytes()).hexdigest()

def snapshot(root):
    return {p.relative_to(root).as_posix(): sha(p) for p in root.rglob('*') if p.is_file()}

def replace(path, old_text, new_text):
    data = path.read_bytes()
    assert old_text != new_text and data.count(old_text.encode()) == 1, (path, old_text[:70])
    path.write_bytes(data.replace(old_text.encode(), new_text.encode(), 1))

cup=(qa/'client.html').read_bytes()
assert b'window.drawDurak' in cup and b'Preview only' not in cup and b"parent.postMessage" in cup
assert b"default-src 'none'" in cup and b"connect-src 'none'" in cup
client='assets/durak-cup513-'+sha256(cup).hexdigest()[:16]+'.txt'
subprocess.run(['node','--check','-'],input=cup.split(b'<script>')[1].split(b'</script>')[0],check=True)
def patch(root, is_web):
    files = snapshot(root)
    assert files['index.html'] == (web_index if is_web else app_index)
    f = root/'index.html'
    original = f.read_text(encoding='utf-8')
    assert client not in files
    (root/client).write_bytes(cup)
    bridge.patch(root,client)
    source = f.read_text(encoding='utf-8')
    assert source != original
    # Preserve the table entry points, existing poker worker, and observer-only OFC guard.
    for marker in ('useDurakOpening500', 'function ptMove506(', 'function OfcNext509(',
                   'ofcScore510(', 'useOfcStacks510(', 'function WorldGallery501(',
                   'ofc&&privileged&&allowed()&&t.observing===true&&t.privileged===true',
                   'poker-runtime.js?v=6f495e0dd6ff', 'poker-range-model.js?v=c603ddfa57ca'):
        assert source.count(marker) == original.count(marker) > 0, marker
    assert source.count('<script') == original.count('<script')
    assert source.count('</script>') == original.count('</script>')
    count = 0
    for attrs, body in re.findall(r'<script\b([^>]*)>(.*?)</script\s*>', source, re.S|re.I):
        if not body.strip():
            continue
        kind = 'module' if 'module' in attrs else 'commonjs'
        subprocess.run(['node', '--input-type='+kind, '--check', '-'], input=body.encode(), check=True)
        count += 1
    assert count == 8
    if is_web:
        replace(f, 'name="app-version" content="512"', 'name="app-version" content="513"')
        replace(f, 'app-update.js?v=512', 'app-update.js?v=513')
        replace(root/release, '"version": 512', '"version": 513')
        assert json.loads((root/release).read_text())['version'] == 513
    else:
        assert files[native_js] == '3d884effce5b1f6224b625b5fe33937a8a95324ef6a33c2fef9a3d0c5807876d'
        replace(root/native_js, old, new)
        subprocess.run(['node', '--check', str(root/native_js)], check=True)
        assert json.loads((root/release).read_text())['version'] == 478
    assert source.count("const durakCup513 =") == 1
    assert source.count("cup513Link") == 3 and source.count("h(durakCup513.World,") == 1
    assert "CUP_ASSET_" not in source
    assert "sandbox:'allow-scripts'" in source and "scope,act,requestId:uuid()" in source
    assert sha(root/client) in source and client in source
    updated = snapshot(root)
    assert set(updated) == set(files) | {client}
    assert {k for k in files if files[k] != updated[k]} == {'index.html', release if is_web else native_js}
    print('Verified', root, sha(f))

for k, expected in before.items():
    assert sha(web/k) == expected, k
m = json.loads((web/manifest).read_text())
assert (m['version'], m['runtime'], m['minNativeBuild'], m['maxNativeBuild']) == (old, 'android-13', 13, 16)
prior = web/channel/(old+'-'+oldzip[:16]+'.zip')
assert m['url'] == 'https://pokerten.com/'+prior.relative_to(web).as_posix()
assert m['size'] == prior.stat().st_size == 27928079 and sha(prior) == m['checksum'] == oldzip
native.mkdir()
with zipfile.ZipFile(prior) as z:
    names = z.namelist()
    assert len(names) == len(set(names))
    assert all(not p.startswith('/') and '..' not in Path(p).parts and chr(92) not in p for p in names)
    z.extractall(native)

patch(web, True)
patch(native, False)
out = Path('update.zip')
with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for file in sorted(native.rglob('*')):
        if file.is_file():
            k = file.relative_to(native).as_posix()
            z.writestr(zipfile.ZipInfo(k, date_time=(2026,12,20,0,0,0)), file.read_bytes(),
                       compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
size = out.stat().st_size
assert 0 < size < 50_000_000
with zipfile.ZipFile(out) as z, zipfile.ZipFile(prior) as source:
    assert z.testzip() is None
    previous = {k for k in names if not k.endswith('/')}
    assert set(z.namelist()) == previous | {client} and z.read(client)==cup
    assert {k for k in previous if z.read(k) != source.read(k)} == {'index.html', native_js}
checksum = sha(out)
path = channel+new+'-'+checksum[:16]+'.zip'
assert not (web/path).exists()
shutil.copyfile(out, web/path)
m.update(version=new,size=size,checksum=checksum,url='https://pokerten.com/'+path)
(web/manifest).write_text(json.dumps(m,indent=2)+'\n')

# Follow the established Pages retention rule. Never remove a current or recent bundle.
total = sum(f.stat().st_size for f in web.rglob('*') if f.is_file())
candidates = []
for f in (web/channel).glob('0.*.zip'):
    if f in [prior,web/path] or not re.fullmatch(r'0\.\d+\.\d+-[a-f0-9]{16}\.zip',f.name):
        continue
    candidates.append((tuple(map(int,f.name.split('-')[0].split('.'))),f))
for version,f in sorted(candidates)[:-2]:
    if total < 970_000_000:
        break
    if version >= tuple(map(int,old.split('.'))) or sha(f)[:16] != f.stem.split('-')[-1]:
        continue
    total -= f.stat().st_size
    print('Pruned superseded OTA artifact', f.name)
    f.unlink()
assert total < 990_000_000, 'Pages site exceeds safe size'
checks = {k:sha(web/k) for k in [*before,path,client]}
assert all(before[k] != checks[k] for k in before)
Path('report.json').write_text(json.dumps(dict(before=before,checks=checks,manifest=m,android=sha(native/'index.html')), sort_keys=True))
print('Verified web 513 + Android OTA',new,'size',size,'sha256',checksum)
