"""Build web 499 and Android OTA 0.478.36 from the signed-off 498 pair."""
from pathlib import Path
import hashlib, json, re, shutil, zipfile
from privacy import patch, patch_union, patch_tables

web = Path('../../site')
native = Path('../site')
native.mkdir()
channel = 'mobile-updates/android-13/'
manifest = channel + 'latest.json'
old, new = '0.478.35', '0.478.36'
oldzip = '2599dbd16bc7c7a0a3dcee2933fd87446c7cc63f28ba520cc58c902c1ca721d7'
report_js = 'assets/js/clubculation-498.js'
native_js = 'assets/js/native-update.js'
settlement = 'assets/js/poker-settlement-ui.js'
table_js = 'assets/js/poker-union-tables.js'
union_js = 'assets/js/poker-unions.js'
web_index = '14bde66719ebc16a0d3f91444152c2d753d4eb80efc7e035441022d03f4d42f3'
app_index = 'd964c168f86aeac41735f856f6094964d4b404c3f2b608fd8ca7ae526e26bca9'
web_report = '66e7ad33a4f2a597daa7c60137efd7da81dd8e355516e1aa0a5cf50479ef1c1c'
app_report = 'f63fb1e151d979d0bd67494ac3117512243d99ac90ad39eca60cf59beeffdf9a'

def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

def replace(text, old_text, new_text):
    assert text.count(old_text) == 1, old_text
    return text.replace(old_text, new_text, 1)

def change(root, is_web):
    f = root/'index.html'
    assert sha(f) == (web_index if is_web else app_index)
    assert sha(root/report_js) == (web_report if is_web else app_report)
    assert sha(root/settlement) == 'c8701a3634699125bbed84f601364f638e3d789403b9295b812f59b36eea25f2'
    assert sha(root/union_js) == '0d4cc7812f0cad58807a298a1bbd44d92f22ee827935ba81caee941518036344'
    assert sha(root/table_js) == '170861302be9a83eb0c01dc792d4a1091d3abec7ec8b9d6e5bf481e3b5507484'
    for asset,fn in [(union_js,patch_union),(table_js,patch_tables)]:
        (root/asset).write_text(fn((root/asset).read_text()))
    old_html = f.read_text()
    s = patch(old_html)
    assert s != old_html
    if is_web:
        s = replace(s, 'name="app-version" content="498"', 'name="app-version" content="499"')
        s = replace(s, 'app-update.js?v=498', 'app-update.js?v=499')
        release = root/'assets/release.json'
        r = json.loads(release.read_text())
        assert r['version'] == 498
        release.write_text(json.dumps({**r, 'version':499}, indent=2)+'\n')
    else:
        p = root/native_js
        p.write_text(replace(p.read_text(), old, new))
    f.write_text(s)
    for name in (settlement,report_js):
        assert s.count(f'src="{name}?v={sha(root/name)[:12]}"') == 1, name
    for marker in ('world-clubs493', 'world-scratch492', 'world-rewards490', 'worldFeatures',
                   'function FiveLobby(', 'function FiveMonitor(', "fx('fiveOAdmin'", "fx('fiveO'",
                   "tab === 'fiveo' && React.createElement(FiveLobby", "h(FiveLobby,{key:'world-'+uid",
                   'function WorldCardRoom491(', 'function PrivateDiscards495(', 'data-ofc-stage',
                   'function Rainbow495(', 'function ptCardRelease498(', 'function CardOversight497('):
        assert marker in s, marker
    # Keep game implementations, artwork, table return and fast touch handlers identical.
    for start, stop in [
        ('<style id="pt-five-o">', '</style>'),
        ('<style id="world-games491">', '</style>'),
        ('<style id="pt-fast-tap">', '</script>'),
        ('// Integrated into the same React tree and account session as WORLD', 'function WorldPlay('),
        ('function Durak', 'const TOUR_SIZE'),
    ]:
        a = old_html.index(start)
        b = old_html.index(stop, a) + len(stop)
        assert old_html[a:b] in s, start
    assert not any(k in s for k in ('PTFivePreview','Practice CPU','demo.js"></script>','rules.js"></script>'))
    print('Package verified:', 'web' if is_web else 'Android', sha(f), sha(root/report_js))

guards = ['index.html','assets/release.json','sw.js',manifest,'radiance485.css',settlement,report_js,union_js,table_js,
          'backoffice.html','he.html','update.html',
          'assets/js/clubculation-480.js','assets/design/poker-deck-ivory.webp',
          'casino/index.html','casino/world483.html','casino/table.html']
guards += ['assets/world490-'+k+'.png' for k in ('daily','spin','scratch')]
before = {k:sha(web/k) for k in guards}
m = json.loads((web/manifest).read_text())
assert m['version'] == old and m['runtime'] == 'android-13'
assert (m['minNativeBuild'],m['maxNativeBuild']) == (13,16)
prior = web/channel/(old+'-'+oldzip[:16]+'.zip')
assert m['url'] == 'https://pokerten.com/'+prior.relative_to(web).as_posix()
assert sha(prior) == oldzip == m['checksum'] and prior.stat().st_size == m['size']
with zipfile.ZipFile(prior) as z:
    names = z.namelist()
    assert len(names) == len(set(names)) and all(not k.startswith('/') and '..' not in Path(k).parts for k in names)
    z.extractall(native)
assert json.loads((native/'assets/release.json').read_text())['version'] == 478
change(web, True)
change(native, False)
out = Path('update.zip')
with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    # Fixed timestamps ensure the tested OTA and production OTA have the same hash.
    for file in sorted(native.rglob('*')):
        if file.is_file():
            k = file.relative_to(native).as_posix()
            z.writestr(zipfile.ZipInfo(k, date_time=(2026,12,17,0,0,0)), file.read_bytes(),
                       compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
size = out.stat().st_size
assert size < 50_000_000
with zipfile.ZipFile(out) as z, zipfile.ZipFile(prior) as src:
    assert z.testzip() is None
    previous = {k for k in names if not k.endswith('/')}
    assert set(z.namelist()) == previous
    assert {k for k in previous if z.read(k) != src.read(k)} == {'index.html', native_js,union_js,table_js}
checksum = sha(out)
path = channel+new+'-'+checksum[:16]+'.zip'
assert not (web/path).exists()
shutil.copyfile(out, web/path)
m.update(version=new,size=size,checksum=checksum,url='https://pokerten.com/'+path)
(web/manifest).write_text(json.dumps(m,indent=2)+'\n')
total = sum(f.stat().st_size for f in web.rglob('*') if f.is_file())
candidates = []
for f in (web/channel).glob('0.*.zip'):
    version = f.name.split('-')[0]
    if f in [prior,web/path] or not re.fullmatch(r'0\.\d+\.\d+-[a-f0-9]{16}\.zip',f.name):
        continue
    candidates.append((tuple(map(int,version.split('.'))),f))
for version,f in sorted(candidates)[:-2]:
    if total < 970_000_000:
        break
    if sha(f)[:16] != f.stem.split('-')[-1]:
        continue
    total -= f.stat().st_size
    print('Pruned superseded OTA artifact', f.name)
    f.unlink()
assert total < 990_000_000, 'Pages site exceeds safe size'
checks = {k:sha(web/k) for k in guards+[path]}
assert {k for k in guards if before[k] != checks[k]} == {'index.html',manifest,'assets/release.json',union_js,table_js}
Path('report.json').write_text(json.dumps(dict(before=before,checks=checks,manifest=m)))
print('Verified club visibility 499 + Android OTA',new,'size',size,'sha256',checksum)
