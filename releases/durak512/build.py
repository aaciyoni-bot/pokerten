"""Build the Durak and FIVE-O table update for web 512 and Android OTA 0.478.49 from release 511."""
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
old, new = '0.478.48', '0.478.49'
oldzip = '551b213921d1ea46d48a340538d42fafdc12be863b4d15d0a6e9724ce07cd033'
web_index = '383cad0e75dc1b1dd8fb56341eaa7c30c68f473eec2d1ca24d9d35b55886586b'
app_index = 'ab030af02e0a879c982d7cbdc4dd6f2af1fd67ab86eb716fdb4dc9a9e01ab5d5'
before = {
    'index.html': web_index,
    release: '534485db39d6a2445754748c8afca6a688d66c649e9d77431fc7a8677409ce98',
    manifest: 'c0888320d5da366ab12aff327f0593c6eee4e9895f9f4133c6f5b62c168aaaae'
}

def sha(path):
    return sha256(path.read_bytes()).hexdigest()

def snapshot(root):
    return {p.relative_to(root).as_posix(): sha(p) for p in root.rglob('*') if p.is_file()}

def replace(path, old_text, new_text):
    data = path.read_bytes()
    assert old_text != new_text and data.count(old_text.encode()) == 1, (path, old_text[:70])
    path.write_bytes(data.replace(old_text.encode(), new_text.encode(), 1))

def patch(root, is_web):
    files = snapshot(root)
    assert files['index.html'] == (web_index if is_web else app_index)
    f = root/'index.html'
    original = f.read_text(encoding='utf-8')
    subprocess.run([sys.executable, '-B', str(qa/'patch.py'), str(f.resolve())], check=True)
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
        replace(f, 'name="app-version" content="511"', 'name="app-version" content="512"')
        replace(f, 'app-update.js?v=511', 'app-update.js?v=512')
        replace(root/release, '"version": 511', '"version": 512')
        assert json.loads((root/release).read_text())['version'] == 512
    else:
        assert files[native_js] == '483c2f8c8453e88fd224d1de554695eced55d239043b98d6776033e50092f7cb'
        replace(root/native_js, old, new)
        subprocess.run(['node', '--check', str(root/native_js)], check=True)
        assert json.loads((root/release).read_text())['version'] == 478
    subprocess.run(['node', str(qa/'smoke.cjs'), str(f.resolve())], check=True)
    updated = snapshot(root)
    assert files.keys() == updated.keys()
    assert {k for k in files if files[k] != updated[k]} == {'index.html', release if is_web else native_js}
    print('Verified', root, sha(f))

for k, expected in before.items():
    assert sha(web/k) == expected, k
m = json.loads((web/manifest).read_text())
assert (m['version'], m['runtime'], m['minNativeBuild'], m['maxNativeBuild']) == (old, 'android-13', 13, 16)
prior = web/channel/(old+'-'+oldzip[:16]+'.zip')
assert m['url'] == 'https://pokerten.com/'+prior.relative_to(web).as_posix()
assert m['size'] == prior.stat().st_size == 27923418 and sha(prior) == m['checksum'] == oldzip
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
    assert set(z.namelist()) == previous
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
checks = {k:sha(web/k) for k in [*before,path]}
assert all(before[k] != checks[k] for k in before)
Path('report.json').write_text(json.dumps(dict(before=before,checks=checks,manifest=m,android=sha(native/'index.html')), sort_keys=True))
print('Verified web 512 + Android OTA',new,'size',size,'sha256',checksum)
