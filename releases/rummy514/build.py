"""Build the server-gated Rummy client for web 514 and Android OTA 0.478.51."""
import patch as bridge
from pathlib import Path
from hashlib import sha256
import base64, json, re, shutil, subprocess, sys, zipfile

if not __debug__:
    raise RuntimeError('Run with assertions enabled')

qa = Path(__file__).resolve().parent
web, native = Path('site'), Path('native')
channel = 'mobile-updates/android-13/'
manifest = channel + 'latest.json'
release = 'assets/release.json'
native_js = 'assets/js/native-update.js'
old, new = '0.478.50', '0.478.51'
oldzip = 'c42a970f8930d6cb50b04344d89d6aa6c1a8a07c1106e38025c1e27ed7c22a01'
web_index = 'f716bfb6d337589db115214940b39061798c48b3a90ca53e8d6c23a1777a374e'
app_index = '119fb011caa0bd26e7d8eff225b111ca0ae8336fbc76a52288470e98506c13cb'
before = {
    'index.html': web_index,
    release: '5568a6c3b26f51ee93e8b68417bbdf521d8c088e545341107bb4cebb6c1cbb77',
    manifest: '52dd37933897b9b6d4fe14441f369d8648501e772cd3b0b52f71fc0d27845ec9'
}

def sha(path):
    return sha256(path.read_bytes()).hexdigest()

def snapshot(root):
    return {p.relative_to(root).as_posix(): sha(p) for p in root.rglob('*') if p.is_file()}

def replace(path, old_text, new_text):
    data = path.read_bytes()
    assert old_text != new_text and data.count(old_text.encode()) == 1, (path, old_text[:70])
    path.write_bytes(data.replace(old_text.encode(), new_text.encode(), 1))

html=(qa/'client.html').read_bytes()
# Reuse the embedded hero file for both lobby rails.
heroes=re.findall(rb"""--hero\s*:\s*url\(\s*['"]?data:image/webp;base64,([A-Za-z0-9+/=]+)['"]?\s*\)""",html)
assert len(heroes)==1
art=base64.b64decode(heroes[0],validate=True)
assert art.startswith(b'RIFF') and art[8:12]==b'WEBP'
assert b'ptRummy' in html and b'parent.postMessage' in html
assert b"default-src 'none'" in html and b"connect-src 'none'" in html
# Only an isolated client file and lobby artwork belong in the release.
assert b'const offline=false;' in html and b'worker-src blob:' not in html
assert re.findall(rb"L\['([A-Za-z0-9_.-]+)'\]\s*=",html)==[b'client']
for private in [b'firebase-admin',b'-----BEGIN PRIVATE KEY',b'process.env',b'ramiBrain.js',
                b'bridge-test-fixture',b'new Worker(',b'serviceAccount',b'botBrain',b'decideDiscard',
                b'planOpenTurn',b'src/functions',b'seatPrivate',b'tickDB(']:
    assert private not in html, 'Unexpected development material in client'
scripts=re.findall(rb'<script\b([^>]*)>(.*?)</script\s*>',html,re.S|re.I)
assert scripts and all(b'src=' not in attrs.lower() for attrs,_ in scripts)
for attrs,body in scripts:
    if b'application/json' in attrs: continue
    kind='module' if b'module' in attrs else 'commonjs'
    subprocess.run(['node','--input-type='+kind,'--check','-'],input=body,check=True)
client='assets/rummy514-'+sha256(html).hexdigest()[:16]+'.txt'
image='assets/rummy514-'+sha256(art).hexdigest()[:16]+'.webp'
def patch(root, is_web):
    files = snapshot(root)
    assert files['index.html'] == (web_index if is_web else app_index)
    f = root/'index.html'
    original = f.read_text(encoding='utf-8')
    assert client not in files and image not in files
    (root/client).write_bytes(html)
    (root/image).write_bytes(art)
    bridge.patch(root,client,image)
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
        replace(f, 'name="app-version" content="513"', 'name="app-version" content="514"')
        replace(f, 'app-update.js?v=513', 'app-update.js?v=514')
        replace(root/release, '"version": 513', '"version": 514')
        assert json.loads((root/release).read_text())['version'] == 514
    else:
        assert files[native_js] == 'a4cbafd8dcdfcab31e40945ef7ac87a8c734c740ca158a6238c42f16e8032a29'
        replace(root/native_js, old, new)
        subprocess.run(['node', '--check', str(root/native_js)], check=True)
        assert json.loads((root/release).read_text())['version'] == 478
    assert source.count("const durakCup513 =") == 1
    assert source.count("cup513Link") == 3 and source.count("h(durakCup513.World,") == 1
    assert source.count("const Rummy514=")==1
    assert source.count("h(Rummy514,")==1 and source.count("React.createElement(Rummy514,")==1
    assert source.count("sandbox:'allow-scripts'")==original.count("sandbox:'allow-scripts'")+1
    assert "RUMMY_ASSET_" not in source and "RUMMY_ART_PATH" not in source and image in source
    assert "scope,act,requestId:requestId()" in source and "scope,act,requestId:uuid()" in source
    assert sha(root/client) in source and client in source
    updated = snapshot(root)
    assert set(updated) == set(files) | {client,image}
    assert {k for k in files if files[k] != updated[k]} == {'index.html', release if is_web else native_js}
    print('Verified', root, sha(f))

for k, expected in before.items():
    assert sha(web/k) == expected, k
m = json.loads((web/manifest).read_text())
assert (m['version'], m['runtime'], m['minNativeBuild'], m['maxNativeBuild']) == (old, 'android-13', 13, 16)
prior = web/channel/(old+'-'+oldzip[:16]+'.zip')
assert m['url'] == 'https://pokerten.com/'+prior.relative_to(web).as_posix()
assert m['size'] == prior.stat().st_size == 28423227 and sha(prior) == m['checksum'] == oldzip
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
    assert set(z.namelist()) == previous | {client,image} and z.read(client)==html and z.read(image)==art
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
checks = {k:sha(web/k) for k in [*before,path,client,image]}
assert all(before[k] != checks[k] for k in before)
Path('report.json').write_text(json.dumps(dict(before=before,checks=checks,manifest=m,android=sha(native/'index.html')), sort_keys=True))
print('Verified web 514 + Android OTA',new,'size',size,'sha256',checksum)
