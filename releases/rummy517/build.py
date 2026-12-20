"""Build the verified 517 table entry client and Android OTA 0.478.54."""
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
old, new = '0.478.53', '0.478.54'
oldzip = '54ab1ea0b20a32c26f174f7c1017d9c488bbb0a94062e6893c6fac7c2ff3a495'
web_index = '2de9bb961891f320f2c6902ffd2fadb708121bd8ab4c0af082974ccd50e12ad9'
app_index = '31bcf9735f0ee94f005c25eeafbd7df831ac948a30bc6ea0a41ebb6c41d43eea'
before = {
    'index.html': web_index,
    'assets/js/clubculation-498.js':'f8ac2fffdaa691e7a53d6e6cba0148bbb72822e95038f895c4e4e375226453e5',
    'assets/js/poker-settlement-ui.js':'12eecca10007c93a9d12386a4431b6a15be955d2e60f4bb61a4f2d28cac8385e',
    'assets/rummy516-c617e248835e6c33.txt':'c617e248835e6c337f727ad63823d9b8a6dd44c4b57484399a4507eb8bfe90ac',
    release: 'f5cc989fdc4bad67a0419e596e4258247c0887dff0397b92084915af0eca594f',
    manifest: '6b89bd5c62694103dabcc5b275656179ec0af7f353f988987cab2d6562f3dce7'
}

def sha(path):
    return sha256(path.read_bytes()).hexdigest()

def snapshot(root):
    return {p.relative_to(root).as_posix(): sha(p) for p in root.rglob('*') if p.is_file()}

def replace(path, old_text, new_text):
    data = path.read_bytes()
    assert old_text != new_text and data.count(old_text.encode()) == 1, (path, old_text[:70])
    path.write_bytes(data.replace(old_text.encode(), new_text.encode(), 1))

# Validate the complete public payload before staging a single asset.
parts=json.loads((qa/'parts.json').read_text())
assert isinstance(parts['parts'],list) and 1<=len(parts['parts'])<=32
names=[f'client.{i+1:03d}.txt' for i in range(len(parts['parts']))]
assert set(names)=={p.name for p in qa.glob('client.*')}
blocks=[]
for name, expected in zip(names,parts['parts']):
    raw=(qa/name).read_bytes()
    assert 0<len(raw)<=740000 and sha256(raw).hexdigest()==expected, name
    raw.decode('utf-8')
    blocks.append(raw)
html=b''.join(blocks)
digest=sha256(html).hexdigest()
assert digest==parts['sha256'] and len(html)==parts['size']
oldsha='c617e248835e6c337f727ad63823d9b8a6dd44c4b57484399a4507eb8bfe90ac'
oldpath='assets/rummy516-c617e248835e6c33.txt'
artsha='9ab66f6abf9336186088ba0125cca79caa8cf786f87ddb3af6fd30a6485012b5'
artpath='assets/rummy514-9ab66f6abf933618.webp'
assert digest!=oldsha
assert b'ptRummy' in html and b'parent.postMessage' in html
assert b"default-src 'none'" in html and b"connect-src 'none'" in html
# The game card and all original assets remain byte-for-byte identical.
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
client='assets/rummy517-'+digest[:16]+'.txt'
def patch(root, is_web):
    files = snapshot(root)
    assert files['index.html'] == (web_index if is_web else app_index)
    f = root/'index.html'
    original = f.read_text(encoding='utf-8')
    assert client not in files
    assert files[oldpath]==oldsha and files[artpath]==artsha
    (root/client).write_bytes(html)
    replace(f, oldpath, client)
    replace(f, oldsha, digest)
    source = f.read_text(encoding='utf-8')
    assert source.count(client)==source.count(digest)==1
    assert source.replace(client,oldpath).replace(digest,oldsha)==original
    assert files['assets/js/clubculation-498.js']==(before['assets/js/clubculation-498.js'] if is_web else '1b437811d01c36bce48ad122a81298ec2448589ee3629478d7f9d9478c7ffa30')
    assert files['assets/js/poker-settlement-ui.js']==before['assets/js/poker-settlement-ui.js']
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
        replace(f, 'name="app-version" content="516"', 'name="app-version" content="517"')
        replace(f, 'app-update.js?v=516', 'app-update.js?v=517')
        replace(root/release, '"version": 516', '"version": 517')
        assert json.loads((root/release).read_text())['version'] == 517
    else:
        assert files[native_js] == 'b3d5d1c9807485f1fe471bc975a1a5c5042504264d79bf1d8ce34ad3e2389927'
        replace(root/native_js, old, new)
        subprocess.run(['node', '--check', str(root/native_js)], check=True)
        assert json.loads((root/release).read_text())['version'] == 478
    assert source.count("const durakCup513 =") == 1
    assert source.count("cup513Link") == 3 and source.count("h(durakCup513.World,") == 1
    assert source.count("const Rummy516=")==1
    assert "data?.canSeeAutomation===true" in source and "staffAllowed(call.act,key)" in source
    assert "isGodUser(viewer)" in source and "accessCleared" in source
    assert source.count("h(Rummy516,")==2 and source.count("React.createElement(Rummy516,")==2
    assert source.count("sandbox:'allow-scripts'")==original.count("sandbox:'allow-scripts'")
    assert "RUMMY_ASSET_" not in source and "RUMMY_ART_PATH" not in source and artpath in source
    assert "scope,act,requestId:requestId()" in source and "scope,act,requestId:uuid()" in source
    assert sha(root/client) in source and client in source
    assert "policy:['cfg','roomId']" in source and "ptRummyStars:" in source and "RummyCard516" in source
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
assert m['size'] == prior.stat().st_size == 29789692 and sha(prior) == m['checksum'] == oldzip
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
    assert set(z.namelist()) == previous | {client} and z.read(client)==html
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
checks = {k:sha(web/k) for k in [*before,path,client,artpath]}
assert {k for k in before if before[k]!=checks[k]}=={'index.html',release,manifest}
Path('report.json').write_text(json.dumps(dict(before=before,checks=checks,manifest=m,android=sha(native/'index.html')), sort_keys=True))
print('Verified web 517 + Android OTA',new,'size',size,'sha256',checksum)
