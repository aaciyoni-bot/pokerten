"""Build POKERTEN web 511 and Android OTA 0.478.48 from the published 510 artifact."""
from pathlib import Path
from hashlib import sha256
import json, re, shutil, subprocess, zipfile

if not __debug__:
    raise RuntimeError('Run with assertions enabled')

qa = Path(__file__).resolve().parent
web, native = Path('site'), Path('native')
channel = 'mobile-updates/android-13/'
manifest = channel + 'latest.json'
release = 'assets/release.json'
model = 'assets/js/poker-range-model.js'
runtime = 'assets/js/poker-runtime.js'
worker = 'assets/js/poker-equity-worker.js'
native_js = 'assets/js/native-update.js'
old, new = '0.478.47', '0.478.48'
oldzip = '3693441502fd8250ab47c03bdec013925b924fe2057d457964c909d2da58af7d'
web_index = 'd348967e81c9b31c67db44cf3cd4870ee21081e317c019ef7a20cdcb432933ff'
app_index = '3b49283b0629861e56ac9894b2d2af76e34afd6ca5fb13a65f2c2631b6eec4e6'
common = {
    model: 'cc57e75aaa0e5b2fcb9c981bca1774e7f1f38cb6587cc83fa56d68fa1fab882e',
    runtime: '9234df61573d25030ea06d36d89aaf96d44a16280a902ebe9fbff1d78a89b1ce',
    worker: '25b62d02bb9ab05aef0696f18b384fcf1093816d6949fd2d49fec2e8bca2d13a'
}
before = {
    **common, 'index.html': web_index,
    release: '6bc53c31806b8b7df974e5eba68d62912a8fa0f3055ac0b89c1b605120552234',
    manifest: 'f566ac860781f34521fec302075f57012050fd87d52f782100a601b7bfcca15f'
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
    for k, expected in common.items():
        assert files[k] == expected, k
    assert files['index.html'] == (web_index if is_web else app_index)
    f = root/'index.html'
    # The offline table worker embeds its own copy of the shared range model.
    src = qa/'poker-range-model.js'
    assert sha(src) != common[model]
    replace(root/worker, (root/model).read_text(), src.read_text())
    shutil.copyfile(src, root/model)
    replace(root/runtime, worker+'?v=356', worker+'?v='+sha(root/worker)[:12])
    replace(f, model+'?v=356', model+'?v='+sha(root/model)[:12])
    replace(f, runtime+'?v=394', runtime+'?v='+sha(root/runtime)[:12])
    if is_web:
        replace(f, 'name="app-version" content="510"', 'name="app-version" content="511"')
        replace(f, 'app-update.js?v=510', 'app-update.js?v=511')
        replace(root/release, '"version": 510', '"version": 511')
        assert json.loads((root/release).read_text())['version'] == 511
    else:
        assert files[native_js] == '3a5feeb03fccbcc309a910a4d1c0ccc6b3c78ff147df18faba0363825fc95ede'
        replace(root/native_js, old, new)
        subprocess.run(['node', '--check', str(root/native_js)], check=True)
        assert json.loads((root/release).read_text())['version'] == 478
    for k in common:
        subprocess.run(['node', '--check', str(root/k)], check=True)
    updated = snapshot(root)
    assert files.keys() == updated.keys()
    assert {k for k in files if files[k] != updated[k]} == {*common, 'index.html', release if is_web else native_js}
    subprocess.run(['node', str(qa/'smoke.cjs'), str(root.resolve())], check=True)
    print('Verified', root, sha(f), 'policy', sha(root/model))

for k, expected in before.items():
    assert sha(web/k) == expected, k
m = json.loads((web/manifest).read_text())
assert (m['version'], m['runtime'], m['minNativeBuild'], m['maxNativeBuild']) == (old, 'android-13', 13, 16)
prior = web/channel/(old+'-'+oldzip[:16]+'.zip')
assert m['url'] == 'https://pokerten.com/'+prior.relative_to(web).as_posix()
assert m['size'] == prior.stat().st_size == 27920400 and sha(prior) == m['checksum'] == oldzip
native.mkdir()
with zipfile.ZipFile(prior) as z:
    names = z.namelist()
    assert len(names) == len(set(names))
    assert all(not p.startswith('/') and '..' not in Path(p).parts and chr(92) not in p for p in names)
    z.extractall(native)

patch(web, True)
patch(native, False)
assert all(sha(web/k) == sha(native/k) for k in common)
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
    assert {k for k in previous if z.read(k) != source.read(k)} == {*common, 'index.html', native_js}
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
print('Verified web 511 + Android OTA',new,'size',size,'sha256',checksum)
